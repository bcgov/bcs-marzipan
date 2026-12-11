import type { ReportResponse } from '@corpcal/shared/api/types';
import {
  LOOK_AHEAD_REPORT_NAME,
  LOOK_AHEAD_SOURCE_REPORT_NAMES,
} from '@corpcal/shared/reports/look-ahead';
import { getEffectiveReportFields } from '@corpcal/shared/reports/reportTypeConfig';
import type { FilterActivitiesQueryParams } from '@corpcal/shared/schemas';

/** Merge user query filters without overriding a clamped report-level date window. */
export function assignQueryActivityFiltersWithoutDateBounds(
  filters: FilterActivitiesQueryParams,
  queryActivityFilters: FilterActivitiesQueryParams
): void {
  const {
    startDateFrom: _startDateFrom,
    startDateTo: _startDateTo,
    ...withoutDates
  } = queryActivityFilters;
  Object.assign(filters, withoutDates);
}

export function applyScheduledDateWindowToFilters(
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

/**
 * Look Ahead family activity queries: require a primary section or the long-term
 * outlook flag, plus an optional `lookAheadSection` key allow-list.
 *
 * SQL inclusion ORs `isLongTermOutlook` so activities flagged long-term without
 * a primary section still load for the long-term report section partitioner.
 */
export function applyLookAheadReportInclusionFilters(
  filters: FilterActivitiesQueryParams,
  allowedLookAheadSectionKeys: string[] | undefined,
  scope: 'family' | { reportName: string }
): void {
  if (scope !== 'family') {
    if (
      !(LOOK_AHEAD_SOURCE_REPORT_NAMES as readonly string[]).includes(
        scope.reportName
      )
    ) {
      return;
    }
  }
  filters.requireAssignedLookAheadSection = true;
  if (
    allowedLookAheadSectionKeys != null &&
    allowedLookAheadSectionKeys.length > 0
  ) {
    filters.allowedLookAheadSectionKeys = allowedLookAheadSectionKeys;
  }
}

/** Corporate look-ahead responses omit title/summary at hydration (server redacts on output). */
export function hydrationFieldsForLookAheadFamilyReport(
  report: ReportResponse
): readonly string[] {
  const fields = getEffectiveReportFields(report);
  if (report.name === LOOK_AHEAD_REPORT_NAME) {
    return fields.filter((key) => key !== 'title' && key !== 'summary');
  }
  return fields;
}

export function unionHydrationFieldsForReports(
  reports: ReportResponse[]
): readonly string[] {
  const keys = new Set<string>();
  for (const report of reports) {
    for (const key of hydrationFieldsForLookAheadFamilyReport(report)) {
      keys.add(key);
    }
  }
  return [...keys];
}
