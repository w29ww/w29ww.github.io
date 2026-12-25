// Входящие сообщения: команды, старые кнопки меню и шаги записи, где нужен текст (имя, телефон).
import { api, BotApiError } from 'sdk';
import { ADMIN_ID } from '../lib/config.js';
import { isRussian, updateMenu, upsertUser, allUserIds, getDialog, setDialog, clearDialog } from '../lib/store.js';
import { BTN_BOOK, BTN_MY, BTN_PRICES, BTN_CONTACTS, phoneRequest, confirmKb, bookingText, send } from '../lib/ui.js';
import { welcomeView, pricesView, contactsView, servicesView, myView, adminView } from '../lib/views.js';
import { show } from '../lib/screen.js';
import { validate } from '../lib/booking.js';

const isAdmin = (id) => ADMIN_ID !== 0 && id === ADMIN_ID;


// Убирает нижнюю клавиатуру из прошлой версии бота: служебное сообщение сразу удаляется
async function dropReplyKeyboard(chatId) {
  try {
    const m = await api.sendMessage({ chat_id: chatId, text: '…', reply_markup: { remove_keyboard: true } });
    await api.deleteMessage({ chat_id: chatId, message_id: m.message_id });
  } catch (e) {
    if (!(e instanceof BotApiError)) throw e;
  }
}

export default async function (message) {
  const from = message.from;
  if (!from || message.chat.type !== 'private') return;
  const chatId = message.chat.id;
  const ru = await isRussian(from.id);
  const render = (id, v) => show(id, v.key, v.caption, v.kb, ru);
  const text = (message.text ?? '').trim();
  const [cmd, ...rest] = text.split(' ');
  const args = rest.join(' ').trim();

  if (cmd === '/language' || cmd === '/lang') {
    await send(chatId, 'English / Русский', { reply_markup: { inline_keyboard: [[
      { text: 'English', callback_data: 'lang:en' }, { text: 'Русский', callback_data: 'lang:ru' },
    ]] } });
    return;
  }
  if (cmd === '/start' || cmd === '/menu') {
    await upsertUser(from);
    await clearDialog(from.id);
    await updateMenu(chatId, ru);
    await dropReplyKeyboard(chatId);
    await render(chatId, welcomeView(from, ru));
    return;
  }

  if (cmd === '/cancel') {
    await clearDialog(from.id);
    await dropReplyKeyboard(chatId);
    await render(chatId, welcomeView(from, ru));
    return;
  }

  if (cmd === '/admin' && isAdmin(from.id)) { await render(chatId, await adminView(ru)); return; }

  if (cmd === '/broadcast' && isAdmin(from.id)) {
    if (!args) { await send(chatId, ru ? 'Использование: /broadcast текст сообщения' : 'Usage: /broadcast message'); return; }
    let sent = 0, failed = 0;
    for (const uid of await allUserIds()) {
      try { await api.sendMessage({ chat_id: uid, text: args }); sent++; }
      catch (e) { if (e instanceof BotApiError) failed++; else throw e; }
    }
    await send(chatId, !ru ? `Broadcast sent: ${sent} delivered, ${failed} failed.` : `Рассылка завершена: доставлено ${sent}, ошибок ${failed}.`);
    return;
  }

  // Кнопки нижней клавиатуры из прошлой версии
  if (text === BTN_PRICES) { await render(chatId, pricesView(ru)); return; }
  if (text === BTN_CONTACTS) { await render(chatId, contactsView(ru)); return; }
  if (text === BTN_MY) { await render(chatId, await myView(from.id, ru)); return; }
  if (text === BTN_BOOK) {
    await upsertUser(from);
    await setDialog(from.id, 'service', {});
    await render(chatId, servicesView(ru));
    return;
  }

  // Шаги записи, где клиент пишет текст
  let dialog = await getDialog(from.id);
  if (dialog?.step === 'name' && text) {
    if (text.length < 2 || text.length > 50) { await send(chatId, ru ? 'Имя — от 2 до 50 символов. Напишите ещё раз.' : 'Send a name between 2 and 50 characters.'); return; }
    await setDialog(from.id, 'phone', { ...dialog.data, name: text });
    await send(chatId, ru ? 'И последнее — телефон: нажмите кнопку ниже или напишите номер.' : 'Share your phone number below or type it here.', { reply_markup: phoneRequest(ru) });
    return;
  }
  if (dialog?.step === 'phone' && (message.contact || text)) {
    const phone = message.contact ? message.contact.phone_number : text;
    const data = { ...dialog.data, phone };
    const err = validate(data, ru);
    if (err) { await send(chatId, err); return; }
    await setDialog(from.id, 'confirm', data);
    dialog = { step: 'confirm', data };
  }
  if (dialog?.step === 'confirm') {
    const data = dialog.data;
    await send(chatId, `<b>${ru ? 'Проверьте запись' : 'Review your booking'}</b>\n\n${bookingText(data, ru)}`, { reply_markup: confirmKb(ru) });
    await dropReplyKeyboard(chatId);
    return;
  }

  await render(chatId, welcomeView(from, ru));
}
