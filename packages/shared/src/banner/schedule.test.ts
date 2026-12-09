import { describe, expect, it } from 'vitest';

import { CORP_PACIFIC_OFFSET_MS } from '../datetime/constants';
import {
  getMsUntilNextSystemBannerBoundary,
  isSystemBannerScheduledVisible,
  type SystemBannerScheduleSlice,
} from './schedule';

/** UTC ms for a corp Pacific local civil time (fixed UTC-7, no DST). */
function pacificLocalToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): number {
  return (
    Date.UTC(year, month - 1, day, hour, minute, 0, 0) + CORP_PACIFIC_OFFSET_MS
  );
}

describe('isSystemBannerScheduledVisible', () => {
  it('returns true for schedule kind none', () => {
    expect(
      isSystemBannerScheduledVisible({
        scheduleKind: 'none',
        scheduleStartDate: null,
        scheduleEndDate: null,
        dailyStartTimeOfDay: null,
        dailyEndTimeOfDay: null,
      })
    ).toBe(true);
  });

  it('date_range inclusive end day', () => {
    const schedule: SystemBannerScheduleSlice = {
      scheduleKind: 'date_range',
      scheduleStartDate: '2030-06-01',
      scheduleEndDate: '2030-06-03',
      dailyStartTimeOfDay: null,
      dailyEndTimeOfDay: null,
    };
    const onEnd = pacificLocalToUtcMs(2030, 6, 3, 23, 59);
    const afterEnd = pacificLocalToUtcMs(2030, 6, 4, 0, 0);
    expect(isSystemBannerScheduledVisible(schedule, onEnd)).toBe(true);
    expect(isSystemBannerScheduledVisible(schedule, afterEnd)).toBe(false);
  });

  it('daily window end exclusive', () => {
    const schedule: SystemBannerScheduleSlice = {
      scheduleKind: 'daily',
      scheduleStartDate: null,
      scheduleEndDate: null,
      dailyStartTimeOfDay: '09:00',
      dailyEndTimeOfDay: '17:00',
    };
    const inside = pacificLocalToUtcMs(2030, 1, 15, 16, 59);
    const atEnd = pacificLocalToUtcMs(2030, 1, 15, 17, 0);
    expect(isSystemBannerScheduledVisible(schedule, inside)).toBe(true);
    expect(isSystemBannerScheduledVisible(schedule, atEnd)).toBe(false);
  });

  it('daily respects optional date bounds', () => {
    const schedule: SystemBannerScheduleSlice = {
      scheduleKind: 'daily',
      scheduleStartDate: '2030-06-01',
      scheduleEndDate: '2030-06-02',
      dailyStartTimeOfDay: '09:00',
      dailyEndTimeOfDay: '17:00',
    };
    const inRange = pacificLocalToUtcMs(2030, 6, 2, 10, 0);
    const outOfRange = pacificLocalToUtcMs(2030, 6, 3, 10, 0);
    expect(isSystemBannerScheduledVisible(schedule, inRange)).toBe(true);
    expect(isSystemBannerScheduledVisible(schedule, outOfRange)).toBe(false);
  });
});

describe('getMsUntilNextSystemBannerBoundary', () => {
  it('returns null for schedule kind none', () => {
    expect(
      getMsUntilNextSystemBannerBoundary({
        scheduleKind: 'none',
        scheduleStartDate: null,
        scheduleEndDate: null,
        dailyStartTimeOfDay: null,
        dailyEndTimeOfDay: null,
      })
    ).toBeNull();
  });

  it('returns ms until daily end when inside the window', () => {
    const schedule: SystemBannerScheduleSlice = {
      scheduleKind: 'daily',
      scheduleStartDate: null,
      scheduleEndDate: null,
      dailyStartTimeOfDay: '09:00',
      dailyEndTimeOfDay: '17:00',
    };
    const inside = pacificLocalToUtcMs(2030, 1, 15, 16, 0);
    const ms = getMsUntilNextSystemBannerBoundary(schedule, inside);
    expect(ms).not.toBeNull();
    expect(ms!).toBe(60 * 60 * 1000);
  });
});
