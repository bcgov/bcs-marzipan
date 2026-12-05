import {
  activityFilterStateToQueryParams,
  hasBoundedScheduledDateFilter,
  type ActivityFilterState,
} from '@corpcal/shared';
import type { ReportDataRequestParams } from '@/api/reportsApi';
import {
  applyPreferencesToSearchParams,
  type ActivityTablePreferences,
} from '@/lib/activityTablePreferencesParams';
import { buildDefaultFilterDateRangeForReport } from '@/lib/report-preferences-defaults';
import { stableSerializeReportQueryParams } from '@/lib/report-query-params';

/** Opens the activity-list report dialog when present on `/`. Not an activity-table preference param. */
export const URL_PARAM_ACTIVITY_LIST_REPORT = 'report';

export const ACTIVITY_LIST_REPORT_NAMES = [
  'planning',
  'thirty-sixty-ninety',
  'custom',
] as const;

export type ActivityListReportName =
  (typeof ACTIVITY_LIST_REPORT_NAMES)[number];

export function isActivityListReportName(
  value: string | null | undefined
): value is ActivityListReportName {
  if (!value) return false;
  return (ACTIVITY_LIST_REPORT_NAMES as readonly string[]).includes(value);
}

export function getReportExportConfig(reportType: string): {
  label: string;
  format: 'pdf' | 'xlsx';
} {
  if (reportType === 'custom') {
    return { label: 'Export XLSX', format: 'xlsx' };
  }
  return { label: 'Export PDF', format: 'pdf' };
}

export type ActivityListReportStatusArchiveIds = {
  completedStatusId?: number;
  deletedStatusId?: number;
};

export function buildActivityListReportFetchParams(
  preferences: Pick<ActivityTablePreferences, 'filterState'>,
  statusArchiveIds: ActivityListReportStatusArchiveIds,
  canViewDeleted: boolean
): ReportDataRequestParams {
  return activityFilterStateToQueryParams(
    { filterState: preferences.filterState },
    statusArchiveIds,
    canViewDeleted
  );
}

export function activityListReportFetchParamsKey(
  params: ReportDataRequestParams
): string {
  return stableSerializeReportQueryParams(params);
}

/**
 * Ensures the report dialog always has a bounded scheduled window for fetch/export
 * when the list (or saved filter) did not supply calendar start/end bounds.
 */
export function applyReportDefaultDateRangeIfUnbounded(
  filterState: ActivityFilterState,
  reportName: string
): ActivityFilterState {
  if (hasBoundedScheduledDateFilter(filterState.dateRange)) {
    return filterState;
  }
  return {
    ...filterState,
    dateRange: buildDefaultFilterDateRangeForReport(reportName),
    dateConfirmedFilter: 'any',
    timeConfirmedFilter: 'any',
  };
}

/**
 * Snapshot list preferences into ephemeral dialog state. Seeds report default
 * dates when the list has no bounded scheduled date filter.
 */
export function snapshotPreferencesForReportDialog(
  listPrefs: ActivityTablePreferences,
  reportName: string
): ActivityTablePreferences {
  const snapshot = structuredClone(listPrefs);
  snapshot.filterState = applyReportDefaultDateRangeIfUnbounded(
    snapshot.filterState,
    reportName
  );
  return snapshot;
}

/** Writes list preference params and removes the report dialog query param in one step. */
export function applyActivityListPreferencesClosingReport(
  prev: URLSearchParams,
  prefs: ActivityTablePreferences
): URLSearchParams {
  const next = applyPreferencesToSearchParams(prev, prefs);
  next.delete(URL_PARAM_ACTIVITY_LIST_REPORT);
  return next;
}
