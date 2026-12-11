import { useCallback, useMemo } from 'react';

import type { ActivityFilterState } from '@corpcal/shared';
import { ActivityTableFilters } from '@/components/activity/ActivityTable/ActivityTableFilters';
import { FilterSection } from '@/components/table/FilterSection';
import {
  TableContentSummary,
  TableFilterSummary,
} from '@/components/table/TableSummaryBar';
import { useActivityTableFilterLookups } from '@/hooks/useActivityTableFilterLookups';
import type { UseSavedFiltersReturn } from '@/hooks/useSavedFilters';
import type { ActivityListScopeContextLine } from '@/lib/activity-list-effective-scope';
import {
  activityListReportFilterBadgeCount,
  buildActivityListReportFilterSummary,
} from '@/lib/activity-list-report-dialog-state';
import {
  buildReportClearFilterState,
  hasReportClearableFiltersActive,
} from '@/lib/report-filter-state';
import type { OnApplySavedFilterRow } from '@/lib/savedFilterApply';

export interface ActivityListReportFiltersProps {
  reportName: string;
  canViewDeleted: boolean;
  filtersExpanded: boolean;
  onFiltersExpandedChange: (expanded: boolean) => void;
  filterState: ActivityFilterState;
  onFilterStateChange: (next: ActivityFilterState) => void;
  searchKeyword: string;
  onSearchKeywordChange: (value: string) => void;
  onClearActiveSavedFilter: () => void;
  savedFilters: UseSavedFiltersReturn;
  onApplySavedFilter?: OnApplySavedFilterRow;
  activeSavedFilterId?: number | null;
  appliedSavedFilterName?: string | null;
  tabContextLines?: ActivityListScopeContextLine[];
  activityCount?: number;
}

export function ActivityListReportFilters({
  reportName,
  canViewDeleted,
  filtersExpanded,
  onFiltersExpandedChange,
  filterState,
  onFilterStateChange,
  searchKeyword,
  onSearchKeywordChange,
  onClearActiveSavedFilter,
  savedFilters,
  onApplySavedFilter,
  activeSavedFilterId,
  appliedSavedFilterName,
  tabContextLines = [],
  activityCount,
}: ActivityListReportFiltersProps) {
  const {
    filterSummaryContext,
    statusArchiveIds,
    statusOptions,
    tagOptions,
    categoryOptions,
    leadTeamOptions,
    leadOrganizationOptions,
    commsContactOptions,
    eventPlannerOptions,
    translationOptions,
    translationStatusOptions,
  } = useActivityTableFilterLookups(canViewDeleted);

  const filterSummary = useMemo(
    () =>
      buildActivityListReportFilterSummary({
        filterState,
        searchKeyword,
        filterSummaryContext,
        statusArchiveIds,
      }),
    [filterState, searchKeyword, filterSummaryContext, statusArchiveIds]
  );

  const viewTabContextLine = useMemo(
    () => tabContextLines.find((line) => line.label === 'View'),
    [tabContextLines]
  );

  const supplementalAppliedFilterTypeLabels = useMemo(
    () => (viewTabContextLine ? ['View'] : []),
    [viewTabContextLine]
  );

  const filterDetailLinesWithView = useMemo(() => {
    if (!viewTabContextLine) {
      return filterSummary.filterDetailLines;
    }
    if (filterSummary.filterDetailLines.some((line) => line.label === 'View')) {
      return filterSummary.filterDetailLines;
    }
    return [viewTabContextLine, ...filterSummary.filterDetailLines];
  }, [filterSummary.filterDetailLines, viewTabContextLine]);

  const badgeCount = activityListReportFilterBadgeCount(
    filterSummary.appliedFilterTypeLabels
  );

  const hasClearableFilters = hasReportClearableFiltersActive(
    filterState,
    reportName,
    searchKeyword,
    { includeSearchKeyword: true }
  );

  const handleResetAll = useCallback(() => {
    onClearActiveSavedFilter();
    onSearchKeywordChange('');
    onFilterStateChange(buildReportClearFilterState(reportName));
  }, [
    onClearActiveSavedFilter,
    onFilterStateChange,
    onSearchKeywordChange,
    reportName,
  ]);

  const filterExpandedToggle = useMemo(
    () => ({
      expanded: filtersExpanded,
      onExpandedChange: onFiltersExpandedChange,
      badgeCount,
    }),
    [badgeCount, filtersExpanded, onFiltersExpandedChange]
  );

  return (
    <FilterSection>
      {filtersExpanded ? (
        <div className="min-w-0">
          <ActivityTableFilters
            filterState={filterState}
            onFilterStateChange={onFilterStateChange}
            searchKeyword={searchKeyword}
            onSearchKeywordChange={(value) => {
              onClearActiveSavedFilter();
              onSearchKeywordChange(value);
            }}
            categoryOptions={categoryOptions}
            statusOptions={statusOptions}
            tagOptions={tagOptions}
            leadTeamOptions={leadTeamOptions}
            leadOrganizationOptions={leadOrganizationOptions}
            commsContactOptions={commsContactOptions}
            eventPlannerOptions={eventPlannerOptions}
            translationStatusOptions={translationStatusOptions}
            translationOptions={translationOptions}
            savedFilters={savedFilters}
            activeSavedFilterId={activeSavedFilterId}
            onApplySavedFilter={
              onApplySavedFilter
                ? (nextFilterState, nextSearchKeyword, appliedFrom) => {
                    onApplySavedFilter(
                      nextFilterState,
                      nextSearchKeyword,
                      appliedFrom
                    );
                  }
                : undefined
            }
            onResetAll={hasClearableFilters ? handleResetAll : undefined}
            hasClearableFilters={hasClearableFilters}
            includeScheduledDateFilter={false}
          />
        </div>
      ) : null}

      <div className="flex min-h-6 min-w-0 items-center justify-between gap-3">
        <TableFilterSummary
          appliedSavedFilterName={appliedSavedFilterName}
          appliedFilterTypeLabels={filterSummary.appliedFilterTypeLabels}
          supplementalAppliedFilterTypeLabels={
            supplementalAppliedFilterTypeLabels
          }
          filterDetailLines={filterDetailLinesWithView}
          onClearFilters={hasClearableFilters ? handleResetAll : undefined}
          filterExpandedToggle={filterExpandedToggle}
          className="min-w-0 flex-1"
        />
        {activityCount != null ? (
          <TableContentSummary
            inline
            omitShowingPrefix
            count={activityCount}
            singularLabel="activity"
            pluralLabel="activities"
          />
        ) : null}
      </div>
    </FilterSection>
  );
}
