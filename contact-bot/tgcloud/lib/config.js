// Настройки бота заявок. Личный Telegram ID владельца — в private.js (не в git).
export { OWNER_ID } from './private.js';

export const OWNER_NAME = 'Армен';
export const SITE_URL = 'https://w29ww.github.io/';

// Темы обращения: код → подпись на кнопке
export const TOPICS = {
  bot: 'Telegram-бот',
  app: 'Мини-приложение',
  site: 'Сайт или лендинг',
  parser: 'Парсер или интеграция',
  other: 'Другое',
};

// Новую «шапку» с данными клиента шлём владельцу, если клиент молчал дольше этого времени
export const HEADER_GAP_SEC = 10 * 60;
// Подтверждение «передал» клиенту — не чаще, чем раз в это время
export const ACK_GAP_SEC = 30 * 60;
