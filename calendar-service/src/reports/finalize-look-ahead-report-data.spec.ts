import { describe, expect, it, vi } from 'vitest';

import type { ReportDataResponse } from '@corpcal/shared/api/types';
import type { ActivityListItem } from '@corpcal/shared/schemas';

import { ActivitiesService } from '../activities/services/activities.service';
import type { RequestContext } from '../policy/dto/user-context.dto';
import {
  applyLookAheadFamilyReportOpenables,
  finalizeLookAheadFamilyReportData,
} from './finalize-look-ahead-report-data';

const BASE_ACTIVITY = {
  id: 7,
  displayId: 'ACT-7',
  title: 'T',
  summary: 'S',
  executiveSummary: 'E',
} as ActivityListItem;

const MINIMAL_LOOK_AHEAD_REPORT: ReportDataResponse['report'] = {
  id: 1,
  name: 'look-ahead',
  displayName: 'Look Ahead',
  sortOrder: 1,
  isActive: true,
  visibility: 'global',
  config: null,
  description: null,
};

function minimalReport(activities: ActivityListItem[]): ReportDataResponse {
  return {
    report: MINIMAL_LOOK_AHEAD_REPORT,
    sections: [{ id: 'events', name: 'Events', order: 1, activities }],
  };
}

describe('finalizeLookAheadFamilyReportData', () => {
  it('sets canOpenActivity from openable id set and redacts corporate fields', async () => {
    const resolveOpenableActivityIdsAmong = vi
      .fn()
      .mockResolvedValue(new Set([7]));
    const activitiesService = {
      resolveOpenableActivityIdsAmong,
    } as unknown as ActivitiesService;

    const ctx = {} as RequestContext;
    const data = minimalReport([
      BASE_ACTIVITY,
      { ...BASE_ACTIVITY, id: 8, displayId: 'ACT-8' },
    ]);

    const result = await finalizeLookAheadFamilyReportData(
      activitiesService,
      'look-ahead',
      data,
      ctx
    );

    const rows = result.sections[0].activities;
    expect(rows[0].canOpenActivity).toBe(true);
    expect(rows[0].title).toBe('');
    expect(rows[1].canOpenActivity).toBe(false);
    expect(resolveOpenableActivityIdsAmong).toHaveBeenCalledWith(ctx, [7, 8]);
  });

  it('skips resolve when openable ids are supplied', async () => {
    const resolveOpenableActivityIdsAmong = vi.fn();
    const activitiesService = {
      resolveOpenableActivityIdsAmong,
    } as unknown as ActivitiesService;

    const data = minimalReport([BASE_ACTIVITY]);
    const result = await finalizeLookAheadFamilyReportData(
      activitiesService,
      'look-ahead',
      data,
      {} as RequestContext,
      new Set([7])
    );

    expect(resolveOpenableActivityIdsAmong).not.toHaveBeenCalled();
    expect(result.sections[0].activities[0].canOpenActivity).toBe(true);
  });
});

describe('applyLookAheadFamilyReportOpenables', () => {
  it('redacts corporate fields without a service call', () => {
    const data = minimalReport([BASE_ACTIVITY]);
    const result = applyLookAheadFamilyReportOpenables(
      'look-ahead',
      data,
      new Set([7])
    );
    expect(result.sections[0].activities[0].title).toBe('');
  });
});
