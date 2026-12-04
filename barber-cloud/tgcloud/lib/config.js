// Настройки барбершопа. Секретов здесь нет: токены живут в BotFather и .tgcloud-token.

export const BUSINESS = {
  name: 'Barber Lab',
  address: 'ул. Примерная, 10',
  phone: '+7 900 000-00-00',
  hours: 'Пн–Сб 10:00–20:00',
};

// Telegram ID администратора: ему приходят уведомления, ему доступны /admin и /broadcast.
// Хранится в private.js (не в git) — см. barber-cloud/private.example.js
export { ADMIN_ID } from './private.js';

// Адрес мини-приложения на хостинге Telegram Serverless
export const MINI_APP_URL = 'https://app9041311250.tgcloud.ai/';

// Часовой пояс барбершопа (Москва, UTC+3) — сервер работает в UTC
export const TZ_OFFSET_MIN = 180;

// Услуги: код → название, цена в ₽, длительность в минутах. Совпадает с сайтом и Python-версией.
export const SERVICES = {
  haircut: { title: 'Мужская стрижка', price: 1500, min: 60, desc: 'Любая сложность, мытьё, укладка' },
  beard:   { title: 'Стрижка бороды',  price: 900,  min: 30, desc: 'Форма, контур, уход маслом' },
  combo:   { title: 'Стрижка + борода', price: 2200, min: 60, desc: 'Комплекс дешевле на 200 ₽' },
  kids:    { title: 'Детская стрижка', price: 1000, min: 60, desc: 'Для мальчиков до 12 лет' },
};

export const SLOTS = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00'];
export const DAYS_AHEAD = 7;        // сколько рабочих дней показывать
export const DAY_OFF_WEEKDAYS = [0]; // 0 = воскресенье
