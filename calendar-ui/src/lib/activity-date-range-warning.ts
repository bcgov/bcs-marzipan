import type { DateRangeValue } from '@corpcal/shared';

/** ~2 years inclusive calendar days. */
export const ACTIVITY_DATE_RANGE_WARNING_MAX_DAYS = 731;

function parseYmd(ymd: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

function utcDayNumber(y: number, m: number, d: number): number {
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** Inclusive calendar-day span between start and end, or null when invalid. */
export function scheduledDateRangeInclusiveDaySpan(
  startDate: string,
  endDate: string
): number | null {
  const start = parseYmd(startDate);
  const end = parseYmd(endDate);
  if (!start || !end) return null;
  const diff =
    utcDayNumber(end.y, end.m, end.d) - utcDayNumber(start.y, start.m, start.d);
  if (diff < 0) return null;
  return diff + 1;
}

export function scheduledDateRangeNeedsWideLoadWarning(
  range: DateRangeValue,
  maxDays: number = ACTIVITY_DATE_RANGE_WARNING_MAX_DAYS
): boolean {
  if (range.noStartDate || range.noEndDate) return true;
  if (range.startDate === '' || range.endDate === '') return false;
  const span = scheduledDateRangeInclusiveDaySpan(
    range.startDate,
    range.endDate
  );
  if (span == null) return false;
  return span > maxDays;
}

/** Inline warning lines for the activity list date filter (Look Ahead style). */
export function activityListDateRangeWarningMessages(
  range: DateRangeValue
): string[] {
  if (!scheduledDateRangeNeedsWideLoadWarning(range)) {
    return [];
  }
  if (range.noStartDate) {
    return [
      'No start date — the list may load a large amount of historical data.',
    ];
  }
  if (range.noEndDate) {
    return [
      'No end date — the list may include many activities into the future.',
    ];
  }
  return ['Large date range — loading and filtering may take longer.'];
}
