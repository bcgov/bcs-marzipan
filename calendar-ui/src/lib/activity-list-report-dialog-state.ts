import {
  hasBoundedScheduledDateFilter,
  type ActivityFilterState,
  type ActivityStatusArchiveIds,
} from '@corpcal/shared';
import type { ActivityTableActiveSavedFilter } from '@/components/activity/ActivityTable';
import type { ActivityFilterSummaryContext } from '@/lib/activity-filter-summary';
import { buildActivityTableFilterSummaryDetails } from '@/lib/activity-table-summary-bar-state';
import type { ActivityTablePreferences } from '@/lib/activityTablePreferencesParams';

export function buildActivityListReportFilterSummary(options: {
  filterState: ActivityFilterState;
  searchKeyword: string;
  filterSummaryContext: ActivityFilterSummaryContext;
  statusArchiveIds?: ActivityStatusArchiveIds;
}) {
  return buildActivityTableFilterSummaryDetails({
    ...options,
    omitScheduledDateSummary: true,
  });
}

export function activityListReportFilterBadgeCount(
  appliedFilterTypeLabels: string[],
  searchKeyword: string
): number {
  return appliedFilterTypeLabels.length + (searchKeyword.trim() !== '' ? 1 : 0);
}

export type ReportDialogCommitPayload = {
  preferences: Pick<ActivityTablePreferences, 'filterState' | 'searchKeyword'>;
  activeSavedFilter: ActivityTableActiveSavedFilter | null;
};

export function buildReportDialogCommitPayload(input: {
  openListPreferences: ActivityTablePreferences;
  ephemeralPreferences: ActivityTablePreferences;
  dateTouchedInTitle: boolean;
  openActiveSavedFilter: ActivityTableActiveSavedFilter | null;
  activeSavedFilter: ActivityTableActiveSavedFilter | null;
}): ReportDialogCommitPayload {
  const listHadActiveDate = hasBoundedScheduledDateFilter(
    input.openListPreferences.filterState.dateRange
  );
  const savedFilterSelectionChanged =
    (input.openActiveSavedFilter?.id ?? null) !==
    (input.activeSavedFilter?.id ?? null);
  const shouldPersistEphemeralDate =
    listHadActiveDate ||
    input.dateTouchedInTitle ||
    savedFilterSelectionChanged;

  let filterState = input.ephemeralPreferences.filterState;
  if (!shouldPersistEphemeralDate) {
    const openFs = input.openListPreferences.filterState;
    filterState = {
      ...filterState,
      dateRange: { ...openFs.dateRange },
      dateConfirmedFilter: openFs.dateConfirmedFilter,
      timeConfirmedFilter: openFs.timeConfirmedFilter,
    };
  }

  return {
    preferences: {
      filterState,
      searchKeyword: input.ephemeralPreferences.searchKeyword,
    },
    activeSavedFilter: input.activeSavedFilter,
  };
}

function stableFilterStateKey(filterState: ActivityFilterState): string {
  return JSON.stringify(filterState);
}

export function isReportDialogDirty(input: {
  openListPreferences: ActivityTablePreferences;
  openActiveSavedFilter: ActivityTableActiveSavedFilter | null;
  dateTouchedInTitle: boolean;
  ephemeralPreferences: ActivityTablePreferences;
  activeSavedFilter: ActivityTableActiveSavedFilter | null;
}): boolean {
  const commit = buildReportDialogCommitPayload({
    openListPreferences: input.openListPreferences,
    ephemeralPreferences: input.ephemeralPreferences,
    dateTouchedInTitle: input.dateTouchedInTitle,
    openActiveSavedFilter: input.openActiveSavedFilter,
    activeSavedFilter: input.activeSavedFilter,
  });

  const open = input.openListPreferences;
  const next = commit.preferences;

  if (open.searchKeyword !== next.searchKeyword) return true;
  if (
    stableFilterStateKey(open.filterState) !==
    stableFilterStateKey(next.filterState)
  ) {
    return true;
  }

  const openId = input.openActiveSavedFilter?.id ?? null;
  const nextId = commit.activeSavedFilter?.id ?? null;
  if (openId !== nextId) return true;

  return false;
}
