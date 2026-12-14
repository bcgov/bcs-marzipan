import {
  ACTIVITY_FILTER_ARRAY_STATE_KEYS,
  type ActivityFilterState,
} from '../activity-filter-state';
import {
  isBoundedCalendarDateRangeActive,
  isCommitableActivityListDateRange,
} from './activity-filter-date';

/**
 * True when `filterState` contains any filter criteria.
 *
 * This is purely value-based: it reflects what the user has chosen, not which
 * controls are visible. Used to drive "Clear filters" and summary affordances.
 */
export function hasActivityFilterCriteria(
  filterState: ActivityFilterState
): boolean {
  const dateRangeActive = isCommitableActivityListDateRange(
    filterState.dateRange
  );

  return (
    dateRangeActive ||
    filterState.dateConfirmedFilter !== 'any' ||
    filterState.timeConfirmedFilter !== 'any' ||
    isBoundedCalendarDateRangeActive(filterState.createdDateRange) ||
    isBoundedCalendarDateRangeActive(filterState.lastUpdatedDateRange) ||
    ACTIVITY_FILTER_ARRAY_STATE_KEYS.some((key) => filterState[key].length > 0)
  );
}
