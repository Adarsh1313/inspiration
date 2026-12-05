// Pure: business days (Mon–Fri) on the IST calendar. No holiday calendar. All nudge and gone-quiet rules use this.

const IST_MS = 330 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

/** Days since epoch of the IST calendar date of `d`. */
const istDay = (d: Date) => Math.floor((d.getTime() + IST_MS) / DAY);
/** 0 = Sunday … 6 = Saturday, for an IST day number (epoch day 0 was a Thursday). */
const weekday = (day: number) => (day + 4) % 7;
const isWorkday = (day: number) => weekday(day) !== 0 && weekday(day) !== 6;

/** Business days after `from`'s IST date up to and including `to`'s. Same day → 0; Fri → Mon → 1. Negative spans → 0. */
export function businessDaysBetween(from: Date | string, to: Date | string): number {
  const a = istDay(new Date(from));
  const b = istDay(new Date(to));
  if (b <= a) return 0;
  const span = b - a;
  let n = Math.floor(span / 7) * 5;
  for (let d = a + Math.floor(span / 7) * 7 + 1; d <= b; d++) if (isWorkday(d)) n++;
  return n;
}

/** The moment `n` business days after `from`: same IST time of day, landing on the n-th workday after it. */
export function addBusinessDays(from: Date | string, n: number): Date {
  const start = new Date(from);
  let day = istDay(start);
  let left = n;
  while (left > 0) {
    day++;
    if (isWorkday(day)) left--;
  }
  return new Date(start.getTime() + (day - istDay(start)) * DAY);
}
