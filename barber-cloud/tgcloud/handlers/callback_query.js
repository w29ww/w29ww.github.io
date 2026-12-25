// Нажатия инлайн-кнопок. Каждое меняет «экран» в том же сообщении: баннер, текст, кнопки.
import { SERVICES } from '../lib/config.js';
import { api } from 'sdk';
import { availableDays, freeSlots } from '../lib/time.js';
import { isRussian, setLanguage, updateMenu, getDialog, setDialog, clearDialog, takenSlots, upsertUser } from '../lib/store.js';
import { daysKb, slotsKb, bookingText, menuKb, send } from '../lib/ui.js';
import { welcomeView, pricesView, contactsView, servicesView, myView } from '../lib/views.js';
import { swap } from '../lib/screen.js';
import { book, cancel, doneText } from '../lib/booking.js';

export default async function (query) {
  const from = query.from;
  const msg = query.message;
  const data = query.data ?? '';
  const answer = (text, alert = false) => api.answerCallbackQuery({ callback_query_id: query.id, text, show_alert: alert });
  const switching = data === 'lang:ru' || data === 'lang:en';
  const ru = switching ? data === 'lang:ru' : await isRussian(from.id);
  const go = v => swap(msg, v.key, v.caption, v.kb, ru);
  if (switching) {
    await setLanguage(from, ru);
    await answer(ru ? 'Русский' : 'English');
    await updateMenu(from.id, ru);
    await go(welcomeView(from, ru));
    return;
  }

  // Разделы меню
  if (data === 'menu' || data === 'nav:abort') { await clearDialog(from.id); await go(welcomeView(from, ru)); return answer(); }
  if (data === 'prices') { await go(pricesView(ru)); return answer(); }
  if (data === 'contacts') { await go(contactsView(ru)); return answer(); }
  if (data === 'my') { await go(await myView(from.id, ru)); return answer(); }
  if (data === 'book' || data === 'nav:services') {
    await upsertUser(from);
    await setDialog(from.id, 'service', {});
    await go(servicesView(ru));
    return answer();
  }

  if (data.startsWith('cx:')) {
    const row = await cancel(from, Number(data.slice(3)));
    if (!row) return answer(ru ? 'Запись не найдена или уже отменена' : 'Booking not found or already cancelled', true);
    await swap(msg, 'cancelled', `<b>${ru ? 'Запись отменена' : 'Booking cancelled'}</b>\n\n${bookingText(row, ru)}\n\n${ru ? 'Слот снова свободен.' : 'The time is available again.'}`, menuKb(ru), ru);
    return answer(ru ? 'Отменено' : 'Cancelled');
  }

  // Запись в чате: услуга → день → время → (имя, телефон текстом) → подтверждение
  const dialog = (await getDialog(from.id)) ?? { step: 'service', data: {} };
  const d = dialog.data ?? {};

  if (data === 'nav:days' || (data.startsWith('svc:') && SERVICES[data.slice(4)])) {
    const service = data.startsWith('svc:') ? data.slice(4) : d.service;
    if (!service) return answer(ru ? 'Начните запись заново' : 'Please restart your booking', true);
    await setDialog(from.id, 'day', { service });
    await swap(msg, 'day', `<b>${ru ? 'Шаг 2 из 4.</b> Выберите день' : 'Step 2 of 4.</b> Choose a day'}\n\n${bookingText({ service }, ru)}`, daysKb(ru), ru);
    return answer();
  }
  if (data.startsWith('day:')) {
    const day = data.slice(4);
    if (!availableDays().includes(day) || !d.service) return answer(ru ? 'Этот день недоступен' : 'This day is unavailable', true);
    const slots = freeSlots(day, await takenSlots(day));
    if (!slots.length) return answer(ru ? 'На этот день свободного времени нет — выберите другой' : 'No times available. Choose another day.', true);
    await setDialog(from.id, 'slot', { service: d.service, day });
    await swap(msg, 'time', `<b>${ru ? 'Шаг 3 из 4.</b> Выберите время' : 'Step 3 of 4.</b> Choose a time'}\n\n${bookingText({ service: d.service, day }, ru)}`, slotsKb(slots, ru), ru);
    return answer();
  }
  if (data.startsWith('slot:')) {
    const slot = data.slice(5).replace('-', ':');
    if (!d.day || !freeSlots(d.day, await takenSlots(d.day)).includes(slot)) {
      return answer(ru ? 'Это время только что заняли — выберите другое' : 'This time is taken. Choose another.', true);
    }
    await setDialog(from.id, 'name', { ...d, slot });
    await swap(msg, 'confirm', `${bookingText({ service: d.service, day: d.day, slot }, ru)}\n\n<b>${ru ? 'Шаг 4 из 4.</b> Как вас зовут? Напишите имя в ответ.' : 'Step 4 of 4.</b> Please send your name.'}`, { inline_keyboard: [[{ text: ru ? 'Отмена' : 'Cancel', callback_data: 'nav:abort' }]] }, ru);
    return answer();
  }
  if (data === 'ok' && dialog.step === 'confirm') {
    const res = await book(from, d, 'chat', ru);
    if (res.error) {
      await setDialog(from.id, 'day', { service: d.service });
      await swap(msg, 'day', `${res.error}. ${ru ? 'Выберите другой день или время.' : 'Choose another day or time.'}\n\n${bookingText({ service: d.service }, ru)}`, daysKb(ru), ru);
      return answer();
    }
    await clearDialog(from.id);
    await swap(msg, 'done', doneText(res.text, ru), menuKb(ru), ru);
    return answer(ru ? 'Готово' : 'Done');
  }
  if (data === 'ok') {
    await send(msg.chat.id, ru ? 'Эта запись уже оформлена или устарела. Откройте меню: /start' : 'Booking completed or expired. Open the menu with /start');
  }
  return answer();
}
