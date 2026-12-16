import { addDays, berlinDayOf, formatDate, formatTime } from './format.ts';

export type Freshness =
  | { key: 'updatedToday'; values: { time: string } }
  | { key: 'updatedYesterday'; values: { time: string } }
  | { key: 'updatedOn'; values: { date: string; time: string } };

/**
 * How the import time is worded (FR-9). Data older than yesterday is dated in
 * full rather than squeezed into "yesterday", because the age is the point:
 * the menu may have changed since.
 */
export function freshnessOf(importedAt: string, today: string): Freshness | null {
  const day = berlinDayOf(importedAt);
  if (!day) return null;

  const time = formatTime(importedAt);
  if (day === today) return { key: 'updatedToday', values: { time } };
  if (day === addDays(today, -1)) return { key: 'updatedYesterday', values: { time } };
  return { key: 'updatedOn', values: { date: formatDate(day), time } };
}
