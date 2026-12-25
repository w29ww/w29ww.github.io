// Таблицы базы. Внешних ключей на платформе нет — связи держим в коде.
import { table, integer, text, json, index, uniqueIndex, sql } from 'sdk/db';

export const users = table('users', {
  tgId:     integer('tg_id').primaryKey(),
  username: text('username'),
  language: text('language').default('en'),
  fullName: text('full_name'),
  created:  integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
});

export const bookings = table('bookings', {
  id:      integer('id').primaryKey({ autoIncrement: true }),
  tgId:    integer('tg_id').notNull(),
  service: text('service').notNull(),
  day:     text('day').notNull(),   // YYYY-MM-DD
  slot:    text('slot').notNull(),  // HH:MM
  name:    text('name').notNull(),
  phone:   text('phone').notNull(),
  source:  text('source').notNull().default('chat'), // chat | app
  status:  text('status').notNull().default('active'), // active | cancelled
  created: integer('created_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
}, (t) => ({
  // один активный клиент на слот — защита от двойной записи на уровне базы
  activeSlot: uniqueIndex('uq_active_slot').on(t.day, t.slot).where(sql`status = 'active'`),
  byUser:     index('idx_bookings_user').on(t.tgId),
}));

// Состояние диалога записи в чате (замена FSM из Python-версии)
export const dialogs = table('dialogs', {
  tgId:    integer('tg_id').primaryKey(),
  step:    text('step').notNull(),
  data:    json('data'),
  updated: integer('updated_at', { mode: 'timestamp' }).default(sql`(unixepoch())`),
});
