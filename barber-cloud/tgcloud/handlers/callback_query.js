// Нажатия инлайн-кнопок. Каждое меняет «экран» в том же сообщении: баннер, текст, кнопки.
import { SERVICES } from '../lib/config.js';
import { api } from 'sdk';
import { availableDays, freeSlots } from '../lib/time.js';
import { getDialog, setDialog, clearDialog, takenSlots, upsertUser } from '../lib/store.js';
import { daysKb, slotsKb, bookingText, menuKb, send } from '../lib/ui.js';
import { welcomeView, pricesView, contactsView, servicesView, myView } from '../lib/views.js';
import { swap } from '../lib/screen.js';
import { book, cancel, doneText } from '../lib/booking.js';

export default async function (query) {
  const from = query.from;
  const msg = query.message;
  const data = query.data ?? '';
  const answer = (text, alert = false) => api.answerCallbackQuery({ callback_query_id: query.id, text, show_alert: alert });
  const go = (v) => swap(msg, v.key, v.caption, v.kb);

  // Разделы меню
  if (data === 'menu' || data === 'nav:abort') { await clearDialog(from.id); await go(welcomeView(from)); return answer(); }
  if (data === 'prices') { await go(pricesView()); return answer(); }
  if (data === 'contacts') { await go(contactsView()); return answer(); }
  if (data === 'my') { await go(await myView(from.id)); return answer(); }
  if (data === 'book' || data === 'nav:services') {
    await upsertUser(from);
    await setDialog(from.id, 'service', {});
    await go(servicesView());
    return answer();
  }

  if (data.startsWith('cx:')) {
    const row = await cancel(from, Number(data.slice(3)));
    if (!row) return answer('Запись не найдена или уже отменена', true);
    await swap(msg, 'cancelled', `<b>Запись отменена</b>\n\n${bookingText(row)}\n\nСлот снова свободен.`, menuKb());
    return answer('Отменено');
  }

  // Запись в чате: услуга → день → время → (имя, телефон текстом) → подтверждение
  const dialog = (await getDialog(from.id)) ?? { step: 'service', data: {} };
  const d = dialog.data ?? {};

  if (data === 'nav:days' || (data.startsWith('svc:') && SERVICES[data.slice(4)])) {
    const service = data.startsWith('svc:') ? data.slice(4) : d.service;
    if (!service) return answer('Начните запись заново', true);
    await setDialog(from.id, 'day', { service });
    await swap(msg, 'day', `<b>Шаг 2 из 4.</b> Выберите день\n\n${bookingText({ service })}`, daysKb());
    return answer();
  }
  if (data.startsWith('day:')) {
    const day = data.slice(4);
    if (!availableDays().includes(day) || !d.service) return answer('Этот день недоступен', true);
    const slots = freeSlots(day, await takenSlots(day));
    if (!slots.length) return answer('На этот день свободного времени нет — выберите другой', true);
    await setDialog(from.id, 'slot', { service: d.service, day });
    await swap(msg, 'time', `<b>Шаг 3 из 4.</b> Выберите время\n\n${bookingText({ service: d.service, day })}`, slotsKb(slots));
    return answer();
  }
  if (data.startsWith('slot:')) {
    const slot = data.slice(5).replace('-', ':');
    if (!d.day || !freeSlots(d.day, await takenSlots(d.day)).includes(slot)) {
      return answer('Это время только что заняли — выберите другое', true);
    }
    await setDialog(from.id, 'name', { ...d, slot });
    await swap(msg, 'confirm', `${bookingText({ service: d.service, day: d.day, slot })}\n\n<b>Шаг 4 из 4.</b> Как вас зовут? Напишите имя в ответ.`, { inline_keyboard: [[{ text: 'Отмена', callback_data: 'nav:abort' }]] });
    return answer();
  }
  if (data === 'ok' && dialog.step === 'confirm') {
    const res = await book(from, d, 'chat');
    if (res.error) {
      await setDialog(from.id, 'day', { service: d.service });
      await swap(msg, 'day', `${res.error}. Выберите другой день или время.\n\n${bookingText({ service: d.service })}`, daysKb());
      return answer();
    }
    await clearDialog(from.id);
    await swap(msg, 'done', doneText(res.text), menuKb());
    return answer('Готово');
  }
  if (data === 'ok') {
    await send(msg.chat.id, 'Эта запись уже оформлена или устарела. Откройте меню: /start');
  }
  return answer();
}
