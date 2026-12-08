import {
  DEFAULT_ACTIVITY_FILTER_STATE,
  isCommitableActivityListDateRange,
  isDateRangeActive,
  type DateRangeValue,
} from '@corpcal/shared';

/** Drops partial activity-list date ranges; keeps valid committed shapes including `noStartDate`. */
export function normalizeActivityListDateRange(
  dateRange: DateRangeValue
): DateRangeValue {
  if (isCommitableActivityListDateRange(dateRange)) {
    return dateRange;
  }
  return DEFAULT_ACTIVITY_FILTER_STATE.dateRange;
}

function dateRangeValuesEqual(a: DateRangeValue, b: DateRangeValue): boolean {
  return (
    a.startDate === b.startDate &&
    a.endDate === b.endDate &&
    a.noStartDate === b.noStartDate &&
    a.noEndDate === b.noEndDate
  );
}

/**
 * Whether a draft scheduled range should be written to committed filter state
 * (auto-commit or popover close). Includes cleared filters and commitable ranges.
 */
export function isApplicableActivityListDateRangeCommit(
  draft: DateRangeValue,
  committed: DateRangeValue
): boolean {
  if (dateRangeValuesEqual(draft, committed)) {
    return false;
  }
  if (isCommitableActivityListDateRange(draft)) {
    return true;
  }
  return !isDateRangeActive(draft);
}
