import assert from 'node:assert/strict';
import { test } from 'node:test';
import { translate } from '../src/i18n/messages.ts';
import {
  addDays,
  berlinDayOf,
  berlinToday,
  formatDate,
  formatDayAndMonth,
  formatFullDate,
  formatPrice,
  formatTime,
  formatWeekday,
} from '../src/lib/format.ts';
import { freshnessOf } from '../src/lib/freshness.ts';

// Intl puts a non-breaking space before the currency sign.
const NBSP = ' ';

test('NFR-25: a price renders in German format in both languages', () => {
  assert.equal(formatPrice(350), `3,50${NBSP}€`);
  assert.equal(formatPrice(260), `2,60${NBSP}€`);
  assert.equal(formatPrice(85), `0,85${NBSP}€`);
  assert.equal(formatPrice(1200), `12,00${NBSP}€`);

  // Stored as integer cents, so no rounding drift on the way to the screen.
  assert.equal(formatPrice(305), `3,05${NBSP}€`);
});

test('NFR-26: a date renders as 16.12.2026 in both languages', () => {
  assert.equal(formatDate('2026-12-16'), '16.12.2026');
  assert.equal(formatDate('2026-01-05'), '05.01.2026');
  assert.equal(formatDayAndMonth('2026-12-16'), '16.12.');
});

test('NFR-24/26: the weekday word follows the language, the numbers do not', () => {
  assert.equal(formatWeekday('2026-12-16', 'de'), 'Mittwoch');
  assert.equal(formatWeekday('2026-12-16', 'en'), 'Wednesday');
  assert.equal(formatWeekday('2026-12-17', 'de', 'short'), 'Do');

  assert.equal(formatFullDate('2026-12-16', 'de'), 'Mittwoch, 16.12.2026');
  assert.equal(formatFullDate('2026-12-16', 'en'), 'Wednesday, 16.12.2026');
});

test('a date is never shifted by the time zone the phone is in', () => {
  // The old bug was reading a date as midnight UTC and rendering the day
  // before. These all have to stay on the 16th.
  assert.equal(formatDate('2026-12-16'), '16.12.2026');
  assert.equal(formatWeekday('2026-12-16', 'de'), 'Mittwoch');
  assert.equal(addDays('2026-12-16', 0), '2026-12-16');
});

test('FR-3: the day strip walks forward across a month and a year end', () => {
  assert.equal(addDays('2026-12-16', 1), '2026-12-17');
  assert.equal(addDays('2026-12-16', 6), '2026-12-22');
  assert.equal(addDays('2026-12-28', 7), '2027-01-04');
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
});

test('FR-9: the import time reads in Berlin time, not the browser time zone', () => {
  // 03:30 UTC is the 04:30 run in winter; 12:30 UTC is the 14:30 run in summer.
  assert.equal(formatTime('2026-12-16T03:30:00Z'), '04:30');
  assert.equal(formatTime('2026-07-16T12:30:00Z'), '14:30');

  // The API sends an offset; it must be honoured, not stripped.
  assert.equal(formatTime('2026-12-16T04:30:00+01:00'), '04:30');
});

test('FR-9: the Berlin day of an instant decides today versus yesterday', () => {
  assert.equal(berlinDayOf('2026-12-16T03:30:00Z'), '2026-12-16');
  // 23:30 UTC is already the next day in Berlin.
  assert.equal(berlinDayOf('2026-12-15T23:30:00Z'), '2026-12-16');
  assert.equal(berlinToday(new Date('2026-12-15T23:30:00Z')), '2026-12-16');
});

test('a malformed timestamp renders as empty rather than as Invalid Date', () => {
  assert.equal(formatTime('not a timestamp'), '');
  assert.equal(berlinDayOf('not a timestamp'), '');
  assert.equal(formatDate('nonsense'), 'nonsense');
});

test('FR-4: the tier labels read as the source names them', () => {
  assert.equal(translate('de', 'tier.student'), 'Student');
  assert.equal(translate('de', 'tier.staff'), 'Bedienstete');
  assert.equal(translate('de', 'tier.guests'), 'Gäste');
  assert.equal(translate('de', 'tier.special_price'), 'Sondertarif');

  // "Student", not "Studierende": SRS FR-4 is explicit about this.
  assert.notEqual(translate('de', 'tier.student'), 'Studierende');
});

test('FR-9: the import age is worded by how old it actually is', () => {
  const today = '2026-12-16';

  assert.deepEqual(freshnessOf('2026-12-16T03:30:00Z', today), {
    key: 'updatedToday',
    values: { time: '04:30' },
  });
  assert.deepEqual(freshnessOf('2026-12-15T13:30:00Z', today), {
    key: 'updatedYesterday',
    values: { time: '14:30' },
  });

  // Older than yesterday is dated in full: the age is the point, and
  // "yesterday" would understate it.
  assert.deepEqual(freshnessOf('2026-12-12T09:58:00Z', today), {
    key: 'updatedOn',
    values: { date: '12.12.2026', time: '10:58' },
  });

  assert.equal(freshnessOf('not a timestamp', today), null);
});
