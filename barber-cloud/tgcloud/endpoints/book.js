import { isRussian } from '../lib/store.js';
// Запись из мини-приложения. Пользователь уже проверен платформой (ctx.initData).
import { EndpointError } from 'sdk';
import { book, confirmToClient } from '../lib/booking.js';
import { humanDay } from '../lib/time.js';

export default async function (input, ctx) {
  const user = ctx.initData.user;
  const ru = await isRussian(user.id);
  const res = await book(user, {
    service: input.service, day: input.day, slot: input.slot, name: input.name, phone: input.phone,
  }, 'app', ru);
  if (res.error) throw new EndpointError(res.error, { code: 'BOOKING_FAILED' });
  // подтверждение приходит и в чат с ботом, чтобы запись не потерялась
  try { await confirmToClient(user.id, res.text, ru); } catch (e) { console.warn('confirm message failed', e); }
  const b = res.booking;
  return { id: b.id, service: b.service, day: b.day, label: humanDay(b.day, ru), slot: b.slot };
}
