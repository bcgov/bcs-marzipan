/**
 * User-visible date and time formatters that pin every `Intl` call to the
 * corp Pacific timezone (`Etc/GMT+7`, fixed UTC&minus;7).
 *
 * Two distinct families:
 *
 *  - `formatCalendarDate*` accept a `CalendarDateString` (`YYYY-MM-DD`) and
 *    format it without ever building an ambiguous `Date` from the string.
 *
 *  - `formatInstant*` / `formatCivilTime*` accept an `IsoUtcInstantString`,
 *    `Date`, or `CivilTimeString` and use `Intl` with `timeZone:
 *    CORP_PACIFIC_TIME_ZONE` so output is independent of `process.env.TZ`.
 */

import { collapseWhitespaceRuns } from '../utils/collapseWhitespaceRuns';
import { pacificCalendarDateFromInstant, pacificDayKey } from './calendar';
import {
  CORP_PACIFIC_ABBREV,
  CORP_PACIFIC_OFFSET_MS,
  CORP_PACIFIC_TIME_ZONE,
} from './constants';
import {
  isCalendarDateString,
  isCivilTimeString,
  type CalendarDateString,
  type CivilTimeString,
} from './types';

/**
 * Anchor a `CalendarDateString` to a UTC instant at midday Pacific so all
 * `Intl` formatting produces the intended calendar day in the Pacific zone.
 * Midday avoids any rounding edge cases on day boundaries.
 */
function calendarDateToAnchorInstant(date: CalendarDateString): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const offsetHours = CORP_PACIFIC_OFFSET_MS / (60 * 60 * 1000);
  // UTC instant where the wall clock is noon on `date` in the fixed Pacific
  // zone (west of UTC: `Date.UTC` hour = 12 + offsetHours). Keeps calendar
  // `Intl` output aligned with the requested YYYY-MM-DD.
  return new Date(Date.UTC(y, m - 1, d, 12 + offsetHours, 0, 0, 0));
}

function pacificDateFormatter(
  options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-US', {
    ...options,
    timeZone: CORP_PACIFIC_TIME_ZONE,
  });
}

const CALENDAR_LONG_FORMATTER = pacificDateFormatter({
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

const CALENDAR_COVER_FORMATTER = pacificDateFormatter({
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const CALENDAR_SHORT_FORMATTER = pacificDateFormatter({
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

/** Same typography as compact cell (`Apr 27, 2026`) but omit the year. */
const CALENDAR_SHORT_NO_YEAR_FORMATTER = pacificDateFormatter({
  month: 'short',
  day: 'numeric',
});

const CALENDAR_LONG_NO_WEEKDAY_FORMATTER = pacificDateFormatter({
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

const CALENDAR_MONTH_YEAR_FORMATTER = pacificDateFormatter({
  month: 'long',
  year: 'numeric',
});

const PACIFIC_TIME_FORMATTER = pacificDateFormatter({
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const PACIFIC_WEEKDAY_FORMATTER = pacificDateFormatter({ weekday: 'long' });
const PACIFIC_WEEKDAY_SHORT_FORMATTER = pacificDateFormatter({
  weekday: 'short',
});
const PACIFIC_MONTH_SHORT_FORMATTER = pacificDateFormatter({ month: 'short' });
const PACIFIC_DAY_FORMATTER = pacificDateFormatter({ day: 'numeric' });

/** `MONDAY, APRIL 27, 2026` - day-heading row above grouped activities. */
export function formatCalendarDateHeading(date: CalendarDateString): string {
  return CALENDAR_LONG_FORMATTER.format(
    calendarDateToAnchorInstant(date)
  ).toUpperCase();
}

/**
 * Inclusive day-heading range for grouped empty days, e.g.
 * `MONDAY, MAY 4 – WEDNESDAY, MAY 6, 2026` or a single-day heading when equal.
 */
export function formatCalendarDateRangeHeading(
  start: CalendarDateString,
  end: CalendarDateString
): string {
  if (start === end) {
    return formatCalendarDateHeading(start);
  }

  const startYear = start.slice(0, 4);
  const endYear = end.slice(0, 4);
  const endHeading = formatCalendarDateHeading(end);

  if (startYear === endYear) {
    const startHeading = formatCalendarDateHeading(start);
    const startWithoutYear = startHeading.replace(/, \d{4}$/, '');
    return `${startWithoutYear} – ${endHeading}`;
  }

  return `${formatCalendarDateHeading(start)} – ${endHeading}`;
}

/** `Mon, Apr 27, 2026` - cover/range strings on print and PDF overlays. */
export function formatCalendarDateCover(date: CalendarDateString): string {
  return CALENDAR_COVER_FORMATTER.format(calendarDateToAnchorInstant(date));
}

/** `Apr 27, 2026` - compact cell. */
export function formatCalendarDateShort(date: CalendarDateString): string {
  return CALENDAR_SHORT_FORMATTER.format(calendarDateToAnchorInstant(date));
}

/** `Apr 27` - compact cell without year (rollup print body). */
export function formatCalendarDateShortNoYear(
  date: CalendarDateString
): string {
  return CALENDAR_SHORT_NO_YEAR_FORMATTER.format(
    calendarDateToAnchorInstant(date)
  );
}

/** `April 27, 2026` - long phrase without weekday. */
export function formatCalendarDateLong(date: CalendarDateString): string {
  return CALENDAR_LONG_NO_WEEKDAY_FORMATTER.format(
    calendarDateToAnchorInstant(date)
  );
}

/** `August 2026` - month section heading for rollup reports. */
export function formatCalendarMonthYear(date: CalendarDateString): string {
  return CALENDAR_MONTH_YEAR_FORMATTER.format(
    calendarDateToAnchorInstant(date)
  );
}

/**
 * `9:30 am` - 12-hour, lowercase am/pm. Accepts a `CivilTimeString` (preferred)
 * or any `HH:mm`-looking string (clamped). Returns `''` when missing.
 *
 * This formatter is purely string-based so it does not depend on `Intl` or
 * host TZ at all.
 */
export function formatCivilTime12h(
  time: CivilTimeString | string | null | undefined
): string {
  if (time == null || time === '') return '';
  const civil = isCivilTimeString(time) ? time : null;
  if (civil != null) {
    return formatCivilFromValid(civil);
  }
  // Lenient parse for legacy callers.
  const [h, m] = time.split(':');
  const hourParsed = Number.parseInt(h ?? '0', 10);
  const minuteParsed = Number.parseInt((m ?? '00').padStart(2, '0'), 10);
  const hour = Number.isFinite(hourParsed)
    ? Math.min(23, Math.max(0, hourParsed))
    : 0;
  const minute = Number.isFinite(minuteParsed)
    ? Math.min(59, Math.max(0, minuteParsed))
    : 0;
  return formatCivilParts(hour, minute);
}

function formatCivilFromValid(time: CivilTimeString): string {
  const [h, m] = time.split(':');
  return formatCivilParts(Number.parseInt(h, 10), Number.parseInt(m, 10));
}

function formatCivilParts(hour: number, minute: number): string {
  const minuteStr = String(minute).padStart(2, '0');
  const ampm = hour >= 12 ? 'pm' : 'am';
  const h12 = hour % 12 || 12;
  return `${h12}:${minuteStr} ${ampm}`;
}

function toDate(
  instant: string | number | Date | null | undefined
): Date | null {
  if (instant == null) return null;
  if (instant instanceof Date)
    return Number.isNaN(instant.getTime()) ? null : instant;
  if (typeof instant === 'number')
    return Number.isFinite(instant) ? new Date(instant) : null;
  const ms = Date.parse(instant);
  return Number.isNaN(ms) ? null : new Date(ms);
}

/**
 * `Apr 27, 2026 9:15 am` - last-updated style label, formatted in Pacific.
 * Returns `''` for unparseable input.
 */
export function formatInstantInPacific(
  instant: string | Date | number | null | undefined
): string {
  const d = toDate(instant);
  if (d == null) return '';
  const datePart = CALENDAR_SHORT_FORMATTER.format(d);
  const timePart = collapseWhitespaceRuns(
    PACIFIC_TIME_FORMATTER.format(d).toLowerCase(),
    ' '
  );
  return `${datePart} ${timePart}`;
}

/** `Apr 27, 2026` - calendar-only label for an instant, in Pacific. */
export function formatInstantPacificDate(
  instant: string | Date | number | null | undefined
): string {
  const d = toDate(instant);
  if (d == null) return '';
  return CALENDAR_SHORT_FORMATTER.format(d);
}

/** `9:15 am` - civil-time label for an instant, in Pacific. */
export function formatInstantPacificTime(
  instant: string | Date | number | null | undefined
): string {
  const d = toDate(instant);
  if (d == null) return '';
  return collapseWhitespaceRuns(
    PACIFIC_TIME_FORMATTER.format(d).toLowerCase(),
    ' '
  );
}

/**
 * Activity release-time preview from a UTC instant, e.g. `2:45 pm PCT, Fri Mar 13`.
 */
export function formatInstantPacificReleasePreview(
  instant: string | Date | number | null | undefined,
  options?: { referenceInstant?: Date }
): string {
  const d = toDate(instant);
  if (d == null) return '';
  const referenceYear = pacificReferenceYear(options?.referenceInstant);
  const time = collapseWhitespaceRuns(
    PACIFIC_TIME_FORMATTER.format(d).toLowerCase(),
    ' '
  );
  const dateSuffix = formatReleasePreviewDateSuffixFromInstant(
    d,
    referenceYear
  );
  if (!dateSuffix) return '';
  return `${time} ${CORP_PACIFIC_ABBREV}, ${dateSuffix}`;
}

/**
 * Release preview when schedule date is set but start time is not, e.g.
 * `Time TBD, Fri Oct 30`.
 */
export function formatTimeTbdPacificReleasePreview(
  instant: string | Date | number | null | undefined,
  options?: { referenceInstant?: Date }
): string {
  const d = toDate(instant);
  if (d == null) return '';
  const referenceYear = pacificReferenceYear(options?.referenceInstant);
  const dateSuffix = formatReleasePreviewDateSuffixFromInstant(
    d,
    referenceYear
  );
  if (!dateSuffix) return '';
  return `Time TBD, ${dateSuffix}`;
}

/**
 * Release-time preview when only start time is known, e.g. `2:45 pm PCT, Date TBD`.
 */
export function formatCivilPacificReleasePreview(
  civilTime: CivilTimeString | string,
  dateSuffix: string
): string {
  const clock = formatCivilTime12h(civilTime);
  if (clock === '') return '';
  return `${clock} ${CORP_PACIFIC_ABBREV}, ${dateSuffix}`;
}

/**
 * `Tuesday Apr 28, 9:38 pm` - print/PDF page footer "generated at" timestamp.
 * No year, lowercase am/pm, formatted in Pacific.
 */
export function formatPacificFooterTimestamp(
  instant: string | Date | number | null | undefined
): string {
  const d = toDate(instant);
  if (d == null) return '';
  const weekday = PACIFIC_WEEKDAY_FORMATTER.format(d);
  const month = PACIFIC_MONTH_SHORT_FORMATTER.format(d);
  const day = PACIFIC_DAY_FORMATTER.format(d);
  const time = collapseWhitespaceRuns(
    PACIFIC_TIME_FORMATTER.format(d).toLowerCase(),
    ' '
  );
  return `${weekday} ${month} ${day}, ${time}`;
}

/**
 * Format `startTime` (HH:mm) when present; otherwise extract the time-of-day
 * from the instant in Pacific. Returns `''` when both are missing.
 *
 * Mirrors the legacy `formatTime12h(iso, civil)` shape from print code.
 */
export function formatCivilOrInstantTime(
  instant: string | Date | number | null | undefined,
  civil: CivilTimeString | string | null | undefined
): string {
  if (civil != null && civil !== '') return formatCivilTime12h(civil);
  if (instant == null) return '';
  return formatInstantPacificTime(instant);
}

/**
 * `CalendarDateString | null` -> short cell label or empty string. Convenience
 * for view-models that always pass through `null`.
 */
export function formatCalendarDateShortNullable(
  date: CalendarDateString | string | null | undefined
): string {
  if (date == null || date === '') return '';
  if (!isCalendarDateString(date)) return '';
  return formatCalendarDateShort(date);
}

const LOOK_AHEAD_DATE_RANGE_SEP = '\u2013';
/** Cross-month and cross-year ranges only; same-month stays compact (`Jan 1–31`). */
const LOOK_AHEAD_DATE_RANGE_SEP_SPACED = ` ${LOOK_AHEAD_DATE_RANGE_SEP} `;

function calendarDateYear(date: CalendarDateString): number {
  return Number.parseInt(date.slice(0, 4), 10);
}

function pacificReferenceYear(referenceInstant?: Date): number {
  const referenceDate = pacificCalendarDateFromInstant(
    referenceInstant ?? new Date()
  );
  return referenceDate
    ? calendarDateYear(referenceDate)
    : new Date().getFullYear();
}

function formatCalendarWeekdayShort(date: CalendarDateString): string {
  return PACIFIC_WEEKDAY_SHORT_FORMATTER.format(
    calendarDateToAnchorInstant(date)
  );
}

function formatReleasePreviewDateSuffix(
  date: CalendarDateString,
  referenceYear: number
): string {
  const weekday = formatCalendarWeekdayShort(date);
  const month = formatCalendarMonthShort(date);
  const day = formatCalendarDayOfMonth(date);
  const year = calendarDateYear(date);
  if (year === referenceYear) {
    return `${weekday} ${month} ${day}`;
  }
  return `${weekday} ${month} ${day}, ${year}`;
}

/** `Fri Oct 30` or `Fri Oct 30, 2027` when year differs from reference (Pacific). */
export function formatCalendarDateReleasePreview(
  date: CalendarDateString,
  options?: { referenceInstant?: Date }
): string {
  return formatReleasePreviewDateSuffix(
    date,
    pacificReferenceYear(options?.referenceInstant)
  );
}

function formatReleasePreviewDateSuffixFromInstant(
  instant: Date,
  referenceYear: number
): string {
  const dateKey = pacificCalendarDateFromInstant(instant);
  if (dateKey == null) return '';
  return formatReleasePreviewDateSuffix(dateKey, referenceYear);
}

function calendarDateMonth(date: CalendarDateString): number {
  return Number.parseInt(date.slice(5, 7), 10);
}

function formatCalendarDayOfMonth(date: CalendarDateString): string {
  return PACIFIC_DAY_FORMATTER.format(calendarDateToAnchorInstant(date));
}

function formatCalendarMonthShort(date: CalendarDateString): string {
  return PACIFIC_MONTH_SHORT_FORMATTER.format(
    calendarDateToAnchorInstant(date)
  );
}

function formatLookAheadSingleDate(
  date: CalendarDateString,
  referenceYear: number
): string {
  if (calendarDateYear(date) === referenceYear) {
    return formatCalendarDateShortNoYear(date);
  }
  return formatCalendarDateShort(date);
}

/**
 * Look Ahead report activity date cell: compact single dates and ranges.
 *
 * - Single date in the reference year: `Dec 12`; other years: `Dec 12, 2027`.
 * - Same-month range: `Jan 1–31` or `Jan 1–31, 2027`.
 * - Cross-month range, same year: `Jan 31 – Feb 2` or `Jan 31 – Feb 2, 2027`.
 * - Cross-year range: `Dec 16, 2026 – Jan 1, 2027`.
 *
 * `referenceInstant` defaults to now (Pacific calendar year).
 */
export function formatLookAheadActivityDate(
  start: CalendarDateString | string | null | undefined,
  end: CalendarDateString | string | null | undefined,
  options?: { referenceInstant?: Date | number | string }
): string {
  const startKey = pacificDayKey(start);
  if (startKey == null) return '';

  const referenceDate = pacificCalendarDateFromInstant(
    options?.referenceInstant ?? new Date()
  );
  const referenceYear = referenceDate
    ? calendarDateYear(referenceDate)
    : new Date().getFullYear();

  const endKey = pacificDayKey(end);
  if (endKey == null || endKey === startKey) {
    return formatLookAheadSingleDate(startKey, referenceYear);
  }

  const startYear = calendarDateYear(startKey);
  const endYear = calendarDateYear(endKey);

  if (startYear !== endYear) {
    return `${formatCalendarDateShort(startKey)}${LOOK_AHEAD_DATE_RANGE_SEP_SPACED}${formatCalendarDateShort(endKey)}`;
  }

  if (calendarDateMonth(startKey) === calendarDateMonth(endKey)) {
    const monthShort = formatCalendarMonthShort(startKey);
    const startDay = formatCalendarDayOfMonth(startKey);
    const endDay = formatCalendarDayOfMonth(endKey);
    const range = `${monthShort} ${startDay}${LOOK_AHEAD_DATE_RANGE_SEP}${endDay}`;
    return startYear === referenceYear ? range : `${range}, ${startYear}`;
  }

  const range = `${formatCalendarDateShortNoYear(startKey)}${LOOK_AHEAD_DATE_RANGE_SEP_SPACED}${formatCalendarDateShortNoYear(endKey)}`;
  return startYear === referenceYear ? range : `${range}, ${startYear}`;
}
