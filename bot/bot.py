"""
Telegram-бот записи клиентов в барбершоп.

Клиент: выбор услуги -> дня -> свободного времени -> имя -> телефон -> подтверждение,
просмотр и отмена своих записей.
Администратор: уведомления о новых записях и отменах, /admin — расписание,
/broadcast <текст> — рассылка всем пользователям бота.
"""

from __future__ import annotations

import asyncio
import logging
import re
from datetime import date, timedelta

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.exceptions import TelegramAPIError
from aiogram.filters import Command, CommandObject, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import BotCommand, BotCommandScopeChat, CallbackQuery, Message
from html import escape

import db
import keyboards as kb
from config import ADDRESS, ADMIN_ID, BOT_TOKEN, BUSINESS_NAME, PHONE, SERVICES, WORK_HOURS

router = Router()
PHONE_RE = re.compile(r"^\+?[\d\s\-()]{10,18}$")


class Booking(StatesGroup):
    service = State()
    day = State()
    slot = State()
    name = State()
    phone = State()
    confirm = State()


def is_admin(user_id: int) -> bool:
    return ADMIN_ID != 0 and user_id == ADMIN_ID


def booking_text(service: str, day: str, slot: str, name: str = "", phone: str = "") -> str:
    title, price, minutes = SERVICES[service]
    lines = [
        f"💈 <b>{title}</b> — {price} ₽ ({minutes} мин)",
        f"📅 {kb.human_day(day)} в {slot}",
    ]
    if name:
        lines.append(f"👤 {escape(name)}")
    if phone:
        lines.append(f"📱 {escape(phone)}")
    return "\n".join(lines)


async def notify_admin(bot: Bot, text: str) -> None:
    if not ADMIN_ID:
        return
    try:
        await bot.send_message(ADMIN_ID, text)
    except TelegramAPIError as exc:
        logging.warning("Не удалось уведомить администратора: %s", exc)


# ---------- Общие команды ----------

@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext) -> None:
    await state.clear()
    u = message.from_user
    db.upsert_user(u.id, u.username, u.full_name)
    await message.answer(
        f"Привет, {escape(u.first_name)}! 👋\n"
        f"Это бот барбершопа <b>{BUSINESS_NAME}</b>. Здесь можно записаться на стрижку "
        f"за полминуты, посмотреть цены и отменить запись.",
        reply_markup=kb.main_menu(),
    )


@router.message(Command("cancel"))
async def cmd_cancel(message: Message, state: FSMContext) -> None:
    await state.clear()
    await message.answer("Действие отменено.", reply_markup=kb.main_menu())


@router.message(F.text == kb.BTN_PRICES)
async def show_prices(message: Message) -> None:
    lines = [f"• {t} — <b>{p} ₽</b> ({m} мин)" for t, p, m in SERVICES.values()]
    await message.answer("<b>Услуги и цены</b>\n\n" + "\n".join(lines))


@router.message(F.text == kb.BTN_CONTACTS)
async def show_contacts(message: Message) -> None:
    await message.answer(
        f"<b>{BUSINESS_NAME}</b>\n📍 {ADDRESS}\n📞 {PHONE}\n🕙 {WORK_HOURS}"
    )


# ---------- Запись ----------

@router.message(F.text == kb.BTN_BOOK)
async def start_booking(message: Message, state: FSMContext) -> None:
    u = message.from_user
    db.upsert_user(u.id, u.username, u.full_name)
    await state.clear()
    await state.set_state(Booking.service)
    await message.answer("Выберите услугу:", reply_markup=kb.services_kb())


@router.callback_query(kb.NavCB.filter(F.to == "abort"))
async def nav_abort(call: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    await call.message.edit_text("Запись отменена. Возвращайтесь, когда будет удобно 🙂")
    await call.answer()


@router.callback_query(kb.NavCB.filter(F.to == "services"))
async def nav_services(call: CallbackQuery, state: FSMContext) -> None:
    await state.set_state(Booking.service)
    await call.message.edit_text("Выберите услугу:", reply_markup=kb.services_kb())
    await call.answer()


@router.callback_query(Booking.service, kb.ServiceCB.filter())
async def pick_service(call: CallbackQuery, callback_data: kb.ServiceCB, state: FSMContext) -> None:
    if callback_data.code not in SERVICES:
        await call.answer("Услуга не найдена", show_alert=True)
        return
    await state.update_data(service=callback_data.code)
    await state.set_state(Booking.day)
    title = SERVICES[callback_data.code][0]
    await call.message.edit_text(f"<b>{title}</b>\nВыберите день:", reply_markup=kb.days_kb())
    await call.answer()


@router.callback_query(kb.NavCB.filter(F.to == "days"))
async def nav_days(call: CallbackQuery, state: FSMContext) -> None:
    data = await state.get_data()
    if "service" not in data:
        await nav_services(call, state)
        return
    await state.set_state(Booking.day)
    await call.message.edit_text(
        f"<b>{SERVICES[data['service']][0]}</b>\nВыберите день:", reply_markup=kb.days_kb()
    )
    await call.answer()


@router.callback_query(Booking.day, kb.DayCB.filter())
async def pick_day(call: CallbackQuery, callback_data: kb.DayCB, state: FSMContext) -> None:
    day = callback_data.day
    if day not in kb.available_days():
        await call.answer("Этот день недоступен", show_alert=True)
        return
    slots = kb.free_slots(day, db.taken_slots(day))
    if not slots:
        await call.answer("На этот день свободного времени нет 😔 Выберите другой.", show_alert=True)
        return
    await state.update_data(day=day)
    await state.set_state(Booking.slot)
    await call.message.edit_text(
        f"{kb.human_day(day)} — свободное время:", reply_markup=kb.slots_kb(slots)
    )
    await call.answer()


@router.callback_query(Booking.slot, kb.SlotCB.filter())
async def pick_slot(call: CallbackQuery, callback_data: kb.SlotCB, state: FSMContext) -> None:
    slot = callback_data.slot.replace("-", ":")
    data = await state.get_data()
    if slot not in kb.free_slots(data["day"], db.taken_slots(data["day"])):
        await call.answer("Это время только что заняли, выберите другое.", show_alert=True)
        return
    await state.update_data(slot=slot)
    await state.set_state(Booking.name)
    await call.message.edit_text(booking_text(data["service"], data["day"], slot))
    await call.message.answer("Как вас зовут?")
    await call.answer()


@router.message(Booking.name, F.text)
async def enter_name(message: Message, state: FSMContext) -> None:
    name = message.text.strip()
    if not 2 <= len(name) <= 50:
        await message.answer("Введите имя от 2 до 50 символов.")
        return
    await state.update_data(name=name)
    await state.set_state(Booking.phone)
    await message.answer(
        "Оставьте номер телефона — нажмите кнопку ниже или введите вручную:",
        reply_markup=kb.phone_request(),
    )


@router.message(Booking.phone, F.contact | F.text)
async def enter_phone(message: Message, state: FSMContext) -> None:
    phone = message.contact.phone_number if message.contact else message.text.strip()
    if not PHONE_RE.match(phone):
        await message.answer("Похоже, номер некорректный. Пример: +7 900 123-45-67")
        return
    await state.update_data(phone=phone)
    await state.set_state(Booking.confirm)
    d = await state.get_data()
    await message.answer("Проверьте данные:", reply_markup=kb.main_menu())
    await message.answer(
        booking_text(d["service"], d["day"], d["slot"], d["name"], phone),
        reply_markup=kb.confirm_kb(),
    )


@router.callback_query(Booking.confirm, kb.ConfirmCB.filter())
async def confirm(call: CallbackQuery, state: FSMContext, bot: Bot) -> None:
    d = await state.get_data()
    booking_id = db.create_booking(
        call.from_user.id, d["service"], d["day"], d["slot"], d["name"], d["phone"]
    )
    if booking_id is None:
        await state.set_state(Booking.day)
        await call.message.edit_text(
            "Увы, это время только что заняли 😔 Выберите другой день или время:",
            reply_markup=kb.days_kb(),
        )
        await call.answer()
        return
    await state.clear()
    text = booking_text(d["service"], d["day"], d["slot"], d["name"], d["phone"])
    await call.message.edit_text(f"✅ <b>Вы записаны!</b>\n\n{text}\n\nЖдём вас по адресу: {ADDRESS}")
    await call.answer("Готово!")
    user = call.from_user
    contact = f"@{user.username}" if user.username else f"id {user.id}"
    await notify_admin(bot, f"🆕 <b>Новая запись #{booking_id}</b> ({contact})\n\n{text}")


# ---------- Мои записи ----------

@router.message(F.text == kb.BTN_MY)
async def my_bookings(message: Message) -> None:
    rows = db.user_bookings(message.from_user.id)
    if not rows:
        await message.answer("У вас нет предстоящих записей.")
        return
    text = "\n\n".join(booking_text(r["service"], r["day"], r["slot"]) for r in rows)
    await message.answer(f"<b>Ваши записи:</b>\n\n{text}", reply_markup=kb.my_bookings_kb(rows))


@router.callback_query(kb.CancelCB.filter())
async def cancel_booking(call: CallbackQuery, callback_data: kb.CancelCB, bot: Bot) -> None:
    row = db.cancel_booking(callback_data.booking_id, call.from_user.id)
    if not row:
        await call.answer("Запись не найдена или уже отменена.", show_alert=True)
        return
    text = booking_text(row["service"], row["day"], row["slot"], row["name"], row["phone"])
    await call.message.edit_text(f"❌ Запись отменена:\n\n{text}")
    await call.answer()
    await notify_admin(bot, f"❌ <b>Отмена записи #{row['id']}</b>\n\n{text}")


# ---------- Администратор ----------

@router.message(Command("admin"))
async def admin_schedule(message: Message) -> None:
    if not is_admin(message.from_user.id):
        return
    parts = []
    for offset, label in ((0, "Сегодня"), (1, "Завтра")):
        day = (date.today() + timedelta(days=offset)).isoformat()
        rows = db.bookings_for_day(day)
        lines = [
            f"{r['slot']} — {SERVICES[r['service']][0]}, {escape(r['name'])}, {escape(r['phone'])}"
            for r in rows
        ] or ["записей нет"]
        parts.append(f"<b>{label} ({kb.human_day(day)})</b>\n" + "\n".join(lines))
    parts.append("Рассылка: /broadcast текст сообщения")
    await message.answer("\n\n".join(parts))


@router.message(Command("broadcast"))
async def broadcast(message: Message, command: CommandObject, bot: Bot) -> None:
    if not is_admin(message.from_user.id):
        return
    if not command.args:
        await message.answer("Использование: /broadcast текст сообщения")
        return
    sent = failed = 0
    for uid in db.all_user_ids():
        try:
            await bot.send_message(uid, command.args)
            sent += 1
        except TelegramAPIError:
            failed += 1
        await asyncio.sleep(0.05)  # лимиты Telegram ~30 сообщений/сек
    await message.answer(f"Рассылка завершена: доставлено {sent}, ошибок {failed}.")


@router.message()
async def fallback(message: Message) -> None:
    await message.answer("Выберите действие в меню ниже 👇", reply_markup=kb.main_menu())


async def setup_profile(bot: Bot) -> None:
    """Меню команд и описание бота. Админ видит в меню ещё и свои команды."""
    user_cmds = [
        BotCommand(command="start", description="Главное меню"),
        BotCommand(command="cancel", description="Отменить текущее действие"),
    ]
    try:
        await bot.set_my_commands(user_cmds)
        if ADMIN_ID:
            await bot.set_my_commands(
                user_cmds + [
                    BotCommand(command="admin", description="Расписание на сегодня и завтра"),
                    BotCommand(command="broadcast", description="Рассылка всем клиентам"),
                ],
                scope=BotCommandScopeChat(chat_id=ADMIN_ID),
            )
        await bot.set_my_description(
            f"Онлайн-запись в барбершоп {BUSINESS_NAME}: выберите услугу, день и свободное время. "
            f"Здесь же можно посмотреть цены и отменить запись."
        )
        await bot.set_my_short_description(f"Запись в {BUSINESS_NAME} за полминуты")
    except TelegramAPIError as exc:
        logging.warning("Не удалось обновить профиль бота: %s", exc)


async def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    if not BOT_TOKEN:
        raise SystemExit("Не задан BOT_TOKEN. Скопируйте .env.example в .env и вставьте токен от @BotFather.")
    db.init()
    bot = Bot(BOT_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher(storage=MemoryStorage())
    dp.include_router(router)
    await setup_profile(bot)
    logging.info("Бот запущен")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
