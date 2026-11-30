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

export async function finalizeLookAheadFamilyReportData(
  activitiesService: ActivitiesService,
  reportName: string,
  data: ReportDataResponse,
  ctx: RequestContextType
): Promise<ReportDataResponse> {
  if (!isLookAheadFamilyReportName(reportName)) {
    return data;
  }

  const activityIds = data.sections.flatMap((section) =>
    section.activities.map((activity) => activity.id)
  );
  const openableIds = await activitiesService.resolveOpenableActivityIdsAmong(
    ctx,
    activityIds
  );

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
