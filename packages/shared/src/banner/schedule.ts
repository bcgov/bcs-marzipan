import { CORP_PACIFIC_OFFSET_MS } from '../datetime/constants';
import {
  msUntilPacificMinuteOfDay,
  timeOfDayToMinutes,
} from '../recurring-edit-lockout';

export const BANNER_SCHEDULE_KINDS = ['none', 'date_range', 'daily'] as const;

export type BannerScheduleKind = (typeof BANNER_SCHEDULE_KINDS)[number];

/** Corp Pacific calendar date `YYYY-MM-DD`. */
export type BannerScheduleCalendarDate = string;

export type SystemBannerScheduleSlice = {
  scheduleKind: BannerScheduleKind;
  scheduleStartDate: BannerScheduleCalendarDate | null;
  scheduleEndDate: BannerScheduleCalendarDate | null;
  dailyStartTimeOfDay: string | null;
  dailyEndTimeOfDay: string | null;
};

function pacificCalendarDateString(nowMs: number): BannerScheduleCalendarDate {
  const d = new Date(nowMs - CORP_PACIFIC_OFFSET_MS);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function pacificMinuteOfDay(nowMs: number): number {
  const d = new Date(nowMs - CORP_PACIFIC_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

function isWithinPacificDateBounds(
  schedule: SystemBannerScheduleSlice,
  today: BannerScheduleCalendarDate
): boolean {
  if (schedule.scheduleStartDate && today < schedule.scheduleStartDate) {
    return false;
  }
  if (schedule.scheduleEndDate && today > schedule.scheduleEndDate) {
    return false;
  }
  return true;
}

function isWithinDailyTimeWindow(
  dailyStartTimeOfDay: string,
  dailyEndTimeOfDay: string,
  nowMs: number
): boolean {
  const current = pacificMinuteOfDay(nowMs);
  const start = timeOfDayToMinutes(dailyStartTimeOfDay);
  const end = timeOfDayToMinutes(dailyEndTimeOfDay);

  if (start < end) {
    return current >= start && current < end;
  }

  if (start > end) {
    return current >= start || current < end;
  }

  return false;
}

/**
 * Whether the system banner schedule allows display at `nowMs` (corp Pacific).
 * Does not consider `isActive` or user dismissal.
 *
 * - `none`: always visible when active.
 * - `date_range`: inclusive Pacific calendar days; optional open start or end.
 * - `daily`: optional date bounds plus daily window (end time exclusive, same as lockout).
 */
export function isSystemBannerScheduledVisible(
  schedule: SystemBannerScheduleSlice,
  nowMs: number = Date.now()
): boolean {
  const today = pacificCalendarDateString(nowMs);

  if (schedule.scheduleKind === 'none') {
    return true;
  }

  if (schedule.scheduleKind === 'date_range') {
    if (!schedule.scheduleStartDate && !schedule.scheduleEndDate) {
      return true;
    }
    return isWithinPacificDateBounds(schedule, today);
  }

  if (schedule.scheduleKind === 'daily') {
    if (!schedule.dailyStartTimeOfDay || !schedule.dailyEndTimeOfDay) {
      return false;
    }
    if (!isWithinPacificDateBounds(schedule, today)) {
      return false;
    }
    return isWithinDailyTimeWindow(
      schedule.dailyStartTimeOfDay,
      schedule.dailyEndTimeOfDay,
      nowMs
    );
  }

  return false;
}

function parseCalendarDateParts(dateStr: BannerScheduleCalendarDate): {
  year: number;
  month: number;
  day: number;
} {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month, day };
}

function msUntilPacificMidnightOfCalendarDate(
  dateStr: BannerScheduleCalendarDate,
  nowMs: number
): number {
  const { year, month, day } = parseCalendarDateParts(dateStr);
  const targetMs =
    Date.UTC(year, month - 1, day, 0, 0, 0, 0) + CORP_PACIFIC_OFFSET_MS;
  return Math.max(1, targetMs - nowMs);
}

/** Milliseconds until corp Pacific midnight at the start of the day after `dateStr`. */
function msUntilPacificMidnightAfterCalendarDate(
  dateStr: BannerScheduleCalendarDate,
  nowMs: number
): number {
  const { year, month, day } = parseCalendarDateParts(dateStr);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const targetMs =
    Date.UTC(
      next.getUTCFullYear(),
      next.getUTCMonth(),
      next.getUTCDate(),
      0,
      0,
      0,
      0
    ) + CORP_PACIFIC_OFFSET_MS;
  return Math.max(1, targetMs - nowMs);
}

function collectFutureMs(values: number[]): number | null {
  const future = values.filter((ms) => ms > 0);
  if (future.length === 0) {
    return null;
  }
  return Math.min(...future);
}

/**
 * Milliseconds until the system banner schedule next changes visibility (corp
 * Pacific). Returns null when `scheduleKind` is `none` or no future boundary
 * applies (e.g. open-ended range already in effect).
 */
export function getMsUntilNextSystemBannerBoundary(
  schedule: SystemBannerScheduleSlice,
  nowMs: number = Date.now()
): number | null {
  if (schedule.scheduleKind === 'none') {
    return null;
  }

  const today = pacificCalendarDateString(nowMs);
  const candidates: number[] = [];

  if (schedule.scheduleStartDate && today < schedule.scheduleStartDate) {
    candidates.push(
      msUntilPacificMidnightOfCalendarDate(schedule.scheduleStartDate, nowMs)
    );
  }

  if (schedule.scheduleEndDate && today <= schedule.scheduleEndDate) {
    candidates.push(
      msUntilPacificMidnightAfterCalendarDate(schedule.scheduleEndDate, nowMs)
    );
  }

  if (
    schedule.scheduleKind === 'daily' &&
    schedule.dailyStartTimeOfDay &&
    schedule.dailyEndTimeOfDay
  ) {
    const start = timeOfDayToMinutes(schedule.dailyStartTimeOfDay);
    const end = timeOfDayToMinutes(schedule.dailyEndTimeOfDay);
    candidates.push(msUntilPacificMinuteOfDay(nowMs, start));
    candidates.push(msUntilPacificMinuteOfDay(nowMs, end));
    if (start > end) {
      candidates.push(msUntilPacificMinuteOfDay(nowMs, 0));
    }
  }

  return collectFutureMs(candidates);
}

export function systemBannerScheduleSliceFromSettings(settings: {
  scheduleKind: BannerScheduleKind;
  scheduleStartDate: BannerScheduleCalendarDate | null;
  scheduleEndDate: BannerScheduleCalendarDate | null;
  dailyStartTimeOfDay: string | null;
  dailyEndTimeOfDay: string | null;
}): SystemBannerScheduleSlice {
  return {
    scheduleKind: settings.scheduleKind,
    scheduleStartDate: settings.scheduleStartDate,
    scheduleEndDate: settings.scheduleEndDate,
    dailyStartTimeOfDay: settings.dailyStartTimeOfDay,
    dailyEndTimeOfDay: settings.dailyEndTimeOfDay,
  };
}
