// Экраны бота: какой баннер, какой текст, какие кнопки. Используются и командами, и кнопками.
import { SERVICES } from './config.js';
import { humanDay, todayIso } from './time.js';
import { bookingsForDay, userBookings } from './store.js';
import {
  backKb, bookingText, contactsText, esc, menuKb, myBookingsKb, pricesText, servicesKb, welcomeText,
} from './ui.js';

export const welcomeView = (from) => ({ key: 'welcome', caption: welcomeText(from?.first_name), kb: menuKb() });
export const pricesView = () => ({ key: 'prices', caption: pricesText(), kb: backKb() });
export const contactsView = () => ({ key: 'contacts', caption: contactsText(), kb: backKb() });
export const servicesView = () => ({ key: 'services', caption: '<b>Шаг 1 из 4.</b> Выберите услугу', kb: servicesKb() });

export async function myView(tgId) {
  const rows = await userBookings(tgId);
  if (!rows.length) {
    return { key: 'my', caption: '<b>Ваши записи</b>\n\nПредстоящих записей нет.', kb: menuKb() };
  }
  return {
    key: 'my',
    caption: '<b>Ваши записи</b>\n\n' + rows.map(bookingText).join('\n\n'),
    kb: myBookingsKb(rows),
  };
}

export async function adminView() {
  const parts = ['<b>Расписание</b>'];
  for (const [offset, label] of [[0, 'Сегодня'], [1, 'Завтра']]) {
    const d = new Date(todayIso() + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + offset);
    const day = d.toISOString().slice(0, 10);
    const rows = await bookingsForDay(day);
    const lines = rows.length
      ? rows.map((r) => `<b>${r.slot}</b> ${SERVICES[r.service].title} · ${esc(r.name)} · ${esc(r.phone)}`)
      : ['записей нет'];
    parts.push(`<b>${label}, ${humanDay(day)}</b>\n${lines.join('\n')}`);
  }
  parts.push('Рассылка клиентам: /broadcast текст');
  return { key: 'admin', caption: parts.join('\n\n'), kb: backKb() };
}
