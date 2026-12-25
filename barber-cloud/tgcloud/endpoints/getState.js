// Всё, что нужно мини-приложению при открытии: услуги, дни со свободным временем, мои записи.
import { BUSINESS, SERVICES } from '../lib/config.js';
import { availableDays, freeSlots, humanDay } from '../lib/time.js';
import { title } from "../lib/ui.js";
import { isRussian, setLanguage, updateMenu, takenSlots, upsertUser, userBookings } from '../lib/store.js';

export default async function (input, ctx) {
  const user = ctx.initData.user;
  if (input?.language === 'ru' || input?.language === 'en') {
    await setLanguage(user, input.language === 'ru');
    await updateMenu(user.id, input.language === 'ru');
  } else await upsertUser(user);
  const ru = await isRussian(user.id);
  const services = {};
  for (const [code, service] of Object.entries(SERVICES)) {
    services[code] = { title: title(code, ru), min: service.min, price: service.price };
  }
  const days = [];
  for (const day of availableDays()) {
    days.push({ day, label: humanDay(day, ru), free: freeSlots(day, await takenSlots(day)) });
  }
  const mine = (await userBookings(user.id)).map((b) => ({
    id: b.id, service: b.service, day: b.day, label: humanDay(b.day, ru), slot: b.slot,
  }));
  return { language: ru ? "ru" : "en", business: { hours: ru ? BUSINESS.hours : "Mon–Sat 10:00–20:00" }, services, days, mine, firstName: user.first_name ?? '' };
}
