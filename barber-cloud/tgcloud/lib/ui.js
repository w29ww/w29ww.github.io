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
const toMenu = [{ text: '« В меню', callback_data: 'menu' }];

export const menuKb = () => inline([
  [{ text: '📅 Записаться онлайн', web_app: { url: MINI_APP_URL } }],
  [{ text: '💬 Записаться в чате', callback_data: 'book' }],
  [{ text: '📋 Мои записи', callback_data: 'my' }],
  [{ text: '💈 Цены', callback_data: 'prices' }, { text: '📍 Контакты', callback_data: 'contacts' }],
]);

export const backKb = () => inline([toMenu]);

export const phoneRequest = {
  keyboard: [[{ text: '📱 Отправить мой номер', request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
  input_field_placeholder: '+7 900 123-45-67',
};

export function servicesKb() {
  return inline([
    ...Object.entries(SERVICES).map(([code, s]) => [{ text: `${s.title} · ${s.price} ₽`, callback_data: `svc:${code}` }]),
    toMenu,
  ]);
}

export function daysKb() {
  const days = availableDays().map((d) => ({ text: humanDay(d), callback_data: `day:${d}` }));
  const rows = [];
  for (let i = 0; i < days.length; i += 2) rows.push(days.slice(i, i + 2));
  rows.push([{ text: '« Назад', callback_data: 'nav:services' }]);
  return inline(rows);
}

export function slotsKb(slots) {
  const btns = slots.map((s) => ({ text: s, callback_data: `slot:${s.replace(':', '-')}` }));
  const rows = [];
  for (let i = 0; i < btns.length; i += 4) rows.push(btns.slice(i, i + 4));
  rows.push([{ text: '« Назад', callback_data: 'nav:days' }]);
  return inline(rows);
}

export const confirmKb = () => inline([[{ text: '✅ Подтвердить', callback_data: 'ok' }, { text: 'Отмена', callback_data: 'nav:abort' }]]);

export function myBookingsKb(rows) {
  return inline([
    ...rows.map((b) => [{ text: `Отменить ${humanDay(b.day)}, ${b.slot}`, callback_data: `cx:${b.id}` }]),
    toMenu,
  ]);
}

export function bookingText({ service, day, slot, name, phone }) {
  const s = SERVICES[service];
  const lines = [`<b>${s.title}</b> · ${s.price} ₽ · ${s.min} мин`];
  if (day) lines.push(`${humanDay(day)}${slot ? ` в ${slot}` : ''}`);
  if (name) lines.push(esc(name));
  if (phone) lines.push(esc(phone));
  return lines.join('\n');
}

export const welcomeText = (firstName) =>
  `<b>${BUSINESS.name}</b> — барбершоп на ${BUSINESS.address.replace('ул. ', 'улице ')}\n\n` +
  `${firstName ? esc(firstName) + ', з' : 'З'}аписывайтесь онлайн: свободное время видно сразу, ` +
  'подтверждение придёт сюда. Отменить можно в «Мои записи».';

export const pricesText = () =>
  '<b>Услуги и цены</b>\n\n' +
  Object.values(SERVICES).map((s) => `${s.title} — <b>${s.price} ₽</b> · ${s.min} мин`).join('\n') +
  '\n\nМытьё головы и укладка входят в стоимость.';

export const contactsText = () =>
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
