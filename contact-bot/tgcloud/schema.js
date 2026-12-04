// Клиенты и связи «сообщение у владельца → чей это клиент», чтобы ответы реплаем уходили нужному человеку.
import { table, integer, text } from 'sdk/db';

export const clients = table('clients', {
  tgId:     integer('tg_id').primaryKey(),
  name:     text('name'),
  username: text('username'),
  topic:    text('topic'),
  source:   text('source'),
  lastIn:   integer('last_in').default(0),   // когда клиент писал последний раз (unix, сек)
  lastAck:  integer('last_ack').default(0),  // когда отправили ему «передал Армену»
  created:  integer('created_at').default(0),
});

// Флаги владельца, например режим проверки /test
export const flags = table('flags', {
  key:   text('key').primaryKey(),
  value: integer('value').default(0),
});

export const links = table('links', {
  ownerMsgId: integer('owner_msg_id').primaryKey(), // id сообщения в чате владельца
  clientId:   integer('client_id').notNull(),
  created:    integer('created_at').default(0),
});
