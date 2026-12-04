// Все входящие сообщения. Клиент → сообщение копируется владельцу. Владелец → реплай уходит клиенту.
import { api, BotApiError } from 'sdk';
import { OWNER_ID, HEADER_GAP_SEC, ACK_GAP_SEC } from '../lib/config.js';
import {
  now, getClient, saveClient, link, clientByOwnerMsg, topicsKb, welcomeText, ackText, headerText,
  ownerHelpText, setupProfile, getFlag, setFlag,
} from '../lib/inbox.js';

const send = (chat_id, text, extra = {}) => api.sendMessage({ chat_id, text, parse_mode: 'HTML', ...extra });

export default async function (message) {
  if (message.chat.type !== 'private' || !message.from) return;
  const from = message.from;
  const text = (message.text ?? '').trim();
  const isOwner = from.id === OWNER_ID;
  const testMode = isOwner && (await getFlag('test')) === 1;

  if (isOwner && text === '/test') {
    await setFlag('test', testMode ? 0 : 1);
    await send(from.id, testMode
      ? 'Режим проверки выключен. Вы снова владелец.'
      : '<b>Режим проверки включён.</b> Пишите как клиент: обычные сообщения придут вам как заявки. ' +
        'Реплай на заявку — это ответ «клиенту». Выключить: /test');
    return;
  }

  // ----- Владелец (в режиме проверки — только реплаи на заявки) -----
  const replyTarget = isOwner && message.reply_to_message ? await clientByOwnerMsg(message.reply_to_message.message_id) : null;
  if (isOwner && (!testMode || replyTarget)) {
    if (text.startsWith('/start')) { await send(from.id, ownerHelpText()); return; }
    if (text === '/setup') { await setupProfile(); await send(from.id, 'Описание и меню бота обновлены ✓'); return; }

    const target = replyTarget;
    if (!target) {
      await send(from.id, 'Чтобы ответить клиенту, сделайте <b>реплай</b> на его сообщение (свайп влево или «Ответить»).');
      return;
    }
    try {
      const sent = await api.copyMessage({ chat_id: target, from_chat_id: from.id, message_id: message.message_id });
      // ответ клиента на это сообщение тоже должен прийти владельцу — связь хранится по id у владельца
      void sent;
      await api.setMessageReaction({ chat_id: from.id, message_id: message.message_id, reaction: [{ type: 'emoji', emoji: '👍' }] })
        .catch(() => send(from.id, 'Отправлено ✓'));
    } catch (e) {
      if (!(e instanceof BotApiError)) throw e;
      await send(from.id, 'Не удалось доставить: возможно, клиент остановил бота.');
    }
    return;
  }

  // ----- Клиент -----
  if (text.startsWith('/start')) {
    const source = text.split(' ')[1] || null;
    await saveClient(from, source ? { source } : {});
    await send(from.id, welcomeText(from.first_name), { reply_markup: topicsKb() });
    return;
  }

  const before = await getClient(from.id);
  const t = now();
  const client = await saveClient(from, { lastIn: t });

  // Шапка с данными клиента — в начале разговора, дальше сообщения идут подряд без лишнего шума
  if (!before || t - (before.lastIn ?? 0) > HEADER_GAP_SEC) {
    const header = await send(OWNER_ID, headerText(from, client));
    await link(header.message_id, from.id);
  }
  const copy = await api.copyMessage({ chat_id: OWNER_ID, from_chat_id: from.id, message_id: message.message_id });
  await link(copy.message_id, from.id);

  if (t - (before?.lastAck ?? 0) > ACK_GAP_SEC) {
    await send(from.id, ackText());
    await saveClient(from, { lastAck: t });
  }
}
