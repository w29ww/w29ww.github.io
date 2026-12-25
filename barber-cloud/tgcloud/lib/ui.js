// Тексты и клавиатуры бота. Все экраны — инлайн-кнопки под баннером (см. lib/screen.js).
import { api, BotApiError } from 'sdk';
import { ADMIN_ID, BUSINESS, MINI_APP_URL, SERVICES } from './config.js';
import { availableDays, humanDay } from './time.js';

// Подписи кнопок старой нижней клавиатуры — чтобы у тех, у кого она осталась, всё работало
export const BTN_BOOK = '📅 Записаться';
export const BTN_MY = '📋 Мои записи';
export const BTN_PRICES = '💈 Услуги и цены';
export const BTN_CONTACTS = '📍 Контакты';

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const inline = (rows) => ({ inline_keyboard: rows });
const titles = { haircut: 'Men’s haircut', combo: 'Haircut + beard', beard: 'Beard trim', kids: 'Kids’ haircut' };
export const title = (code, ru) => ru ? SERVICES[code].title : titles[code];
const toMenu = ru => [{ text: ru ? '« В меню' : '« Menu', callback_data: 'menu' }];

export const menuKb = ru => inline([
  [{ text: ru ? '📅 Записаться онлайн' : '📅 Book online', web_app: { url: MINI_APP_URL } }],
  [{ text: ru ? '💬 Записаться в чате' : '💬 Book in chat', callback_data: 'book' }],
  [{ text: ru ? '📋 Мои записи' : '📋 My bookings', callback_data: 'my' }],
  [{ text: ru ? '💈 Цены' : '💈 Prices', callback_data: 'prices' }, { text: ru ? '📍 Контакты' : '📍 Contact', callback_data: 'contacts' }],
  [{ text: ru ? '🌐 English' : '🌐 Русский', callback_data: ru ? 'lang:en' : 'lang:ru' }],
]);

export const backKb = ru => inline([toMenu(ru)]);

export const phoneRequest = ru => ({
  keyboard: [[{ text: ru ? '📱 Отправить мой номер' : '📱 Share my number', request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
  input_field_placeholder: '+7 900 123-45-67',
});

export function servicesKb(ru) {
  return inline([
    ...Object.entries(SERVICES).map(([code, s]) => [{ text: `${title(code, ru)} · ${s.price} ₽`, callback_data: `svc:${code}` }]),
    toMenu(ru),
  ]);
}

export function daysKb(ru) {
  const days = availableDays().map((d) => ({ text: humanDay(d, ru), callback_data: `day:${d}` }));
  const rows = [];
  for (let i = 0; i < days.length; i += 2) rows.push(days.slice(i, i + 2));
  rows.push([{ text: ru ? '« Назад' : '« Back', callback_data: 'nav:services' }]);
  return inline(rows);
}

export function slotsKb(slots, ru) {
  const btns = slots.map((s) => ({ text: s, callback_data: `slot:${s.replace(':', '-')}` }));
  const rows = [];
  for (let i = 0; i < btns.length; i += 4) rows.push(btns.slice(i, i + 4));
  rows.push([{ text: ru ? '« Назад' : '« Back', callback_data: 'nav:days' }]);
  return inline(rows);
}

export const confirmKb = ru => inline([[{ text: ru ? '✅ Подтвердить' : '✅ Confirm', callback_data: 'ok' }, { text: ru ? 'Отмена' : 'Cancel', callback_data: 'nav:abort' }]]);

export function myBookingsKb(rows, ru) {
  return inline([
    ...rows.map((b) => [{ text: `${ru ? "Отменить" : "Cancel"} ${humanDay(b.day, ru)}, ${b.slot}`, callback_data: `cx:${b.id}` }]),
    toMenu(ru),
  ]);
}

export function bookingText({ service, day, slot, name, phone }, ru) {
  const code = service, s = SERVICES[service];
  const lines = [`<b>${title(code, ru)}</b> · ${s.price} ₽ · ${s.min} ${ru ? "мин" : "min"}`];
  if (day) lines.push(`${humanDay(day, ru)}${slot ? ` ${ru ? "в" : "at"} ${slot}` : ''}`);
  if (name) lines.push(esc(name));
  if (phone) lines.push(esc(phone));
  return lines.join('\n');
}

export const welcomeText = (firstName, ru) => !ru ?
  `<b>Barber Lab</b> · 10 Primernaya St\n\n${firstName ? 'Hi, ' + esc(firstName) + '! ' : ''}Choose a service and time. Your confirmation will appear here. Manage appointments under My bookings.` :
  `<b>${BUSINESS.name}</b> — барбершоп на ${BUSINESS.address.replace('ул. ', 'улице ')}\n\n` +
  `${firstName ? esc(firstName) + ', з' : 'З'}аписывайтесь онлайн: свободное время видно сразу, ` +
  'подтверждение придёт сюда. Отменить можно в «Мои записи».';

export const pricesText = (ru) =>
  (ru ? '<b>Услуги и цены</b>\n\n' : '<b>Services and prices</b>\n\n') +
  Object.entries(SERVICES).map(([code, s]) => `${title(code, ru)} — <b>${s.price} ₽</b> · ${s.min} ${ru ? "мин" : "min"}`).join('\n') +
  (ru ? '\n\nМытьё головы и укладка входят в стоимость.' : '\n\nWash and styling included.');

export const contactsText = (ru) => !ru ? `<b>Barber Lab</b>\n10 Primernaya St\n${BUSINESS.phone}\nMon–Sat 10:00–20:00 (Moscow)` :
  `<b>${BUSINESS.name}</b>\n${BUSINESS.address}\n${BUSINESS.phone}\n${BUSINESS.hours}`;

export async function send(chatId, text, extra = {}) {
  return api.sendMessage({ chat_id: chatId, text, parse_mode: 'HTML', ...extra });
}

export async function notifyAdmin(text) {
  if (!ADMIN_ID) return;
  try {
    await send(ADMIN_ID, text);
  } catch (e) {
    if (!(e instanceof BotApiError)) throw e;
    console.warn('Не удалось уведомить администратора', e.description);
  }
}

export const contactOf = (from) => (from.username ? `@${from.username}` : `id ${from.id}`);
