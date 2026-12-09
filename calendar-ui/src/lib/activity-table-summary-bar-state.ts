import {
  isImplicitCompletedWidenActive,
  type ActivityFilterState,
  type ActivityStatusArchiveIds,
} from '@corpcal/shared';
import { hasAnyActivityTableFilterActive } from '@/components/activity/ActivityTable/ActivityTableFilters';
import type { TableSummaryFilterDetailLine } from '@/components/table/TableSummaryBar';
import {
  buildActivityFilterSummaryLinesForDetailPopover,
  getAppliedActivityFilterTypeLabels,
  type ActivityFilterSummaryContext,
} from '@/lib/activity-filter-summary';

const SCHEDULED_DATE_SUMMARY_LABELS = new Set([
  'Date',
  'Date status',
  'Time status',
]);

function omitScheduledDateFromFilterSummary<T extends { label: string }>(
  items: T[]
): T[] {
  return items.filter((item) => !SCHEDULED_DATE_SUMMARY_LABELS.has(item.label));
}

export function buildActivityTableFilterSummaryDetails(options: {
  filterState: ActivityFilterState;
  searchKeyword: string;
  filterSummaryContext: ActivityFilterSummaryContext;
  statusArchiveIds?: ActivityStatusArchiveIds;
  /** When true, omit scheduled date range and date/time confirmed from summary UI. */
  omitScheduledDateSummary?: boolean;
}): {
  appliedFilterTypeLabels: string[];
  filterDetailLines: TableSummaryFilterDetailLine[];
  hasActiveCriteria: boolean;
} {
  const appliedFilterTypeLabels = getAppliedActivityFilterTypeLabels(
    options.filterState,
    options.searchKeyword,
    options.filterSummaryContext
  );

  const hasActiveCriteria =
    hasAnyActivityTableFilterActive(options.filterState) ||
    options.searchKeyword.trim() !== '';

  const filterDetailLines = hasActiveCriteria
    ? buildActivityFilterSummaryLinesForDetailPopover(
        options.filterState,
        options.searchKeyword,
        options.filterSummaryContext
      )
    : [];

  if (
    options.statusArchiveIds != null &&
    isImplicitCompletedWidenActive(
      options.filterState,
      options.statusArchiveIds
    )
  ) {
    filterDetailLines.push({
      label: 'Completed',
      value: 'Included for this date range',
    });
  }

  if (options.omitScheduledDateSummary) {
    const labels = omitScheduledDateFromFilterSummary(
      appliedFilterTypeLabels.map((label) => ({ label }))
    ).map((item) => item.label);
    const lines = omitScheduledDateFromFilterSummary(filterDetailLines);
    const reportHasActiveCriteria =
      labels.length > 0 || options.searchKeyword.trim() !== '';
    return {
      appliedFilterTypeLabels: labels,
      filterDetailLines: lines,
      hasActiveCriteria: reportHasActiveCriteria,
    };
  }

  return {
    appliedFilterTypeLabels,
    filterDetailLines,
    hasActiveCriteria,
  };
}
