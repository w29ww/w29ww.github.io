"""
Сервер заявок: форма на сайте -> база -> Telegram администратору -> Google Таблица.

- раздаёт лендинг из ../landing
- POST /api/lead     — приём заявки (валидация, антиспам, лимит запросов)
- GET  /api/config   — публичные настройки для сайта (ссылка на бота)
- GET  /api/leads.csv — выгрузка заявок в CSV (заголовок X-Admin-Key)

Telegram и Google Sheets подключаются, только если заданы их ключи в .env,
поэтому сервер запускается и работает «из коробки».

Запуск:  uvicorn server:app --reload --port 8000
"""

from __future__ import annotations

import csv
import io
import logging
import os
import re
import secrets
import sqlite3
import time
from collections import defaultdict, deque
from contextlib import closing
from datetime import date, datetime
from html import escape
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

BASE_DIR = Path(__file__).resolve().parent
LANDING_DIR = BASE_DIR.parent / "landing"
load_dotenv(BASE_DIR / ".env")

BOT_TOKEN = os.getenv("BOT_TOKEN", "")
ADMIN_ID = os.getenv("ADMIN_ID", "")
BOT_USERNAME = os.getenv("BOT_USERNAME", "")
ADMIN_KEY = os.getenv("ADMIN_KEY", "")
GOOGLE_CREDENTIALS_FILE = os.getenv("GOOGLE_CREDENTIALS_FILE", "")
GOOGLE_SHEET_ID = os.getenv("GOOGLE_SHEET_ID", "")
DB_PATH = BASE_DIR / os.getenv("DB_FILE", "leads.db")

SERVICES = {
    "haircut": "Мужская стрижка",
    "beard": "Стрижка бороды",
    "combo": "Стрижка + борода",
    "kids": "Детская стрижка",
}

log = logging.getLogger("leads")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

app = FastAPI(title="Barber Lab — заявки", docs_url="/api/docs", redoc_url=None)


# ---------- Модель заявки ----------

class Lead(BaseModel):
    name: str = Field(min_length=2, max_length=50)
    phone: str = Field(max_length=25)
    service: str
    date: str | None = None
    comment: str = Field(default="", max_length=500)
    consent: bool
    website: str = ""  # поле-ловушка: люди его не видят, боты заполняют

    @field_validator("name", "comment")
    @classmethod
    def strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        digits = re.sub(r"\D", "", v)
        if not 10 <= len(digits) <= 15:
            raise ValueError("Некорректный номер телефона")
        return v.strip()

    @field_validator("service")
    @classmethod
    def check_service(cls, v: str) -> str:
        if v not in SERVICES:
            raise ValueError("Неизвестная услуга")
        return v

    @field_validator("date")
    @classmethod
    def check_date(cls, v: str | None) -> str | None:
        if not v:
            return None
        try:
            d = date.fromisoformat(v)
        except ValueError:
            raise ValueError("Некорректная дата") from None
        if d < date.today():
            raise ValueError("Дата не может быть в прошлом")
        return v

    @field_validator("consent")
    @classmethod
    def check_consent(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Нужно согласие на обработку данных")
        return v


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    # Отдаём сайту понятную строку вместо технического списка ошибок
    first = exc.errors()[0]
    msg = str(first.get("msg", "Проверьте данные формы")).removeprefix("Value error, ")
    if first.get("type") in {"string_too_short", "string_too_long"} and "name" in first.get("loc", ()):
        msg = "Имя должно быть от 2 до 50 символов"
    return JSONResponse(status_code=422, content={"detail": msg})


# ---------- Хранилище ----------

def db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


with closing(db()) as _c, _c:
    _c.execute(
        """CREATE TABLE IF NOT EXISTS leads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at TEXT NOT NULL,
            name TEXT, phone TEXT, service TEXT, date TEXT, comment TEXT,
            ip TEXT, telegram_sent INTEGER DEFAULT 0, sheet_sent INTEGER DEFAULT 0
        )"""
    )


def save_lead(lead: Lead, ip: str) -> int:
    with closing(db()) as c, c:
        cur = c.execute(
            "INSERT INTO leads(created_at, name, phone, service, date, comment, ip) VALUES (?,?,?,?,?,?,?)",
            (datetime.now().isoformat(timespec="seconds"), lead.name, lead.phone,
             lead.service, lead.date, lead.comment, ip),
        )
        return cur.lastrowid


def mark(lead_id: int, column: str) -> None:
    assert column in {"telegram_sent", "sheet_sent"}
    with closing(db()) as c, c:
        c.execute(f"UPDATE leads SET {column}=1 WHERE id=?", (lead_id,))


# ---------- Интеграции (выполняются в фоне, ответ сайту не ждёт) ----------

async def send_to_telegram(lead_id: int, lead: Lead) -> None:
    if not (BOT_TOKEN and ADMIN_ID):
        return
    when = date.fromisoformat(lead.date).strftime("%d.%m.%Y") if lead.date else "не указана"
    text = (
        f"📩 <b>Заявка с сайта #{lead_id}</b>\n\n"
        f"👤 {escape(lead.name)}\n📱 {escape(lead.phone)}\n"
        f"💈 {SERVICES[lead.service]}\n📅 {when}"
    )
    if lead.comment:
        text += f"\n💬 {escape(lead.comment)}"
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.post(
                f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage",
                json={"chat_id": ADMIN_ID, "text": text, "parse_mode": "HTML"},
            )
            r.raise_for_status()
        mark(lead_id, "telegram_sent")
    except httpx.HTTPError as exc:
        log.error("Telegram: не удалось отправить заявку #%s: %s", lead_id, exc)


def send_to_sheet(lead_id: int, lead: Lead) -> None:
    if not (GOOGLE_CREDENTIALS_FILE and GOOGLE_SHEET_ID):
        return
    try:
        import gspread

        gc = gspread.service_account(filename=str(BASE_DIR / GOOGLE_CREDENTIALS_FILE))
        ws = gc.open_by_key(GOOGLE_SHEET_ID).sheet1
        if not ws.row_values(1):
            ws.append_row(["#", "Дата заявки", "Имя", "Телефон", "Услуга", "Желаемая дата", "Комментарий"])
        ws.append_row([
            lead_id, datetime.now().strftime("%d.%m.%Y %H:%M"), lead.name, lead.phone,
            SERVICES[lead.service], lead.date or "", lead.comment,
        ], value_input_option="USER_ENTERED")
        mark(lead_id, "sheet_sent")
    except Exception as exc:  # gspread бросает разные типы ошибок
        log.error("Google Sheets: не удалось записать заявку #%s: %s", lead_id, exc)


# ---------- Простейший лимит: не больше 5 заявок с IP за 10 минут ----------

RATE_LIMIT, RATE_WINDOW = 5, 600
_hits: dict[str, deque] = defaultdict(deque)


def rate_limited(ip: str) -> bool:
    now, q = time.monotonic(), _hits[ip]
    while q and now - q[0] > RATE_WINDOW:
        q.popleft()
    if len(q) >= RATE_LIMIT:
        return True
    q.append(now)
    return False


# ---------- API ----------

@app.get("/api/config")
def public_config() -> dict:
    return {"bot_username": BOT_USERNAME}


@app.post("/api/lead")
async def create_lead(lead: Lead, request: Request, background: BackgroundTasks) -> dict:
    ip = request.client.host if request.client else "unknown"
    if lead.website:
        log.info("Спам-бот отсеян (ip %s)", ip)
        return {"ok": True}  # не выдаём боту, что его поймали
    if rate_limited(ip):
        raise HTTPException(429, "Слишком много заявок. Попробуйте позже или позвоните нам.")
    lead_id = save_lead(lead, ip)
    background.add_task(send_to_telegram, lead_id, lead)
    background.add_task(send_to_sheet, lead_id, lead)
    log.info("Заявка #%s: %s, %s", lead_id, lead.name, SERVICES[lead.service])
    return {"ok": True, "id": lead_id}


@app.get("/api/leads.csv")
def export_csv(x_admin_key: str = Header(default="")) -> StreamingResponse:
    if not ADMIN_KEY or not secrets.compare_digest(x_admin_key, ADMIN_KEY):
        raise HTTPException(403, "Доступ запрещён")
    with closing(db()) as c:
        rows = c.execute("SELECT * FROM leads ORDER BY id").fetchall()
    buf = io.StringIO()
    buf.write("﻿")  # BOM, чтобы Excel правильно открыл кириллицу
    writer = csv.writer(buf, delimiter=";")
    writer.writerow(rows[0].keys() if rows else ["id"])
    writer.writerows([tuple(r) for r in rows])
    buf.seek(0)
    return StreamingResponse(
        buf, media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=leads.csv"},
    )


# Лендинг — последним, чтобы не перекрывать /api
app.mount("/", StaticFiles(directory=LANDING_DIR, html=True), name="landing")
