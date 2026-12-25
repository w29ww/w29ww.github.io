import { isRussian } from '../lib/store.js';
// Отмена своей записи из мини-приложения.
import { EndpointError } from 'sdk';
import { cancel } from '../lib/booking.js';

export default async function (input, ctx) {
  const row = await cancel(ctx.initData.user, Number(input.id));
  if (!row) throw new EndpointError((await isRussian(ctx.initData.user.id)) ? 'Запись не найдена или уже отменена' : 'Booking not found or already cancelled', { code: 'NOT_FOUND' });
  return { ok: true, id: row.id };
}
