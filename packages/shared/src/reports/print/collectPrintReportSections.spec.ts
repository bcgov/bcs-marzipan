import { describe, expect, it } from 'vitest';

import type { ReportDataResponse } from '../../api/report-data';
import { toCalendarDateString } from '../../datetime/types';
import { createMockActivityListItem } from '../../test-utils';
import { collectPrintReportSections } from './collectPrintReportSections';

describe('collectPrintReportSections', () => {
  it('repeats spanning activities on each overlapping day for per-day chrome', () => {
    const data: ReportDataResponse = {
      report: {
        id: 1,
        name: 'look-ahead',
        displayName: 'Look Ahead',
        sortOrder: 1,
        isActive: true,
        visibility: 'team',
        config: {
          fields: ['startDate', 'title'],
          sections: [
            {
              id: 'events',
              name: 'Events',
              order: 1,
              filter: { lookAheadSection: 'events' },
              printPerDayColumnHeaderRepeat: true,
            },
          ],
        },
        description: null,
      },
      sections: [
        {
          id: 'events',
          name: 'Events',
          order: 1,
          activities: [
            createMockActivityListItem({
              id: 1,
              startDate: '2025-06-01',
              endDate: '2025-06-30',
              title: 'Spanning event',
            }),
          ],
        },
      ],
      meta: {
        resolvedDateRange: {
          start: toCalendarDateString('2025-06-16'),
          end: toCalendarDateString('2025-06-24'),
        },
        activityCount: 1,
        wasClamped: false,
        inferredBound: null,
        largeResultWarning: false,
      },
    };

    const sections = collectPrintReportSections(data);
    const events = sections[0];
    for (let day = 16; day <= 24; day++) {
      const key = `2025-06-${String(day).padStart(2, '0')}`;
      expect(events.activitiesByKey.get(key)).toHaveLength(1);
    }
    expect(events.activitiesByKey.has('2025-06-15')).toBe(false);
    expect(events.activitiesByKey.has('2025-06-25')).toBe(false);
  });

  it('uses a single display day key when per-day chrome is off', () => {
    const data: ReportDataResponse = {
      report: {
        id: 1,
        name: 'look-ahead',
        displayName: 'Look Ahead',
        sortOrder: 1,
        isActive: true,
        visibility: 'team',
        config: {
          fields: ['startDate', 'title'],
          sections: [
            {
              id: 'issues',
              name: 'Issues',
              order: 2,
              filter: { lookAheadSection: 'issues' },
            },
          ],
        },
        description: null,
      },
      sections: [
        {
          id: 'issues',
          name: 'Issues',
          order: 2,
          activities: [
            createMockActivityListItem({
              id: 1,
              startDate: '2025-06-01',
              endDate: '2025-06-30',
              title: 'Spanning issue',
            }),
          ],
        },
      ],
      meta: {
        resolvedDateRange: {
          start: toCalendarDateString('2025-06-16'),
          end: toCalendarDateString('2025-06-24'),
        },
        activityCount: 1,
        wasClamped: false,
        inferredBound: null,
        largeResultWarning: false,
      },
    };

    const sections = collectPrintReportSections(data);
    const issues = sections[0];
    expect(issues.activitiesByKey.get('2025-06-16')).toHaveLength(1);
    expect(issues.activitiesByKey.size).toBe(1);
  });

  it('sorts within a per-day bucket by startTime, not span startDate', () => {
    const data: ReportDataResponse = {
      report: {
        id: 1,
        name: 'look-ahead',
        displayName: 'Look Ahead',
        sortOrder: 1,
        isActive: true,
        visibility: 'team',
        config: {
          fields: ['startDate', 'title'],
          sections: [
            {
              id: 'events',
              name: 'Events',
              order: 1,
              filter: { lookAheadSection: 'events' },
              printPerDayColumnHeaderRepeat: true,
            },
          ],
        },
        description: null,
      },
      sections: [
        {
          id: 'events',
          name: 'Events',
          order: 1,
          activities: [
            createMockActivityListItem({
              id: 1,
              startDate: '2025-06-01',
              endDate: '2025-06-30',
              startTime: '14:00',
              title: 'Spanning afternoon',
            }),
            createMockActivityListItem({
              id: 2,
              startDate: '2025-06-16',
              endDate: '2025-06-16',
              startTime: '09:00',
              title: 'Same-day morning',
            }),
          ],
        },
      ],
      meta: {
        resolvedDateRange: {
          start: toCalendarDateString('2025-06-16'),
          end: toCalendarDateString('2025-06-16'),
        },
        activityCount: 2,
        wasClamped: false,
        inferredBound: null,
        largeResultWarning: false,
      },
    };

    const sections = collectPrintReportSections(data);
    const day = sections[0].activitiesByKey.get('2025-06-16') ?? [];
    expect(day.map((a) => a.id)).toEqual([2, 1]);
  });

  it('omits activities when resolvedDateRange is missing', () => {
    const data: ReportDataResponse = {
      report: {
        id: 1,
        name: 'look-ahead',
        displayName: 'Look Ahead',
        sortOrder: 1,
        isActive: true,
        visibility: 'team',
        config: { fields: ['startDate', 'title'], sections: [] },
        description: null,
      },
      sections: [
        {
          id: 'events',
          name: 'Events',
          order: 1,
          activities: [
            createMockActivityListItem({
              id: 1,
              startDate: '2025-06-18',
              endDate: '2025-06-20',
              title: 'Unbucketed',
            }),
          ],
        },
      ],
    };

    const sections = collectPrintReportSections(data);
    expect(sections[0].activitiesByKey.size).toBe(0);
  });
});
