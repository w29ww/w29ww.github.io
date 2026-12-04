"""Хранилище на SQLite: пользователи и записи."""

from __future__ import annotations

import sqlite3
from contextlib import closing
from datetime import date

from config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    tg_id      INTEGER PRIMARY KEY,
    username   TEXT,
    full_name  TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS bookings (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    tg_id      INTEGER NOT NULL,
    service    TEXT NOT NULL,
    day        TEXT NOT NULL,          -- YYYY-MM-DD
    slot       TEXT NOT NULL,          -- HH:MM
    name       TEXT NOT NULL,
    phone      TEXT NOT NULL,
    status     TEXT NOT NULL DEFAULT 'active',  -- active | cancelled
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
-- один активный клиент на слот
CREATE UNIQUE INDEX IF NOT EXISTS uniq_active_slot
    ON bookings(day, slot) WHERE status = 'active';
"""


def _conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init() -> None:
    with closing(_conn()) as c, c:
        c.executescript(SCHEMA)


def upsert_user(tg_id: int, username: str | None, full_name: str) -> None:
    with closing(_conn()) as c, c:
        c.execute(
            "INSERT INTO users(tg_id, username, full_name) VALUES (?,?,?) "
            "ON CONFLICT(tg_id) DO UPDATE SET username=excluded.username, full_name=excluded.full_name",
            (tg_id, username, full_name),
        )


def all_user_ids() -> list[int]:
    with closing(_conn()) as c:
        return [r[0] for r in c.execute("SELECT tg_id FROM users")]


def taken_slots(day: str) -> set[str]:
    with closing(_conn()) as c:
        rows = c.execute("SELECT slot FROM bookings WHERE day=? AND status='active'", (day,))
        return {r[0] for r in rows}


def create_booking(tg_id: int, service: str, day: str, slot: str, name: str, phone: str) -> int | None:
    """Создаёт запись. Возвращает id или None, если слот уже заняли."""
    try:
        with closing(_conn()) as c, c:
            cur = c.execute(
                "INSERT INTO bookings(tg_id, service, day, slot, name, phone) VALUES (?,?,?,?,?,?)",
                (tg_id, service, day, slot, name, phone),
            )
            return cur.lastrowid
    except sqlite3.IntegrityError:
        return None


def user_bookings(tg_id: int) -> list[sqlite3.Row]:
    with closing(_conn()) as c:
        return c.execute(
            "SELECT * FROM bookings WHERE tg_id=? AND status='active' AND day>=? ORDER BY day, slot",
            (tg_id, date.today().isoformat()),
        ).fetchall()


def cancel_booking(booking_id: int, tg_id: int | None = None) -> sqlite3.Row | None:
    """Отменяет запись (если tg_id задан — только свою). Возвращает отменённую запись."""
    with closing(_conn()) as c, c:
        row = c.execute("SELECT * FROM bookings WHERE id=? AND status='active'", (booking_id,)).fetchone()
        if not row or (tg_id is not None and row["tg_id"] != tg_id):
            return None
        c.execute("UPDATE bookings SET status='cancelled' WHERE id=?", (booking_id,))
        return row


def bookings_for_day(day: str) -> list[sqlite3.Row]:
    with closing(_conn()) as c:
        return c.execute(
            "SELECT * FROM bookings WHERE day=? AND status='active' ORDER BY slot", (day,)
        ).fetchall()
