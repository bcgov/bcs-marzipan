import { describe, expect, it, vi } from 'vitest';

import type { ReportDataResponse } from '@corpcal/shared/api/types';
import type { ActivityListItem } from '@corpcal/shared/schemas';

import { ActivitiesService } from '../activities/services/activities.service';
import type { RequestContext } from '../policy/dto/user-context.dto';
import { finalizeLookAheadFamilyReportData } from './finalize-look-ahead-report-data';

const BASE_ACTIVITY = {
  id: 7,
  displayId: 'ACT-7',
  title: 'T',
  summary: 'S',
  executiveSummary: 'E',
} as ActivityListItem;

function minimalReport(activities: ActivityListItem[]): ReportDataResponse {
  return {
    reportName: 'look-ahead',
    sections: [{ key: 'events', title: 'Events', activities }],
  } as ReportDataResponse;
}

describe('finalizeLookAheadFamilyReportData', () => {
  it('sets canOpenActivity from openable id set and redacts corporate fields', async () => {
    const activitiesService = {
      resolveOpenableActivityIdsForRequest: vi
        .fn()
        .mockResolvedValue(new Set([7])),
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
  });
});
