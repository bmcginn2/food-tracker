// Which day something belongs to. Days are 'YYYY-MM-DD' text, which sorts by date.

/** A new day starts at 4am, so a 1am snack counts toward the day before. */
export const DAY_STARTS_AT_HOUR = 4;

const pad = (n: number) => String(n).padStart(2, '0');
const format = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Noon, so a clock change can never push the date over a boundary. */
function toDate(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12);
}

export function dayOf(time: Date): string {
  const date = new Date(time.getFullYear(), time.getMonth(), time.getDate(), 12);
  if (time.getHours() < DAY_STARTS_AT_HOUR) date.setDate(date.getDate() - 1);
  return format(date);
}

export const today = () => dayOf(new Date());

export function addDays(day: string, count: number): string {
  const date = toDate(day);
  date.setDate(date.getDate() + count);
  return format(date);
}

export function dayTitle(day: string): string {
  if (day === today()) return 'Today';
  if (day === addDays(today(), -1)) return 'Yesterday';
  return formatDay(day, { weekday: 'long', month: 'short', day: 'numeric' });
}

export function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  return toDate(day).toLocaleDateString(undefined, options);
}
