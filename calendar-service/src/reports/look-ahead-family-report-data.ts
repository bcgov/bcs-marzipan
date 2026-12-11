import { NotFoundException } from '@nestjs/common';

import { PERMISSIONS, resolveReportHydrationProfile } from '@corpcal/shared';
import type {
  LookAheadBundleReportDataResponse,
  ReportDataResponse,
  ReportResponse,
} from '@corpcal/shared/api/types';
import {
  allowedLookAheadSectionKeysFromReports,
  EXEC_LOOK_AHEAD_REPORT_NAME,
  LOOK_AHEAD_REPORT_NAME,
  LOOK_AHEAD_SOURCE_REPORT_NAMES,
} from '@corpcal/shared/reports/look-ahead';
import { resolveReportActivityDateWindow } from '@corpcal/shared/reports/reportDateRange';
import {
  reportDataQueryToActivityFindAllFilters,
  type FilterActivitiesQueryParams,
  type ReportDataQueryParams,
} from '@corpcal/shared/schemas';

import { ActivitiesService } from '../activities/services/activities.service';
import type { RequestContext as RequestContextType } from '../policy/dto/user-context.dto';
import { applyLookAheadFamilyReportOpenables } from './finalize-look-ahead-report-data';
import {
  applyLookAheadReportInclusionFilters,
  applyScheduledDateWindowToFilters,
  assignQueryActivityFiltersWithoutDateBounds,
  unionHydrationFieldsForReports,
} from './look-ahead-report-query-filters';
import { partitionActivitiesIntoReportSections } from './partition-activities-into-report-sections';
import { filterActivityResponsesBySearchKeyword } from './report-activity-search';
import { withReportMeta } from './report-data-meta';

export type LookAheadFamilyReportLoaderDeps = {
  findReportByName: (name: string) => Promise<ReportResponse | null>;
  activitiesService: ActivitiesService;
};

export async function buildLookAheadFamilyReportData(
  deps: LookAheadFamilyReportLoaderDeps,
  query: ReportDataQueryParams,
  ctx: RequestContextType,
  options: {
    includeExec: boolean;
  }
): Promise<LookAheadBundleReportDataResponse> {
  const lookAheadReport = await deps.findReportByName(LOOK_AHEAD_REPORT_NAME);
  if (!lookAheadReport?.config) {
    throw new NotFoundException('Look Ahead report not found or misconfigured');
  }

  const execReport = options.includeExec
    ? await deps.findReportByName(EXEC_LOOK_AHEAD_REPORT_NAME)
    : null;
  if (options.includeExec && (!execReport || !execReport.config)) {
    throw new NotFoundException(
      'Exec Look Ahead report not found or misconfigured'
    );
  }

  const familyReports = [lookAheadReport, execReport].filter(
    (r): r is ReportResponse => r != null
  );
  const allowedLookAheadSectionKeys =
    allowedLookAheadSectionKeysFromReports(familyReports);

  const { search } = query;
  const queryActivityFilters = reportDataQueryToActivityFindAllFilters(query);
  const reportLevelDateWindow = resolveReportActivityDateWindow({
    reportName: LOOK_AHEAD_REPORT_NAME,
    startDateFrom: query.startDateFrom,
    startDateTo: query.startDateTo,
  });

  const filters = {} as FilterActivitiesQueryParams;
  applyScheduledDateWindowToFilters(
    filters,
    reportLevelDateWindow.start,
    reportLevelDateWindow.end
  );
  assignQueryActivityFiltersWithoutDateBounds(filters, queryActivityFilters);
  applyLookAheadReportInclusionFilters(
    filters,
    allowedLookAheadSectionKeys,
    'family'
  );

  const effectiveFields = unionHydrationFieldsForReports(familyReports);
  const profile = resolveReportHydrationProfile({
    effectiveFields,
    query,
  });

  let activities = await deps.activitiesService.findAll(filters, ctx, {
    profile,
    outputShape: 'list',
    publicationScope: true,
  });
  activities = filterActivityResponsesBySearchKeyword(activities, search, {
    lookAheadCorporateAudience: !options.includeExec,
  });

  const openableIds =
    await deps.activitiesService.resolveOpenableActivityIdsAmong(ctx, [
      ...new Set(activities.map((activity) => activity.id)),
    ]);

  const lookAheadSections = partitionActivitiesIntoReportSections(
    lookAheadReport,
    activities,
    { reportWindowStart: reportLevelDateWindow.start }
  );

  let lookAheadData: ReportDataResponse = withReportMeta(
    LOOK_AHEAD_REPORT_NAME,
    { report: lookAheadReport, sections: lookAheadSections },
    reportLevelDateWindow
  );

  lookAheadData = applyLookAheadFamilyReportOpenables(
    LOOK_AHEAD_REPORT_NAME,
    lookAheadData,
    openableIds
  );

  const result: LookAheadBundleReportDataResponse = {
    lookAhead: lookAheadData,
  };

  if (execReport?.config) {
    const execDateWindow = resolveReportActivityDateWindow({
      reportName: EXEC_LOOK_AHEAD_REPORT_NAME,
      startDateFrom: query.startDateFrom,
      startDateTo: query.startDateTo,
    });
    const execSections = partitionActivitiesIntoReportSections(
      execReport,
      activities,
      { reportWindowStart: execDateWindow.start }
    );
    let execData: ReportDataResponse = withReportMeta(
      EXEC_LOOK_AHEAD_REPORT_NAME,
      { report: execReport, sections: execSections },
      execDateWindow
    );
    execData = applyLookAheadFamilyReportOpenables(
      EXEC_LOOK_AHEAD_REPORT_NAME,
      execData,
      openableIds
    );
    result.exec = execData;
  }

  return result;
}

export function canIncludeExecLookAheadSlice(
  permissions: string[] | undefined
): boolean {
  const perms = permissions ?? [];
  return perms.includes(PERMISSIONS.LOOK_AHEAD.EXEC_VIEW);
}

export function isLookAheadFamilyReportNameForDelegate(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return (LOOK_AHEAD_SOURCE_REPORT_NAMES as readonly string[]).includes(
    normalized
  );
}
