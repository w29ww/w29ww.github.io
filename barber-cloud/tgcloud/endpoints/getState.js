// Всё, что нужно мини-приложению при открытии: услуги, дни со свободным временем, мои записи.
import { BUSINESS, SERVICES } from '../lib/config.js';
import { availableDays, freeSlots, humanDay } from '../lib/time.js';
import { takenSlots, upsertUser, userBookings } from '../lib/store.js';

export default async function (input, ctx) {
  const user = ctx.initData.user;
  await upsertUser(user);
  const days = [];
  for (const day of availableDays()) {
    days.push({ day, label: humanDay(day), free: freeSlots(day, await takenSlots(day)) });
  }
  const mine = (await userBookings(user.id)).map((b) => ({
    id: b.id, service: b.service, day: b.day, label: humanDay(b.day), slot: b.slot,
  }));
  return { business: BUSINESS, services: SERVICES, days, mine, firstName: user.first_name ?? '' };
}
