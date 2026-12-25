// Доступ к базе: пользователи, записи, состояние диалога.
import { db, api } from 'sdk';
import { eq, and, gte, asc } from 'sdk/db';
import { users, bookings, dialogs } from '../schema.js';
import { MINI_APP_URL } from './config.js';
import { todayIso } from './time.js';

export async function upsertUser(from) {
  const fullName = [from.first_name, from.last_name].filter(Boolean).join(' ');
  await db.insert(users)
    .values({ tgId: from.id, username: from.username ?? null, fullName })
    .onConflictDoUpdate({ target: users.tgId, set: { username: from.username ?? null, fullName } })
    .run();
}

export async function allUserIds() {
  const rows = await db.select({ id: users.tgId }).from(users).all();
  return rows.map((r) => r.id);
}

export async function takenSlots(day) {
  const rows = await db.select({ slot: bookings.slot }).from(bookings)
    .where(and(eq(bookings.day, day), eq(bookings.status, 'active'))).all();
  return new Set(rows.map((r) => r.slot));
}

// Возвращает созданную запись или null, если слот уже заняли (сработал уникальный индекс)
export async function createBooking(b) {
  try {
    const [row] = await db.insert(bookings).values(b).returning().run();
    return row;
  } catch (e) {
    if (String(e?.message ?? e).toLowerCase().includes('unique')) return null;
    throw e;
  }
}

export async function userBookings(tgId) {
  return db.select().from(bookings)
    .where(and(eq(bookings.tgId, tgId), eq(bookings.status, 'active'), gte(bookings.day, todayIso())))
    .orderBy(asc(bookings.day), asc(bookings.slot))
    .all();
}

// Отменяет запись (если tgId задан — только свою). Возвращает отменённую запись или null.
export async function cancelBooking(id, tgId = null) {
  const row = await db.select().from(bookings)
    .where(and(eq(bookings.id, id), eq(bookings.status, 'active'))).get();
  if (!row || (tgId !== null && row.tgId !== tgId)) return null;
  await db.update(bookings).set({ status: 'cancelled' }).where(eq(bookings.id, id)).run();
  return row;
}

export async function bookingsForDay(day) {
  return db.select().from(bookings)
    .where(and(eq(bookings.day, day), eq(bookings.status, 'active')))
    .orderBy(asc(bookings.slot))
    .all();
}

export async function getDialog(tgId) {
  return db.select().from(dialogs).where(eq(dialogs.tgId, tgId)).get();
}

export async function setDialog(tgId, step, data) {
  await db.insert(dialogs).values({ tgId, step, data })
    .onConflictDoUpdate({ target: dialogs.tgId, set: { step, data } })
    .run();
}

export async function clearDialog(tgId) {
  await db.delete(dialogs).where(eq(dialogs.tgId, tgId)).run();
}

export async function isRussian(id) {
  const row = await db.select({ language: users.language }).from(users).where(eq(users.tgId, id)).get();
  return row?.language === 'ru';
}

export async function setLanguage(from, ru) {
  await upsertUser(from);
  await db.update(users).set({ language: ru ? 'ru' : 'en' }).where(eq(users.tgId, from.id)).run();
}

export async function updateMenu(id, ru) {
  await api.setChatMenuButton({ chat_id: id, menu_button: {
    type: 'web_app', text: ru ? 'Запись' : 'Book', web_app: { url: MINI_APP_URL },
  } }).catch(() => console.warn('Menu button update failed'));
}
