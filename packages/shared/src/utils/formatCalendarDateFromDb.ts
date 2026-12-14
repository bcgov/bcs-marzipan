const CALENDAR_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Formats a PostgreSQL `date` column for API use (`YYYY-MM-DD`).
 * Prefer the string form when the driver returns one; avoid `toISOString()` on
 * `Date` values, which can shift the calendar day.
 */
export function formatCalendarDateFromDb(
  value: string | Date | null | undefined
): string | null {
  if (value == null) {
    return null;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (CALENDAR_DATE_RE.test(trimmed)) {
      return trimmed;
    }
    if (trimmed.length >= 10 && CALENDAR_DATE_RE.test(trimmed.slice(0, 10))) {
      return trimmed.slice(0, 10);
    }
    return trimmed;
  }

  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  const day = String(value.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
