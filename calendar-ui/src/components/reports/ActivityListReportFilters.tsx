import { SlidersHorizontal } from 'lucide-react';
import { useCallback, useMemo } from 'react';

import type { ActivityFilterState } from '@corpcal/shared';
import { ActivityTableFilters } from '@/components/activity/ActivityTable/ActivityTableFilters';
import { FilterSection } from '@/components/table/FilterSection';
import {
  TableContentSummary,
  TableFilterSummary,
} from '@/components/table/TableSummaryBar';
import { Button } from '@/components/ui/button';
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
import { cn } from '@/lib/utils';

const FILTER_TOGGLE_TRAILING_RESERVE_PX = 118;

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
    filterSummary.appliedFilterTypeLabels,
    searchKeyword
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

  const showFilterSummary =
    filterSummary.hasActiveCriteria ||
    (appliedSavedFilterName != null && appliedSavedFilterName.length > 0) ||
    supplementalAppliedFilterTypeLabels.length > 0;

  const showSummaryRow = showFilterSummary || activityCount != null;

  const filterToggleLabel = filtersExpanded ? 'Hide filters' : 'Filter';

  const filterToggleButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn(
        'text-muted-foreground h-9 shrink-0 gap-2 px-2',
        !filtersExpanded && 'w-fit'
      )}
      aria-expanded={filtersExpanded}
      aria-label={filterToggleLabel}
      onClick={() => onFiltersExpandedChange(!filtersExpanded)}
    >
      <SlidersHorizontal className="h-4 w-4" />
      {filterToggleLabel}
      {badgeCount > 0 ? (
        <span className="bg-primary text-primary-foreground rounded-full px-1.5 text-xs">
          {badgeCount}
        </span>
      ) : null}
    </Button>
  );

  return (
    <FilterSection>
      <div className="flex min-w-0 items-center gap-2">
        {filtersExpanded ? (
          <div className="min-w-0 flex-1">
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
              trailingContent={filterToggleButton}
              reservedWidthForTrailing={FILTER_TOGGLE_TRAILING_RESERVE_PX}
            />
          </div>
        ) : (
          <div className="min-w-0 flex-1">{filterToggleButton}</div>
        )}
      </div>

      {showSummaryRow ? (
        <div className="flex min-h-6 min-w-0 items-center justify-between gap-3">
          {showFilterSummary ? (
            <TableFilterSummary
              appliedSavedFilterName={appliedSavedFilterName}
              appliedFilterTypeLabels={filterSummary.appliedFilterTypeLabels}
              supplementalAppliedFilterTypeLabels={
                supplementalAppliedFilterTypeLabels
              }
              filterDetailLines={filterDetailLinesWithView}
              onClearFilters={hasClearableFilters ? handleResetAll : undefined}
              className="min-w-0 flex-1"
            />
          ) : (
            <div className="min-w-0 flex-1" aria-hidden="true" />
          )}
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
      ) : null}
    </FilterSection>
  );
}
