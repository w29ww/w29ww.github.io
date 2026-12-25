// Дни и слоты в часовом поясе барбершопа.
import { DAYS_AHEAD, DAY_OFF_WEEKDAYS, SLOTS, TZ_OFFSET_MIN } from './config.js';

const WEEKDAYS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

// «Сейчас» в местном времени: Date, у которого UTC-поля равны местным часам
export function localNow() {
  return new Date(Date.now() + TZ_OFFSET_MIN * 60_000);
}

const iso = (d) => d.toISOString().slice(0, 10);

export function todayIso() {
  return iso(localNow());
}

export function availableDays() {
  const days = [];
  const d = new Date(todayIso() + 'T00:00:00Z');
  while (days.length < DAYS_AHEAD) {
    if (!DAY_OFF_WEEKDAYS.includes(d.getUTCDay())) days.push(iso(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return days;
}

export function humanDay(day, ru) {
  const d = new Date(day + 'T00:00:00Z');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  if (!ru) return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getUTCDay()] + `, ${dd}.${mm}`;
  return `${WEEKDAYS[d.getUTCDay()]}, ${dd}.${mm}`;
}

// Свободные слоты дня: без занятых и без уже прошедших сегодня
export function freeSlots(day, taken) {
  const now = localNow();
  const isToday = day === iso(now);
  const hhmm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
  return SLOTS.filter((s) => !taken.has(s) && !(isToday && s <= hhmm));
}
