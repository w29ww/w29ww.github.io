// Выбор темы обращения кнопкой.
import { api } from 'sdk';
import { OWNER_ID, TOPICS } from '../lib/config.js';
import { saveClient, askDetailsText, isRussian, setFlag, getFlag, topicsKb, welcomeText, ownerHelpText, languageRow } from '../lib/inbox.js';

export default async function (query) {
  const data = query.data ?? '';
  const id = query.from.id;
  if (data === 'lang:ru' || data === 'lang:en') {
    const ru = data === 'lang:ru';
    await setFlag('lang:' + id, ru ? 1 : 0);
    const owner = id === OWNER_ID && !(await getFlag('test'));
    await api.answerCallbackQuery({ callback_query_id: query.id, text: ru ? 'Русский' : 'English' });
    await api.editMessageText({
      chat_id: id, message_id: query.message.message_id, parse_mode: 'HTML',
      text: owner ? ownerHelpText(ru) : welcomeText(query.from.first_name, ru),
      reply_markup: owner ? { inline_keyboard: [languageRow(ru)] } : topicsKb(ru),
    });
    return;
  }
  if (data.startsWith('topic:') && TOPICS[data.slice(6)]) {
    const topic = data.slice(6);
    // A selected topic starts a separate request, even inside the quiet period.
    await saveClient(query.from, { topic, lastIn: 0, lastAck: 0 });
    await api.editMessageText({
      chat_id: query.message.chat.id, message_id: query.message.message_id,
      text: askDetailsText(topic, await isRussian(id)), parse_mode: 'HTML',
    });
  }
  await api.answerCallbackQuery({ callback_query_id: query.id });
}
