import { NotFoundException } from '@nestjs/common';

import { PERMISSIONS, resolveReportHydrationProfile } from '@corpcal/shared';
import type {
  LookAheadFamilyReportDataResponse,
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
import { getEffectiveReportFields } from '@corpcal/shared/reports/reportTypeConfig';
import {
  reportDataQueryToActivityFindAllFilters,
  type FilterActivitiesQueryParams,
  type ReportDataQueryParams,
} from '@corpcal/shared/schemas';

import { ActivitiesService } from '../activities/services/activities.service';
import type { RequestContext as RequestContextType } from '../policy/dto/user-context.dto';
import { finalizeLookAheadFamilyReportData } from './finalize-look-ahead-report-data';
import { partitionActivitiesIntoReportSections } from './partition-activities-into-report-sections';
import { filterActivityResponsesBySearchKeyword } from './report-activity-search';
import { withReportMeta } from './report-data-meta';

export type LookAheadFamilyReportLoaderDeps = {
  findReportByName: (name: string) => Promise<ReportResponse | null>;
  activitiesService: ActivitiesService;
};

function hydrationFieldsForReport(report: ReportResponse): readonly string[] {
  const fields = getEffectiveReportFields(report);
  if (report.name === LOOK_AHEAD_REPORT_NAME) {
    return fields.filter((key) => key !== 'title' && key !== 'summary');
  }
  return fields;
}

function unionHydrationFields(reports: ReportResponse[]): readonly string[] {
  const keys = new Set<string>();
  for (const report of reports) {
    for (const key of hydrationFieldsForReport(report)) {
      keys.add(key);
    }
  }
  return [...keys];
}

function applyLookAheadReportInclusionFilters(
  filters: FilterActivitiesQueryParams,
  allowedLookAheadSectionKeys: string[]
): void {
  filters.requireAssignedLookAheadSection = true;
  if (allowedLookAheadSectionKeys.length > 0) {
    filters.allowedLookAheadSectionKeys = allowedLookAheadSectionKeys;
  }
}

function applyScheduledDateWindowToFilters(
  filters: FilterActivitiesQueryParams,
  start: string | undefined,
  end: string | undefined
): void {
  if (start) {
    filters.startDateFrom = start;
  }
  if (end) {
    filters.startDateTo = end;
  }
  if (start ?? end) {
    filters.scheduledDateRangeOverlaps = true;
  }
}

export async function buildLookAheadFamilyReportData(
  deps: LookAheadFamilyReportLoaderDeps,
  query: ReportDataQueryParams,
  ctx: RequestContextType,
  options: {
    includeExec: boolean;
  }
): Promise<LookAheadFamilyReportDataResponse> {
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
  Object.assign(filters, queryActivityFilters);
  applyLookAheadReportInclusionFilters(filters, allowedLookAheadSectionKeys);

  const effectiveFields = unionHydrationFields(familyReports);
  const profile = resolveReportHydrationProfile({
    effectiveFields,
    query,
  });

  let activities = await deps.activitiesService.findAll(filters, ctx, {
    profile,
    outputShape: 'list',
    publicationScope: true,
  });
  activities = filterActivityResponsesBySearchKeyword(activities, search);

  const lookAheadSections = partitionActivitiesIntoReportSections(
    lookAheadReport,
    activities
  );

  let lookAheadData: ReportDataResponse = withReportMeta(
    LOOK_AHEAD_REPORT_NAME,
    { report: lookAheadReport, sections: lookAheadSections },
    reportLevelDateWindow
  );

  lookAheadData = await finalizeLookAheadFamilyReportData(
    deps.activitiesService,
    LOOK_AHEAD_REPORT_NAME,
    lookAheadData,
    ctx
  );

  const result: LookAheadFamilyReportDataResponse = {
    lookAhead: lookAheadData,
  };

  if (execReport?.config) {
    const execSections = partitionActivitiesIntoReportSections(
      execReport,
      activities
    );
    let execData: ReportDataResponse = withReportMeta(
      EXEC_LOOK_AHEAD_REPORT_NAME,
      { report: execReport, sections: execSections },
      resolveReportActivityDateWindow({
        reportName: EXEC_LOOK_AHEAD_REPORT_NAME,
        startDateFrom: query.startDateFrom,
        startDateTo: query.startDateTo,
      })
    );
    execData = await finalizeLookAheadFamilyReportData(
      deps.activitiesService,
      EXEC_LOOK_AHEAD_REPORT_NAME,
      execData,
      ctx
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
