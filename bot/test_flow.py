"""
Офлайн-тест сценария записи: апдейты прогоняются через настоящий диспетчер,
а запросы к Telegram перехватывает фейковая сессия. Токен не нужен.

Запуск: python test_flow.py
"""

import asyncio
import os
import tempfile
from datetime import datetime

os.environ["DB_FILE"] = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["ADMIN_ID"] = "999"

from aiogram import Bot, Dispatcher  # noqa: E402
from aiogram.client.session.base import BaseSession  # noqa: E402
from aiogram.fsm.storage.memory import MemoryStorage  # noqa: E402
from aiogram.methods import EditMessageText, SendMessage  # noqa: E402
from aiogram.types import CallbackQuery, Chat, Contact, Message, Update, User  # noqa: E402

import bot as app  # noqa: E402
import db  # noqa: E402
import keyboards as kb  # noqa: E402

USER = User(id=1, is_bot=False, first_name="Иван", username="ivan")
CHAT = Chat(id=1, type="private")


class FakeSession(BaseSession):
    def __init__(self):
        super().__init__()
        self.calls = []

    async def make_request(self, bot, method, timeout=None):
        self.calls.append(method)
        if isinstance(method, (SendMessage, EditMessageText)):
            return Message(
                message_id=len(self.calls), date=datetime.now(),
                chat=Chat(id=getattr(method, "chat_id", 1) or 1, type="private"),
                text=method.text,
            )
        return True

    async def close(self):
        pass

    async def stream_content(self, *a, **k):
        yield b""


_uid = 0


def msg(text=None, contact=None):
    global _uid
    _uid += 1
    return Update(update_id=_uid, message=Message(
        message_id=_uid, date=datetime.now(), chat=CHAT, from_user=USER, text=text, contact=contact,
    ))


def cb(data):
    global _uid
    _uid += 1
    base = Message(message_id=1, date=datetime.now(), chat=CHAT, text="...")
    return Update(update_id=_uid, callback_query=CallbackQuery(
        id=str(_uid), from_user=USER, chat_instance="x", message=base, data=data,
    ))


def last_texts(session, n=3):
    return [getattr(c, "text", None) for c in session.calls[-n:] if getattr(c, "text", None)]


async def main():
    db.init()
    session = FakeSession()
    bot = Bot("123456:TEST", session=session)
    dp = Dispatcher(storage=MemoryStorage())
    dp.include_router(app.router)

    async def feed(update):
        await dp.feed_update(bot, update)

    day = kb.available_days()[-1]  # дальний день, чтобы не мешало текущее время
    await feed(msg("/start"))
    await feed(msg(kb.BTN_BOOK))
    await feed(cb(kb.ServiceCB(code="combo").pack()))
    await feed(cb(kb.DayCB(day=day).pack()))
    await feed(cb(kb.SlotCB(slot="12-00").pack()))
    await feed(msg("Иван"))
    await feed(msg("abc"))  # неверный телефон
    assert "некорректный" in last_texts(session, 1)[0]
    await feed(msg(contact=Contact(phone_number="+79001234567", first_name="Иван", user_id=1)))
    await feed(cb(kb.ConfirmCB().pack()))

    texts = [getattr(c, "text", "") or "" for c in session.calls]
    assert any("Вы записаны" in t for t in texts), "нет подтверждения"
    admin_msgs = [c for c in session.calls if isinstance(c, SendMessage) and c.chat_id == 999]
    assert admin_msgs and "Новая запись" in admin_msgs[-1].text, "админ не уведомлён"
    assert "12:00" in db.taken_slots(day)
    print("✓ запись создана, админ уведомлён")

    # слот занят -> его нет в клавиатуре
    assert "12:00" not in kb.free_slots(day, db.taken_slots(day))
    # двойная запись на тот же слот невозможна
    assert db.create_booking(2, "beard", day, "12:00", "Пётр", "+79000000000") is None
    print("✓ занятый слот недоступен")

    await feed(msg(kb.BTN_MY))
    assert "Ваши записи" in last_texts(session, 1)[0]
    booking_id = db.user_bookings(1)[0]["id"]
    await feed(cb(kb.CancelCB(booking_id=booking_id).pack()))
    assert "12:00" not in db.taken_slots(day)
    print("✓ отмена записи работает")

    # admin-команды не отвечают обычному пользователю
    before = len(session.calls)
    await feed(msg("/admin"))
    assert len(session.calls) == before
    print("✓ /admin закрыт для обычных пользователей")

    # все callback_data укладываются в лимит Telegram 64 байта
    for packed in (kb.DayCB(day=day).pack(), kb.CancelCB(booking_id=10**9).pack()):
        assert len(packed.encode()) <= 64
    print("\nВсе проверки пройдены.")


asyncio.run(main())
