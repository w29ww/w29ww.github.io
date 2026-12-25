// Все входящие сообщения. Клиент → сообщение копируется владельцу. Владелец → реплай уходит клиенту.
import { api, BotApiError } from 'sdk';
import { OWNER_ID, HEADER_GAP_SEC, ACK_GAP_SEC } from '../lib/config.js';
import {
  now, getClient, saveClient, link, clientByOwnerMsg, topicsKb, welcomeText, ackText, headerText,
  ownerHelpText, setupProfile, getFlag, setFlag, isRussian, languageRow,
} from '../lib/inbox.js';

const send = (chat_id, text, extra = {}) => api.sendMessage({ chat_id, text, parse_mode: 'HTML', ...extra });

export default async function (message) {
  if (message.chat.type !== 'private' || !message.from) return;
  const from = message.from;
  const text = (message.text ?? '').trim();
  const isOwner = from.id === OWNER_ID;
  const testMode = isOwner && (await getFlag('test')) === 1;

  const ru = await isRussian(from.id);
  if (text === '/language' || text === '/lang') {
    await send(from.id, 'English / Русский', { reply_markup: { inline_keyboard: [languageRow(ru)] } });
    return;
  }
  if (isOwner && text === '/test') {
    await setFlag('test', testMode ? 0 : 1);
    await send(from.id, !ru ? (testMode ? 'Test mode off.' : 'Test mode on. Messages now act as client requests. Use /test to exit.') : testMode
      ? 'Режим проверки выключен. Вы снова владелец.'
      : '<b>Режим проверки включён.</b> Пишите как клиент: обычные сообщения придут вам как заявки. ' +
        'Реплай на заявку — это ответ «клиенту». Выключить: /test');
    return;
  }

  // ----- Владелец (в режиме проверки — только реплаи на заявки) -----
  const replyTarget = isOwner && message.reply_to_message ? await clientByOwnerMsg(message.reply_to_message.message_id) : null;
  if (isOwner && (!testMode || replyTarget)) {
    if (text.startsWith('/start')) { await send(from.id, ownerHelpText(ru), { reply_markup: { inline_keyboard: [languageRow(ru)] } }); return; }
    if (text === '/setup') { await setupProfile(); await send(from.id, ru ? 'Описание и меню бота обновлены ✓' : 'Profile and menu updated ✓'); return; }

    const target = replyTarget;
    if (!target) {
      await send(from.id, ru ? 'Чтобы ответить клиенту, сделайте <b>реплай</b> на его сообщение (свайп влево или «Ответить»).' : 'Reply to a client message to send an answer.');
      return;
    }
    try {
      const sent = await api.copyMessage({ chat_id: target, from_chat_id: from.id, message_id: message.message_id });
      // ответ клиента на это сообщение тоже должен прийти владельцу — связь хранится по id у владельца
      void sent;
      await api.setMessageReaction({ chat_id: from.id, message_id: message.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] })
        .catch(() => send(from.id, ru ? 'Отправлено ✓' : 'Sent ✓'));
    } catch (e) {
      if (!(e instanceof BotApiError)) throw e;
      await send(from.id, ru ? 'Не удалось доставить: возможно, клиент остановил бота.' : 'Delivery failed. The client may have blocked the bot.');
    }
    return;
  }

  // ----- Клиент -----
  if (text.startsWith('/start')) {
    const source = text.split(' ')[1] || null;
    await saveClient(from, { source, topic: null, lastIn: 0, lastAck: 0 });
    await send(from.id, welcomeText(from.first_name, ru), { reply_markup: topicsKb(ru) });
    return;
  }

  const before = await getClient(from.id);
  const t = now();
  const client = await saveClient(from);

  // Шапка с данными клиента — в начале разговора, дальше сообщения идут подряд без лишнего шума
  if (!before || t - (before.lastIn ?? 0) > HEADER_GAP_SEC) {
    const header = await send(OWNER_ID, headerText(from, client, await isRussian(OWNER_ID)));
    await link(header.message_id, from.id);
  }
  const copy = await api.copyMessage({ chat_id: OWNER_ID, from_chat_id: from.id, message_id: message.message_id });
  await link(copy.message_id, from.id);
  await saveClient(from, { lastIn: t });

  if (t - (before?.lastAck ?? 0) > ACK_GAP_SEC) {
    await send(from.id, ackText(ru));
    await saveClient(from, { lastAck: t });
  }
}
