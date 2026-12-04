// Входящие сообщения: команды, старые кнопки меню и шаги записи, где нужен текст (имя, телефон).
import { api, BotApiError } from 'sdk';
import { ADMIN_ID, MINI_APP_URL } from '../lib/config.js';
import { upsertUser, allUserIds, getDialog, setDialog, clearDialog } from '../lib/store.js';
import { BTN_BOOK, BTN_MY, BTN_PRICES, BTN_CONTACTS, phoneRequest, confirmKb, bookingText, send } from '../lib/ui.js';
import { welcomeView, pricesView, contactsView, servicesView, myView, adminView } from '../lib/views.js';
import { show } from '../lib/screen.js';
import { validate } from '../lib/booking.js';

const isAdmin = (id) => ADMIN_ID !== 0 && id === ADMIN_ID;
const render = (chatId, v) => show(chatId, v.key, v.caption, v.kb);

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
  const text = (message.text ?? '').trim();
  const [cmd, ...rest] = text.split(' ');
  const args = rest.join(' ').trim();

  if (cmd === '/start' || cmd === '/menu') {
    await upsertUser(from);
    await clearDialog(from.id);
    await api.setChatMenuButton({ chat_id: chatId, menu_button: { type: 'web_app', text: 'Запись', web_app: { url: MINI_APP_URL } } });
    await dropReplyKeyboard(chatId);
    await render(chatId, welcomeView(from));
    return;
  }

  if (cmd === '/cancel') {
    await clearDialog(from.id);
    await dropReplyKeyboard(chatId);
    await render(chatId, welcomeView(from));
    return;
  }

  if (cmd === '/admin' && isAdmin(from.id)) { await render(chatId, await adminView()); return; }

  if (cmd === '/broadcast' && isAdmin(from.id)) {
    if (!args) { await send(chatId, 'Использование: /broadcast текст сообщения'); return; }
    let sent = 0, failed = 0;
    for (const uid of await allUserIds()) {
      try { await api.sendMessage({ chat_id: uid, text: args }); sent++; }
      catch (e) { if (e instanceof BotApiError) failed++; else throw e; }
    }
    await send(chatId, `Рассылка завершена: доставлено ${sent}, ошибок ${failed}.`);
    return;
  }

  // Кнопки нижней клавиатуры из прошлой версии
  if (text === BTN_PRICES) { await render(chatId, pricesView()); return; }
  if (text === BTN_CONTACTS) { await render(chatId, contactsView()); return; }
  if (text === BTN_MY) { await render(chatId, await myView(from.id)); return; }
  if (text === BTN_BOOK) {
    await upsertUser(from);
    await setDialog(from.id, 'service', {});
    await render(chatId, servicesView());
    return;
  }

  // Шаги записи, где клиент пишет текст
  const dialog = await getDialog(from.id);
  if (dialog?.step === 'name' && text) {
    if (text.length < 2 || text.length > 50) { await send(chatId, 'Имя — от 2 до 50 символов. Напишите ещё раз.'); return; }
    await setDialog(from.id, 'phone', { ...dialog.data, name: text });
    await send(chatId, 'И последнее — телефон: нажмите кнопку ниже или напишите номер.', { reply_markup: phoneRequest });
    return;
  }
  if (dialog?.step === 'phone' && (message.contact || text)) {
    const phone = message.contact ? message.contact.phone_number : text;
    const data = { ...dialog.data, phone };
    const err = validate(data);
    if (err) { await send(chatId, err); return; }
    await setDialog(from.id, 'confirm', data);
    await dropReplyKeyboard(chatId);
    await show(chatId, 'confirm', `<b>Проверьте запись</b>\n\n${bookingText(data)}`, confirmKb());
    return;
  }

  await render(chatId, welcomeView(from));
}
