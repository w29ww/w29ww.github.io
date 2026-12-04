"""Настройки бота. Секреты берутся из файла .env (см. .env.example)."""

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

BOT_TOKEN = os.getenv("BOT_TOKEN", "")
# Telegram ID администратора (узнать свой можно у @userinfobot)
ADMIN_ID = int(os.getenv("ADMIN_ID", "0") or 0)
DB_PATH = BASE_DIR / os.getenv("DB_FILE", "bookings.db")

BUSINESS_NAME = "Barber Lab"
ADDRESS = "ул. Примерная, 10"
PHONE = "+7 (900) 000-00-00"
WORK_HOURS = "Пн–Сб 10:00–20:00"

# Услуги: код -> (название, цена в ₽, длительность в минутах)
SERVICES: dict[str, tuple[str, int, int]] = {
    "haircut": ("Мужская стрижка", 1500, 60),
    "beard": ("Стрижка бороды", 900, 30),
    "combo": ("Стрижка + борода", 2200, 60),
    "kids": ("Детская стрижка", 1000, 60),
}

# Слоты записи и горизонт в днях
SLOTS = [f"{h:02d}:00" for h in range(10, 20)]
DAYS_AHEAD = 7
DAY_OFF_WEEKDAYS = {6}  # 6 = воскресенье
