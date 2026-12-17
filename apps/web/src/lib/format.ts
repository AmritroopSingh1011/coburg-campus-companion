import type { Language } from '../i18n/messages.ts';

const BERLIN = 'Europe/Berlin';
const LOCALES: Record<Language, string> = { de: 'de-DE', en: 'en-GB' };

const euros = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

/**
 * Numbers stay German in both languages (NFR-25): `3,50 €`. Only words change
 * with the interface language.
 */
export function formatPrice(cents: number): string {
  return euros.format(cents / 100);
}

/**
 * Dates stay German in both languages (NFR-26): `16.12.2026`. Built from the
 * ISO parts rather than a Date, so no time zone can shift the day.
 */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  if (!year || !month || !day) return isoDate;
  return `${day}.${month}.${year}`;
}

/** `16.12.` for the day strip, where the year is already obvious. */
export function formatDayAndMonth(isoDate: string): string {
  const [, month, day] = isoDate.split('-');
  if (!month || !day) return isoDate;
  return `${day}.${month}.`;
}

// Noon UTC is the same calendar day in every time zone the app runs in, so the
// weekday never slips to the day before.
function middayOf(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00Z`);
}

export function formatWeekday(
  isoDate: string,
  language: Language,
  style: 'long' | 'short' = 'long',
): string {
  return new Intl.DateTimeFormat(LOCALES[language], { weekday: style }).format(middayOf(isoDate));
}

/** `Mittwoch, 16.12.2026` — the weekday word follows the language, the date does not. */
export function formatFullDate(isoDate: string, language: Language): string {
  return `${formatWeekday(isoDate, language)}, ${formatDate(isoDate)}`;
}

/** `Montag, 21.12.` — the label inside the "next open day" button. */
export function formatWeekdayAndDate(isoDate: string, language: Language): string {
  return `${formatWeekday(isoDate, language)}, ${formatDayAndMonth(isoDate)}`;
}

/** `04:30` in Berlin time, from the timestamp the import recorded. */
export function formatTime(isoTimestamp: string): string {
  const at = new Date(isoTimestamp);
  if (Number.isNaN(at.getTime())) return '';
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: BERLIN,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(at);
}

/** Today's date in Berlin, whatever time zone the phone is set to. */
export function berlinToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BERLIN,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addDays(isoDate: string, days: number): string {
  const moved = middayOf(isoDate);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

/** The Berlin calendar day an instant falls on, for "today" versus "yesterday". */
export function berlinDayOf(isoTimestamp: string): string {
  const at = new Date(isoTimestamp);
  return Number.isNaN(at.getTime()) ? '' : berlinToday(at);
}
