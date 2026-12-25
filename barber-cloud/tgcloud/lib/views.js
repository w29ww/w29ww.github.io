// Экраны бота: какой баннер, какой текст, какие кнопки. Используются и командами, и кнопками.
import { humanDay, todayIso } from './time.js';
import { bookingsForDay, userBookings } from './store.js';
import {
  title, backKb, bookingText, contactsText, esc, menuKb, myBookingsKb, pricesText, servicesKb, welcomeText,
} from './ui.js';

export const welcomeView = (from, ru) => ({ key: 'welcome', caption: welcomeText(from?.first_name, ru), kb: menuKb(ru) });
export const pricesView = (ru) => ({ key: 'prices', caption: pricesText(ru), kb: backKb(ru) });
export const contactsView = (ru) => ({ key: 'contacts', caption: contactsText(ru), kb: backKb(ru) });
export const servicesView = (ru) => ({ key: 'services', caption: !ru ? '<b>Step 1 of 4.</b> Choose a service' : '<b>Шаг 1 из 4.</b> Выберите услугу', kb: servicesKb(ru) });

export async function myView(tgId, ru) {
  const rows = await userBookings(tgId);
  if (!rows.length) {
    return { key: 'my', caption: !ru ? '<b>My bookings</b>\n\nNo upcoming bookings.' : '<b>Ваши записи</b>\n\nПредстоящих записей нет.', kb: menuKb(ru) };
  }
  return {
    key: 'my',
    caption: (ru ? '<b>Ваши записи</b>\n\n' : '<b>My bookings</b>\n\n') + rows.map(row => bookingText(row, ru)).join('\n\n'),
    kb: myBookingsKb(rows, ru),
  };
}

export async function adminView(ru) {
  const parts = [ru ? '<b>Расписание</b>' : '<b>Schedule</b>'];
  for (const [offset, label] of [[0, ru ? 'Сегодня' : 'Today'], [1, ru ? 'Завтра' : 'Tomorrow']]) {
    const d = new Date(todayIso() + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + offset);
    const day = d.toISOString().slice(0, 10);
    const rows = await bookingsForDay(day);
    const lines = rows.length
      ? rows.map((r) => `<b>${r.slot}</b> ${title(r.service, ru)} · ${esc(r.name)} · ${esc(r.phone)}`)
      : [ru ? 'записей нет' : 'no bookings'];
    parts.push(`<b>${label}, ${humanDay(day, ru)}</b>\n${lines.join('\n')}`);
  }
  parts.push(ru ? 'Рассылка клиентам: /broadcast текст' : 'Send a broadcast: /broadcast message');
  return { key: 'admin', caption: parts.join('\n\n'), kb: backKb(ru) };
}
