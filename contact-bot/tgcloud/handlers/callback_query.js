// Выбор темы обращения кнопкой.
import { api } from 'sdk';
import { TOPICS } from '../lib/config.js';
import { saveClient, askDetailsText } from '../lib/inbox.js';

export default async function (query) {
  const data = query.data ?? '';
  if (data.startsWith('topic:') && TOPICS[data.slice(6)]) {
    const topic = data.slice(6);
    await saveClient(query.from, { topic });
    await api.editMessageText({
      chat_id: query.message.chat.id, message_id: query.message.message_id,
      text: askDetailsText(topic), parse_mode: 'HTML',
    });
  }
  await api.answerCallbackQuery({ callback_query_id: query.id });
}
