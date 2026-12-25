// «Экраны» бота: баннер сверху, текст и кнопки под ним.
// Переходы редактируют то же сообщение (editMessageMedia) — бот ощущается как приложение.
import { api, BotApiError } from 'sdk';
import { MINI_APP_URL } from './config.js';

const VERSION = 4; // поднимать при перерисовке баннеров, чтобы Telegram не брал старую копию из кэша

export function bannerMedia(key, caption, ru) {
  const version = ['confirm', 'my', 'cancelled', 'done'].includes(key) ? 5 : VERSION;
  const animated = key === 'welcome';
  return {
    type: animated ? 'animation' : 'photo',
    media: `${MINI_APP_URL}banners/${ru ? '' : 'en/'}${key}.${animated ? 'gif' : 'jpg'}?v=${version}`,
    caption,
    parse_mode: 'HTML',
  };
}

// Новый экран отдельным сообщением
export async function show(chatId, key, caption, reply_markup, ru) {
  const m = bannerMedia(key, caption, ru);
  const params = { chat_id: chatId, caption, parse_mode: 'HTML', reply_markup };
  try {
    return m.type === 'animation'
      ? await api.sendAnimation({ ...params, animation: m.media })
      : await api.sendPhoto({ ...params, photo: m.media });
  } catch (error) {
    if (!(error instanceof BotApiError)) throw error;
    return api.sendMessage({ chat_id: chatId, text: caption, parse_mode: 'HTML', reply_markup });
  }
}

// Сменить экран в существующем сообщении. Старые текстовые сообщения редактировать в фото нельзя —
// тогда показываем новый экран.
export async function swap(msg, key, caption, reply_markup, ru) {
  if (!msg.photo && !msg.animation) {
    await api.editMessageReplyMarkup({ chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
    return show(msg.chat.id, key, caption, reply_markup, ru);
  }
  try {
    return await api.editMessageMedia({
      chat_id: msg.chat.id, message_id: msg.message_id, media: bannerMedia(key, caption, ru), reply_markup,
    });
  } catch (e) {
    if (e instanceof BotApiError && /not modified/i.test(e.description ?? '')) return null;
    if (e instanceof BotApiError) return show(msg.chat.id, key, caption, reply_markup, ru);
    throw e;
  }
}
