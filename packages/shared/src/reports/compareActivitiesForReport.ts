import { pacificDayKey } from '../datetime/calendar';
import type { CalendarDateString } from '../datetime/types';
import type { ActivityListItem } from '../schemas/activity-list-item.schema';

/** Sort key for time: timed rows before all-day / missing time (activity list parity). */
function compareStartTimeForReport(
  a: ActivityListItem,
  b: ActivityListItem
): number {
  const rank = (activity: ActivityListItem): number => {
    if (activity.isAllDay === true) return Number.MAX_SAFE_INTEGER;
    const t = activity.startTime?.trim();
    if (!t) return Number.MAX_SAFE_INTEGER;
    const parsed = new Date(`1970-01-01T${t}`).getTime();
    return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
  };
  return rank(a) - rank(b);
}

function comparePacificDayKeys(
  a: string | null | undefined,
  b: string | null | undefined
): number {
  const keyA = pacificDayKey(a);
  const keyB = pacificDayKey(b);
  if (keyA == null && keyB == null) return 0;
  if (keyA == null) return 1;
  if (keyB == null) return -1;
  return keyA.localeCompare(keyB);
}

/**
 * Stable chronological sort for report sections, print, and exports.
 *
 * Order: `startDate` (missing last) → `startTime` (null / all-day after timed) →
 * `endDate` → `title`. Applies at report API boundaries; consumers should not re-sort.
 * Does not apply legacy Look Ahead insert/pin rules.
 */
export function compareActivitiesForReport(
  a: ActivityListItem,
  b: ActivityListItem
): number {
  const startCmp = comparePacificDayKeys(a.startDate, b.startDate);
  if (startCmp !== 0) return startCmp;

  const timeCmp = compareStartTimeForReport(a, b);
  if (timeCmp !== 0) return timeCmp;

  const endCmp = comparePacificDayKeys(
    a.endDate ?? a.startDate,
    b.endDate ?? b.startDate
  );
  if (endCmp !== 0) return endCmp;

  return (a.title ?? '').localeCompare(b.title ?? '');
}

/**
 * Prefer activities that **start** on `bucketDay` over rows that only continue through it.
 */
function compareBucketStartDayPreference(
  bucketDay: CalendarDateString,
  a: ActivityListItem,
  b: ActivityListItem
): number {
  const rank = (activity: ActivityListItem): number => {
    const start = pacificDayKey(activity.startDate);
    if (start == null) return 2;
    if (start === bucketDay) return 0;
    if (start < bucketDay) return 1;
    return 2;
  };
  return rank(a) - rank(b);
}

/**
 * Sort within one per-day print bucket (preview + PDF). Order: `startTime` (all-day /
 * missing time last) → `endDate` → `title` → prefer `startDate === bucketDay` over
 * continuations. Does not use span start before `bucketDay` as a primary key.
 */
export function compareActivitiesForReportInDayBucket(
  bucketDay: CalendarDateString,
  a: ActivityListItem,
  b: ActivityListItem
): number {
  const timeCmp = compareStartTimeForReport(a, b);
  if (timeCmp !== 0) return timeCmp;

  const endCmp = comparePacificDayKeys(
    a.endDate ?? a.startDate,
    b.endDate ?? b.startDate
  );
  if (endCmp !== 0) return endCmp;

  const titleCmp = (a.title ?? '').localeCompare(b.title ?? '');
  if (titleCmp !== 0) return titleCmp;

  return compareBucketStartDayPreference(bucketDay, a, b);
}

/** Returns a comparator closed over `bucketDay` for `Array.prototype.sort`. */
export function createCompareActivitiesForReportInDayBucket(
  bucketDay: CalendarDateString
): (a: ActivityListItem, b: ActivityListItem) => number {
  return (a, b) => compareActivitiesForReportInDayBucket(bucketDay, a, b);
}
