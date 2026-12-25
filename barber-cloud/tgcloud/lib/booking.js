// Общая логика записи и отмены — одна для чата и для мини-приложения.
import { SERVICES, BUSINESS, ADMIN_ID } from './config.js';
import { availableDays, freeSlots } from './time.js';
import { isRussian, createBooking, cancelBooking, takenSlots } from './store.js';
import { bookingText, contactOf, notifyAdmin, menuKb } from './ui.js';
import { show } from './screen.js';

const PHONE_RE = /^\+?[\d\s\-()]{10,18}$/;

export function validate({ service, day, slot, name, phone }, ru) {
  if (!SERVICES[service]) return ru ? 'Неизвестная услуга' : 'Unknown service';
  if (!availableDays().includes(day)) return ru ? 'Этот день недоступен' : 'This day is unavailable';
  const n = String(name ?? '').trim();
  if (n.length < 2 || n.length > 50) return ru ? 'Имя должно быть от 2 до 50 символов' : 'Enter a name between 2 and 50 characters';
  if (!PHONE_RE.test(String(phone ?? '').trim())) return ru ? 'Похоже, номер некорректный. Пример: +7 900 123-45-67' : 'Invalid phone number. Example: +7 900 123-45-67';
  if (!/^\d\d:\d\d$/.test(String(slot))) return ru ? 'Некорректное время' : 'Invalid time';
  return null;
}

// Возвращает { booking } или { error }
export async function book(from, data, source, ru) {
  const error = validate(data, ru);
  if (error) return { error };
  const free = freeSlots(data.day, await takenSlots(data.day));
  if (!free.includes(data.slot)) return { error: ru ? 'Это время только что заняли, выберите другое' : 'This time is taken. Choose another.' };

  const booking = await createBooking({
    tgId: from.id, service: data.service, day: data.day, slot: data.slot,
    name: data.name.trim(), phone: data.phone.trim(), source,
  });
  if (!booking) return { error: ru ? 'Это время только что заняли, выберите другое' : 'This time is taken. Choose another.' };

  const text = bookingText(booking, ru);
  const adminRu = await isRussian(ADMIN_ID);
  const via = source === 'app' ? (adminRu ? ' · из мини-приложения' : ' · Mini App') : '';
  await notifyAdmin(`🆕 <b>${adminRu ? 'Новая запись' : 'New booking'} #${booking.id}</b> (${contactOf(from)}${via})\n\n${bookingText(booking, adminRu)}`);
  return { booking, text };
}

export const doneText = (text, ru) => !ru ? `<b>Booking confirmed</b>\n\n${text}\n\nSee you at 10 Primernaya St.` : `<b>Вы записаны</b>\n\n${text}\n\nЖдём вас: ${BUSINESS.address}`;

export async function confirmToClient(chatId, text, ru) {
  await show(chatId, 'done', doneText(text, ru), menuKb(ru), ru);
}

export async function cancel(from, id) {
  const row = await cancelBooking(id, from.id);
  if (!row) return null;
  const adminRu = await isRussian(ADMIN_ID);
  await notifyAdmin(`❌ <b>${adminRu ? 'Отмена записи' : 'Cancelled booking'} #${row.id}</b>\n\n${bookingText(row, adminRu)}`);
  return row;
}
