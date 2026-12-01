import type { ReportDataResponse } from '@corpcal/shared/api/types';
import { LOOK_AHEAD_SOURCE_REPORT_NAMES } from '@corpcal/shared/reports/look-ahead';
import type { ActivityListItem } from '@corpcal/shared/schemas';

import { ActivitiesService } from '../activities/services/activities.service';
import type { RequestContext as RequestContextType } from '../policy/dto/user-context.dto';
import { redactLookAheadReportActivity } from './redact-look-ahead-report-activities';

export function isLookAheadFamilyReportName(reportName: string): boolean {
  return (LOOK_AHEAD_SOURCE_REPORT_NAMES as readonly string[]).includes(
    reportName.trim().toLowerCase()
  );
}

function mapSectionActivities(
  activities: ActivityListItem[],
  reportName: string,
  openableIds: Set<number> | null
): ActivityListItem[] {
  return activities.map((activity) => {
    const redacted = redactLookAheadReportActivity(reportName, activity);
    const canOpenActivity =
      openableIds === null || openableIds.has(redacted.id);
    return { ...redacted, canOpenActivity };
  });
}

export function applyLookAheadFamilyReportOpenables(
  reportName: string,
  data: ReportDataResponse,
  openableIds: Set<number> | null
): ReportDataResponse {
  if (!isLookAheadFamilyReportName(reportName)) {
    return data;
  }

  return {
    ...data,
    sections: data.sections.map((section) => ({
      ...section,
      activities: mapSectionActivities(
        section.activities,
        reportName,
        openableIds
      ),
    })),
  };
}

export function collectActivityIdsFromReportData(
  data: ReportDataResponse
): number[] {
  return data.sections.flatMap((section) =>
    section.activities.map((activity) => activity.id)
  );
}

export async function finalizeLookAheadFamilyReportData(
  activitiesService: ActivitiesService,
  reportName: string,
  data: ReportDataResponse,
  ctx: RequestContextType,
  openableIds?: Set<number> | null
): Promise<ReportDataResponse> {
  if (!isLookAheadFamilyReportName(reportName)) {
    return data;
  }

  const resolved =
    openableIds !== undefined
      ? openableIds
      : await activitiesService.resolveOpenableActivityIdsAmong(
          ctx,
          collectActivityIdsFromReportData(data)
        );

  return applyLookAheadFamilyReportOpenables(reportName, data, resolved);
}
