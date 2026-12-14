import { describe, expect, it } from 'vitest';

import type { ReportResponse } from '@corpcal/shared/api/types';
import {
  reportConfigSchema,
  type ActivityListItem,
} from '@corpcal/shared/schemas';

import { partitionActivitiesIntoReportSections } from './partition-activities-into-report-sections';

const BASE_CONFIG = reportConfigSchema.parse({
  fields: ['startDate', 'lookAheadSection'],
  sections: [
    {
      id: 'events',
      name: 'Events',
      order: 1,
      filter: { lookAheadSection: 'events' },
    },
    {
      id: 'issues',
      name: 'Issues',
      order: 2,
      filter: { lookAheadSection: 'issues' },
    },
  ],
});

function minimalReport(): ReportResponse {
  return {
    id: 1,
    name: 'look-ahead',
    displayName: 'Look Ahead',
    sortOrder: 1,
    isActive: true,
    visibility: 'global',
    config: BASE_CONFIG,
    description: null,
  };
}

function activity(
  id: number,
  lookAheadSection: string,
  startDate = '2026-06-01',
  startTime: string | null = null,
  title?: string
): ActivityListItem {
  return {
    id,
    displayId: `ACT-${id}`,
    lookAheadSection,
    startDate,
    endDate: startDate,
    startTime,
    title: title ?? `Activity ${id}`,
  } as ActivityListItem;
}

describe('partitionActivitiesIntoReportSections', () => {
  it('assigns activities to sections by lookAheadSection bucket', () => {
    const sections = partitionActivitiesIntoReportSections(minimalReport(), [
      activity(1, 'events'),
      activity(2, 'issues'),
      activity(3, 'news'),
    ]);

    expect(sections).toHaveLength(2);
    expect(sections[0].activities.map((a) => a.id)).toEqual([1]);
    expect(sections[1].activities.map((a) => a.id)).toEqual([2]);
  });

  it('places long-term flagged activities without a primary section in the long-term bucket', () => {
    const report: ReportResponse = {
      ...minimalReport(),
      config: reportConfigSchema.parse({
        fields: ['startDate', 'lookAheadSection', 'isLongTermOutlook'],
        sections: [
          {
            id: 'events',
            name: 'Events',
            order: 1,
            filter: { lookAheadSection: 'events' },
          },
          {
            id: 'long-term-outlook',
            name: 'Long-term',
            order: 2,
            filter: { longTermOutlook: true },
          },
        ],
      }),
    };

    const longTermOnly = {
      id: 9,
      displayId: 'ACT-9',
      lookAheadSection: null,
      isLongTermOutlook: true,
      startDate: '2026-04-01',
      endDate: '2026-04-01',
    } as ActivityListItem;

    const sections = partitionActivitiesIntoReportSections(
      report,
      [activity(1, 'events'), longTermOnly],
      { reportWindowStart: '2026-01-01' }
    );

    expect(sections[0].activities.map((a) => a.id)).toEqual([1]);
    expect(sections[1].activities.map((a) => a.id)).toEqual([9]);
  });

  it('sorts activities within each section by start date', () => {
    const sections = partitionActivitiesIntoReportSections(minimalReport(), [
      activity(3, 'events', '2026-06-20', null),
      activity(1, 'events', '2026-06-10', null),
      activity(2, 'events', '2026-06-15', '09:00'),
    ]);

    expect(sections[0].activities.map((a) => a.id)).toEqual([1, 2, 3]);
  });
});
