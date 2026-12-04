// Общая логика записи и отмены — одна для чата и для мини-приложения.
import { SERVICES, BUSINESS } from './config.js';
import { availableDays, freeSlots } from './time.js';
import { createBooking, cancelBooking, takenSlots } from './store.js';
import { bookingText, contactOf, notifyAdmin, menuKb } from './ui.js';
import { show } from './screen.js';

const PHONE_RE = /^\+?[\d\s\-()]{10,18}$/;

export function validate({ service, day, slot, name, phone }) {
  if (!SERVICES[service]) return 'Неизвестная услуга';
  if (!availableDays().includes(day)) return 'Этот день недоступен';
  const n = String(name ?? '').trim();
  if (n.length < 2 || n.length > 50) return 'Имя должно быть от 2 до 50 символов';
  if (!PHONE_RE.test(String(phone ?? '').trim())) return 'Похоже, номер некорректный. Пример: +7 900 123-45-67';
  if (!/^\d\d:\d\d$/.test(String(slot))) return 'Некорректное время';
  return null;
}

// Возвращает { booking } или { error }
export async function book(from, data, source) {
  const error = validate(data);
  if (error) return { error };
  const free = freeSlots(data.day, await takenSlots(data.day));
  if (!free.includes(data.slot)) return { error: 'Это время только что заняли, выберите другое' };

  const booking = await createBooking({
    tgId: from.id, service: data.service, day: data.day, slot: data.slot,
    name: data.name.trim(), phone: data.phone.trim(), source,
  });
  if (!booking) return { error: 'Это время только что заняли, выберите другое' };

  const text = bookingText(booking);
  const via = source === 'app' ? ' · из мини-приложения' : '';
  await notifyAdmin(`🆕 <b>Новая запись #${booking.id}</b> (${contactOf(from)}${via})\n\n${text}`);
  return { booking, text };
}

export const doneText = (text) => `<b>Вы записаны</b>\n\n${text}\n\nЖдём вас: ${BUSINESS.address}`;

export async function confirmToClient(chatId, text) {
  await show(chatId, 'done', doneText(text), menuKb());
}

export async function cancel(from, id) {
  const row = await cancelBooking(id, from.id);
  if (!row) return null;
  await notifyAdmin(`❌ <b>Отмена записи #${row.id}</b>\n\n${bookingText(row)}`);
  return row;
}
