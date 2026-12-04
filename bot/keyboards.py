"""Клавиатуры и callback-данные."""

from __future__ import annotations

from datetime import date, datetime, timedelta

from aiogram.filters.callback_data import CallbackData
from aiogram.types import KeyboardButton, ReplyKeyboardMarkup
from aiogram.utils.keyboard import InlineKeyboardBuilder

from config import DAY_OFF_WEEKDAYS, DAYS_AHEAD, SERVICES, SLOTS

WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"]

BTN_BOOK = "📅 Записаться"
BTN_MY = "📋 Мои записи"
BTN_PRICES = "💈 Услуги и цены"
BTN_CONTACTS = "📍 Контакты"


class ServiceCB(CallbackData, prefix="svc"):
    code: str


class DayCB(CallbackData, prefix="day"):
    day: str  # YYYY-MM-DD


class SlotCB(CallbackData, prefix="slot"):
    slot: str  # "HH-MM" (двоеточие зарезервировано под разделитель)


class NavCB(CallbackData, prefix="nav"):
    to: str  # services | days | abort


class ConfirmCB(CallbackData, prefix="ok"):
    pass


class CancelCB(CallbackData, prefix="cancel"):
    booking_id: int


def human_day(day: str) -> str:
    d = date.fromisoformat(day)
    return f"{WEEKDAYS[d.weekday()]}, {d.strftime('%d.%m')}"


def main_menu() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=BTN_BOOK), KeyboardButton(text=BTN_MY)],
            [KeyboardButton(text=BTN_PRICES), KeyboardButton(text=BTN_CONTACTS)],
        ],
        resize_keyboard=True,
    )


def phone_request() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[[KeyboardButton(text="📱 Отправить мой номер", request_contact=True)]],
        resize_keyboard=True,
        one_time_keyboard=True,
    )


def services_kb():
    kb = InlineKeyboardBuilder()
    for code, (title, price, _) in SERVICES.items():
        kb.button(text=f"{title} — {price} ₽", callback_data=ServiceCB(code=code))
    kb.button(text="✖ Отмена", callback_data=NavCB(to="abort"))
    kb.adjust(1)
    return kb.as_markup()


def available_days() -> list[str]:
    days, d = [], date.today()
    while len(days) < DAYS_AHEAD:
        if d.weekday() not in DAY_OFF_WEEKDAYS:
            days.append(d.isoformat())
        d += timedelta(days=1)
    return days


def days_kb():
    kb = InlineKeyboardBuilder()
    for day in available_days():
        kb.button(text=human_day(day), callback_data=DayCB(day=day))
    kb.button(text="« Назад", callback_data=NavCB(to="services"))
    kb.adjust(2)
    return kb.as_markup()


def free_slots(day: str, taken: set[str]) -> list[str]:
    now = datetime.now()
    result = []
    for slot in SLOTS:
        if slot in taken:
            continue
        if day == now.date().isoformat() and slot <= now.strftime("%H:%M"):
            continue  # прошедшее время сегодня
        result.append(slot)
    return result


def slots_kb(slots: list[str]):
    kb = InlineKeyboardBuilder()
    for slot in slots:
        kb.button(text=slot, callback_data=SlotCB(slot=slot.replace(":", "-")))
    kb.button(text="« Назад", callback_data=NavCB(to="days"))
    kb.adjust(4)
    return kb.as_markup()


def confirm_kb():
    kb = InlineKeyboardBuilder()
    kb.button(text="✅ Подтвердить", callback_data=ConfirmCB())
    kb.button(text="✖ Отмена", callback_data=NavCB(to="abort"))
    kb.adjust(2)
    return kb.as_markup()


def my_bookings_kb(bookings):
    kb = InlineKeyboardBuilder()
    for b in bookings:
        kb.button(
            text=f"Отменить {human_day(b['day'])} {b['slot']}",
            callback_data=CancelCB(booking_id=b["id"]),
        )
    kb.adjust(1)
    return kb.as_markup()
