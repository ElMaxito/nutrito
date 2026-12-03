/**
 * Day handling. A "day key" is a local calendar date formatted as YYYY-MM-DD.
 *
 * All diary state is keyed by local day keys. Never derive a day from
 * `toISOString()` – that is UTC and shifts the day around midnight for
 * anyone not living in UTC.
 */

export type DayKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function toDayKey(date: Date): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayKey(): DayKey {
  return toDayKey(new Date());
}

/** Local midnight of the given day. */
export function dayStart(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Local noon of the given day – a DST-safe timestamp to store for a day. */
export function dayNoon(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

/** [start, end) of the given day in local time. */
export function dayRange(key: DayKey): [Date, Date] {
  return [dayStart(key), dayStart(addDays(key, 1))];
}

export function addDays(key: DayKey, amount: number): DayKey {
  const [y, m, d] = key.split('-').map(Number);
  return toDayKey(new Date(y, m - 1, d + amount));
}

export function isValidDayKey(key: string): key is DayKey {
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && toDayKey(dayStart(key)) === key;
}

/** Days between two keys (b - a). */
export function daysBetween(a: DayKey, b: DayKey): number {
  return Math.round((dayNoon(b).getTime() - dayNoon(a).getTime()) / 86_400_000);
}

/** DD.MM.YY */
export function formatDayShort(key: DayKey): string {
  const [y, m, d] = key.split('-');
  return `${d}.${m}.${y.slice(2)}`;
}

/** "Today", "Yesterday", "Tomorrow" or a weekday name. */
export function relativeDayLabel(key: DayKey, today: DayKey = todayKey()): string | null {
  const diff = daysBetween(today, key);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  return null;
}

export function weekdayShort(key: DayKey): string {
  return dayStart(key).toLocaleDateString(undefined, { weekday: 'short' });
}
