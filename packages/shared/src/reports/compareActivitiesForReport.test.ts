import { describe, expect, it } from 'vitest';

import { toCalendarDateString } from '../datetime/types';
import { createMockActivityListItem } from '../test-utils';
import {
  compareActivitiesForReport,
  compareActivitiesForReportInDayBucket,
} from './compareActivitiesForReport';

describe('compareActivitiesForReport', () => {
  it('sorts by startDate when startTime is null on both', () => {
    const earlier = createMockActivityListItem({
      id: 1,
      startDate: '2026-06-10',
      endDate: '2026-06-15',
      startTime: null,
      title: 'Zebra',
    });
    const later = createMockActivityListItem({
      id: 2,
      startDate: '2026-06-20',
      endDate: '2026-06-30',
      startTime: null,
      title: 'Alpha',
    });
    const sorted = [later, earlier].sort(compareActivitiesForReport);
    expect(sorted.map((a) => a.id)).toEqual([1, 2]);
  });

  it('sorts by startTime when startDate matches', () => {
    const eight = createMockActivityListItem({
      id: 1,
      startDate: '2026-05-01',
      startTime: '08:00',
      title: 'B',
    });
    const nine = createMockActivityListItem({
      id: 2,
      startDate: '2026-05-01',
      startTime: '09:00',
      title: 'A',
    });
    const sorted = [nine, eight].sort(compareActivitiesForReport);
    expect(sorted.map((a) => a.id)).toEqual([1, 2]);
  });

  it('sorts timed rows before null startTime', () => {
    const timed = createMockActivityListItem({
      id: 1,
      startDate: '2026-05-01',
      startTime: '10:00',
    });
    const untimed = createMockActivityListItem({
      id: 2,
      startDate: '2026-05-01',
      startTime: null,
    });
    const sorted = [untimed, timed].sort(compareActivitiesForReport);
    expect(sorted.map((a) => a.id)).toEqual([1, 2]);
  });

  it('uses endDate as tiebreaker when start date and time match', () => {
    const shortSpan = createMockActivityListItem({
      id: 1,
      startDate: '2026-05-01',
      endDate: '2026-05-05',
      startTime: '09:00',
      title: 'Longer',
    });
    const longSpan = createMockActivityListItem({
      id: 2,
      startDate: '2026-05-01',
      endDate: '2026-05-30',
      startTime: '09:00',
      title: 'Shorter title',
    });
    const sorted = [longSpan, shortSpan].sort(compareActivitiesForReport);
    expect(sorted.map((a) => a.id)).toEqual([1, 2]);
  });

  it('sorts activities with startDate before those without', () => {
    const dated = createMockActivityListItem({
      id: 1,
      startDate: '2026-12-31',
      startTime: null,
      title: 'Z',
    });
    const undated = createMockActivityListItem({
      id: 2,
      startDate: null,
      startTime: null,
      title: 'A',
    });
    const sorted = [undated, dated].sort(compareActivitiesForReport);
    expect(sorted.map((a) => a.id)).toEqual([1, 2]);
  });

  it('sorts all-day after timed on the same start date', () => {
    const timed = createMockActivityListItem({
      id: 1,
      startDate: '2026-05-01',
      startTime: '09:00',
      isAllDay: false,
    });
    const allDay = createMockActivityListItem({
      id: 2,
      startDate: '2026-05-01',
      startTime: null,
      isAllDay: true,
    });
    const sorted = [allDay, timed].sort(compareActivitiesForReport);
    expect(sorted.map((a) => a.id)).toEqual([1, 2]);
  });
});

const BUCKET_DAY = toCalendarDateString('2026-06-16');

describe('compareActivitiesForReportInDayBucket', () => {
  it('orders by startTime within the bucket, not span startDate', () => {
    const multiDayAfternoon = createMockActivityListItem({
      id: 1,
      startDate: '2026-06-01',
      endDate: '2026-06-30',
      startTime: '14:00',
    });
    const sameDayMorning = createMockActivityListItem({
      id: 2,
      startDate: '2026-06-16',
      endDate: '2026-06-16',
      startTime: '09:00',
    });
    const sorted = [multiDayAfternoon, sameDayMorning].sort((a, b) =>
      compareActivitiesForReportInDayBucket(BUCKET_DAY, a, b)
    );
    expect(sorted.map((a) => a.id)).toEqual([2, 1]);
  });

  it('sorts timed before all-day in the bucket', () => {
    const timed = createMockActivityListItem({
      id: 1,
      startDate: '2026-06-16',
      startTime: '10:00',
      isAllDay: false,
    });
    const allDay = createMockActivityListItem({
      id: 2,
      startDate: '2026-06-16',
      startTime: null,
      isAllDay: true,
    });
    const sorted = [allDay, timed].sort((a, b) =>
      compareActivitiesForReportInDayBucket(BUCKET_DAY, a, b)
    );
    expect(sorted.map((a) => a.id)).toEqual([1, 2]);
  });

  it('prefers activities that start on bucketDay when time end and title tie', () => {
    const continuation = createMockActivityListItem({
      id: 1,
      startDate: '2026-06-01',
      endDate: '2026-06-30',
      startTime: '09:00',
      title: 'Same',
    });
    const startsOnBucket = createMockActivityListItem({
      id: 2,
      startDate: '2026-06-16',
      endDate: '2026-06-18',
      startTime: '09:00',
      title: 'Same',
    });
    const sorted = [continuation, startsOnBucket].sort((a, b) =>
      compareActivitiesForReportInDayBucket(BUCKET_DAY, a, b)
    );
    expect(sorted.map((a) => a.id)).toEqual([2, 1]);
  });
});
