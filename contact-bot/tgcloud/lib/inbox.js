// Общая логика: клиенты, тексты, клавиатуры, профиль бота.
import { api, db } from 'sdk';
import { eq } from 'sdk/db';
import { clients, links, flags } from '../schema.js';
import { OWNER_NAME, SITE_URL, TOPICS } from './config.js';

export const now = () => Math.floor(Date.now() / 1000);
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const fullName = (u) => [u.first_name, u.last_name].filter(Boolean).join(' ') || 'Без имени';

export async function getClient(id) {
  return db.select().from(clients).where(eq(clients.tgId, id)).get();
}

export async function saveClient(from, patch = {}) {
  const base = { name: fullName(from), username: from.username ?? null };
  await db.insert(clients)
    .values({ tgId: from.id, ...base, created: now(), ...patch })
    .onConflictDoUpdate({ target: clients.tgId, set: { ...base, ...patch } })
    .run();
  return getClient(from.id);
}

export async function link(ownerMsgId, clientId) {
  await db.insert(links).values({ ownerMsgId, clientId, created: now() })
    .onConflictDoUpdate({ target: links.ownerMsgId, set: { clientId } }).run();
}

export async function clientByOwnerMsg(ownerMsgId) {
  const row = await db.select().from(links).where(eq(links.ownerMsgId, ownerMsgId)).get();
  return row?.clientId ?? null;
}

export async function getFlag(key) {
  return (await db.select().from(flags).where(eq(flags.key, key)).get())?.value ?? 0;
}
export async function setFlag(key, value) {
  await db.insert(flags).values({ key, value }).onConflictDoUpdate({ target: flags.key, set: { value } }).run();
}

const englishTopics = { bot: 'Telegram bot', app: 'Mini App', site: 'Website or landing page', parser: 'Scraper or integration', other: 'Other' };
export const isRussian = async id => (await getFlag('lang:' + id)) === 1;
export const languageRow = ru => [{ text: ru ? '🌐 English' : '🌐 Русский', callback_data: ru ? 'lang:en' : 'lang:ru' }];
export const topicsKb = ru => {
  const labels = ru ? TOPICS : englishTopics;
  return ({
  inline_keyboard: [
    [{ text: labels.bot, callback_data: 'topic:bot' }, { text: labels.app, callback_data: 'topic:app' }],
    [{ text: labels.site, callback_data: 'topic:site' }, { text: labels.parser, callback_data: 'topic:parser' }],
    [{ text: labels.other, callback_data: 'topic:other' }],
    languageRow(ru),
  ],
  });
};

export const welcomeText = (firstName, ru) => !ru ?
  `Hello${firstName ? ', ' + esc(firstName) : ''}! I’m Armen Grigoryan’s project assistant. Choose a topic or send your project details here.` :
  `Здравствуйте${firstName ? ', ' + esc(firstName) : ''}! Это бот ${OWNER_NAME}а Григоряна для заявок на разработку: ` +
  'Telegram-боты, мини-приложения, сайты, парсеры.\n\n' +
  'Что хотите сделать? Выберите тему — или просто напишите сообщение.';

export const askDetailsText = (topic, ru) => !ru ?
  `<b>${englishTopics[topic]}</b>\n\nWhat would you like to build? Share your timeline, budget and any examples. Armen will reply in this chat.` :
  `<b>${esc(TOPICS[topic] ?? 'Тема выбрана')}</b>\n\n` +
  'Опишите задачу своими словами: что должно получиться, примерные сроки и бюджет, если он есть. ' +
  `Можно прислать файлы, скриншоты, голосовое или ссылку на пример. ${OWNER_NAME} ответит здесь же, в этом чате.`;

export const ackText = ru => !ru ? 'Delivered to Armen ✓ He’ll reply here. You can send more details anytime.' : `Передал ${OWNER_NAME}у ✓ Он ответит здесь же, в этом чате. Можно дописывать — всё дойдёт.`;

export function headerText(from, client, ru) {
  const who = `<b>${esc(fullName(from))}</b>${from.username ? ' · @' + esc(from.username) : ''} · id ${from.id}`;
  if (!ru) {
    const topic = englishTopics[client?.topic] || 'No topic selected';
    const source = client?.source ? ' · Source: ' + esc(client.source) : '';
    return `📩 ${who}\n${topic}${source}\n\n<i>Reply to this message to contact the client.</i>`;
  }
  const meta = [client?.topic ? `Тема: ${esc(TOPICS[client.topic] ?? client.topic)}` : 'Тема не выбрана'];
  if (client?.source) meta.push(client.source === 'site' ? 'пришёл с сайта' : `источник: ${esc(client.source)}`);
  return `📩 ${who}\n${meta.join(' · ')}\n\n<i>Ответьте реплаем — ответ уйдёт клиенту от имени бота.</i>`;
}

export const ownerHelpText = ru => !ru ?
  'Your project inbox. Reply to a client message to send your answer.\n/test — toggle test mode\n/setup — refresh profile\n/language — change language' :
  '<b>Это ваш бот заявок.</b>\n\n' +
  'Сообщения клиентов приходят сюда с подписью, кто написал и по какой теме. ' +
  'Чтобы ответить, сделайте реплай на сообщение клиента — бот перешлёт ответ от своего имени. ' +
  'Можно отвечать текстом, фото, файлом или голосовым.\n\n' +
  '/test — режим проверки: ваши обычные сообщения идут как от клиента, реплаи — как ответы\n' +
  `/setup — обновить описание и меню бота\nСайт: ${SITE_URL}`;

// Описание, короткое описание и меню команд — запускается владельцем командой /setup
export async function setupProfile() {
  await api.setMyDescription({ description: 'Contact Armen Grigoryan about Telegram bots, Mini Apps, websites and automation. Send your project details here. Русский язык — /language.' });
  await api.setMyShortDescription({ short_description: 'Send Armen a project request · Заявки на разработку' });
  await api.setMyCommands({ commands: [
    { command: 'start', description: 'Start a project request' },
    { command: 'language', description: 'English / Русский' },
  ] });
}
