import { SlidersHorizontal } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';

import {
  DEFAULT_ACTIVITY_FILTER_STATE,
  hasActivityFilterCriteria,
  type ActivityFilterState,
} from '@corpcal/shared';
import type { SavedFilterResponse } from '@corpcal/shared/schemas';
import { ActivityTableFilters } from '@/components/activity/ActivityTable/ActivityTableFilters';
import { FilterSection } from '@/components/table/FilterSection';
import { TableFilterSummary } from '@/components/table/TableSummaryBar';
import { Button } from '@/components/ui/button';
import { useActivityTableFilterLookups } from '@/hooks/useActivityTableFilterLookups';
import type { UseSavedFiltersReturn } from '@/hooks/useSavedFilters';
import { getAppliedActivityFilterTypeLabels } from '@/lib/activity-filter-summary';
import type { OnApplySavedFilterRow } from '@/lib/savedFilterApply';
import { cn } from '@/lib/utils';

/** Space for Hide filters / Filter toggle beside Saved filters (resize measurement). */
const FILTER_TOGGLE_TRAILING_RESERVE_PX = 118;

export interface LookAheadCuratedFiltersProps {
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  searchKeyword: string;
  onSearchKeywordChange: (value: string) => void;
  filterState: ActivityFilterState;
  onFilterStateChange: (next: ActivityFilterState) => void;
  onResetCuratedFilters: () => void;
  /** Right-aligned controls on the filter row (e.g. print width). */
  trailingContent?: ReactNode;
  /** Right-aligned controls on the summary row (e.g. refreshed label, exec toggle). */
  summaryTrailing?: ReactNode;
  savedFilters?: UseSavedFiltersReturn;
  onApplySavedFilter?: OnApplySavedFilterRow;
  activeSavedFilterId?: number | null;
  parseSavedFilterForDraft?: (savedFilter: SavedFilterResponse) => {
    filterState: ActivityFilterState;
    searchKeyword: string;
  };
  appliedSavedFilterName?: string | null;
}

function lookAheadPanelFiltersActive(
  filterState: ActivityFilterState,
  searchKeyword: string
): boolean {
  const withoutScheduledDate: ActivityFilterState = {
    ...filterState,
    dateRange: { ...DEFAULT_ACTIVITY_FILTER_STATE.dateRange },
    dateConfirmedFilter: 'any',
    timeConfirmedFilter: 'any',
  };
  return (
    searchKeyword.trim().length > 0 ||
    hasActivityFilterCriteria(withoutScheduledDate)
  );
}

export function LookAheadCuratedFilters({
  expanded,
  onExpandedChange,
  searchKeyword,
  onSearchKeywordChange,
  filterState,
  onFilterStateChange,
  onResetCuratedFilters,
  trailingContent,
  summaryTrailing,
  savedFilters,
  onApplySavedFilter,
  activeSavedFilterId,
  parseSavedFilterForDraft,
  appliedSavedFilterName,
}: LookAheadCuratedFiltersProps) {
  const {
    filterSummaryContext,
    statusOptions,
    categoryOptions,
    tagOptions,
    leadTeamOptions,
    leadOrganizationOptions,
    commsContactOptions,
    eventPlannerOptions,
    translationOptions,
    translationStatusOptions,
  } = useActivityTableFilterLookups(false);

  const panelFiltersActive = lookAheadPanelFiltersActive(
    filterState,
    searchKeyword
  );

  const appliedFilterTypeLabels = useMemo(() => {
    const labels = getAppliedActivityFilterTypeLabels(
      filterState,
      searchKeyword,
      filterSummaryContext
    );
    return labels.filter((label) => label !== 'Date');
  }, [filterState, searchKeyword, filterSummaryContext]);

  const activeCount = appliedFilterTypeLabels.length;

  const filterToggleLabel = expanded ? 'Hide filters' : 'Filter';

  const filterToggleButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn(
        'text-muted-foreground h-9 shrink-0 gap-2 px-2',
        !expanded && 'w-fit'
      )}
      aria-expanded={expanded}
      aria-label={filterToggleLabel}
      onClick={() => onExpandedChange(!expanded)}
    >
      <SlidersHorizontal className="h-4 w-4" />
      {filterToggleLabel}
      {activeCount > 0 ? (
        <span className="bg-primary text-primary-foreground rounded-full px-1.5 text-xs">
          {activeCount}
        </span>
      ) : null}
    </Button>
  );

  const showSummaryRow =
    summaryTrailing != null ||
    panelFiltersActive ||
    (appliedSavedFilterName != null && appliedSavedFilterName.length > 0);

  return (
    <FilterSection className="mb-0">
      <div className="flex min-w-0 items-center gap-2">
        {expanded ? (
          <div className="min-w-0 flex-1">
            <ActivityTableFilters
              filterState={filterState}
              onFilterStateChange={onFilterStateChange}
              searchKeyword={searchKeyword}
              onSearchKeywordChange={onSearchKeywordChange}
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
              onApplySavedFilter={onApplySavedFilter}
              activeSavedFilterId={activeSavedFilterId}
              parseSavedFilterForDraft={parseSavedFilterForDraft}
              onResetAll={
                panelFiltersActive ? onResetCuratedFilters : undefined
              }
              hasClearableFilters={panelFiltersActive}
              includeScheduledDateFilter={false}
              trailingContent={filterToggleButton}
              reservedWidthForTrailing={FILTER_TOGGLE_TRAILING_RESERVE_PX}
            />
          </div>
        ) : (
          <div className="min-w-0 flex-1">{filterToggleButton}</div>
        )}
        {trailingContent ? (
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {trailingContent}
          </div>
        ) : null}
      </div>

      {showSummaryRow ? (
        <div className="flex min-h-6 min-w-0 items-center justify-between gap-3">
          <TableFilterSummary
            appliedSavedFilterName={appliedSavedFilterName}
            appliedFilterTypeLabels={appliedFilterTypeLabels}
            onClearFilters={
              panelFiltersActive ? onResetCuratedFilters : undefined
            }
            className="min-w-0 flex-1"
          />
          {summaryTrailing ? (
            <div className="ml-auto flex shrink-0 items-center gap-3">
              {summaryTrailing}
            </div>
          ) : null}
        </div>
      ) : null}
    </FilterSection>
  );
}
