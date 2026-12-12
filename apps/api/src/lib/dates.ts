// The Mensa's day is a Berlin day. Deriving it from UTC would show tomorrow's
// menu after 23:00 in summer, and the wrong day either side of a clock change.
const BERLIN = 'Europe/Berlin';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Today's date in Berlin, as `YYYY-MM-DD`. */
export function berlinToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: BERLIN }).format(now);
}

/** Adds whole days to an ISO date. Anchored at noon so a clock change cannot shift the result. */
export function addDays(isoDate: string, days: number): string {
  const anchored = new Date(`${isoDate}T12:00:00Z`);
  anchored.setUTCDate(anchored.getUTCDate() + days);
  return anchored.toISOString().slice(0, 10);
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

/** Whole days between two ISO dates, `to` minus `from`. */
export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T12:00:00Z`);
  const end = Date.parse(`${to}T12:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}
