import type { ActivityFilterState } from '../activity-filter-state';
import type { FilterActivitiesQueryParams } from '../schemas/query-params.schema';
import { isBoundedCalendarDateRangeActive } from './activity-filter-date';

/**
 * True when panel or query filters use dimensions legacy import rows cannot satisfy.
 * Legacy rows are excluded from unified list counts and pages (not merely hidden client-side).
 */
export function filterStateExcludesLegacyRows(
  filterState: ActivityFilterState
): boolean {
  if (filterState.categoryIds.length > 0) return true;
  if (filterState.tagIds.length > 0) return true;
  if (filterState.leadTeamIds.length > 0) return true;
  if (filterState.leadOrganizationIds.length > 0) return true;
  if (filterState.commsContactLeadUserIds.length > 0) return true;
  if (filterState.eventPlannerLeadIds.length > 0) return true;
  if (filterState.translationRequiredStatusIds.length > 0) return true;
  if (filterState.translationLanguageIds.length > 0) return true;
  if (filterState.lookAheadStatusValues.length > 0) return true;
  if (filterState.lookAheadSectionValues.length > 0) return true;
  if (
    filterState.dateConfirmedFilter !== 'any' ||
    filterState.timeConfirmedFilter !== 'any'
  ) {
    return true;
  }
  if (isBoundedCalendarDateRangeActive(filterState.createdDateRange)) {
    return true;
  }
  if (isBoundedCalendarDateRangeActive(filterState.lastUpdatedDateRange)) {
    return true;
  }
  return false;
}

/** Same rules as {@link filterStateExcludesLegacyRows} for serialized list query params. */
export function activityListQueryExcludesLegacyRows(
  query: Partial<FilterActivitiesQueryParams>
): boolean {
  if (query.activityIds != null) return true;
  if (query.categoryIds != null && query.categoryIds.length > 0) return true;
  if (query.tagIds != null && query.tagIds.length > 0) return true;
  if (query.leadTeamIds != null && query.leadTeamIds.length > 0) return true;
  if (
    (query.leadOrganizationIds != null &&
      query.leadOrganizationIds.length > 0) ||
    query.leadOrganizationIncludesOther === true
  ) {
    return true;
  }
  if (
    query.commsContactLeadUserIds != null &&
    query.commsContactLeadUserIds.length > 0
  ) {
    return true;
  }
  if (
    query.eventPlannerLeadIds != null &&
    query.eventPlannerLeadIds.length > 0
  ) {
    return true;
  }
  if (query.sharedWithTeamIds != null && query.sharedWithTeamIds.length > 0) {
    return true;
  }
  if (
    query.flagAssigneeUserIds != null &&
    query.flagAssigneeUserIds.length > 0
  ) {
    return true;
  }
  if (
    query.translationRequiredStatusIds != null &&
    query.translationRequiredStatusIds.length > 0
  ) {
    return true;
  }
  if (
    query.translationLanguageIds != null &&
    query.translationLanguageIds.length > 0
  ) {
    return true;
  }
  if (
    query.lookAheadStatusValues != null &&
    query.lookAheadStatusValues.length > 0
  ) {
    return true;
  }
  if (
    query.lookAheadSectionValues != null &&
    query.lookAheadSectionValues.length > 0
  ) {
    return true;
  }
  if (query.dateConfirmedFilter !== undefined) return true;
  if (query.timeConfirmedFilter !== undefined) return true;
  if (
    query.createdDateFrom !== undefined ||
    query.createdDateTo !== undefined
  ) {
    return true;
  }
  if (
    query.lastUpdatedDateFrom !== undefined ||
    query.lastUpdatedDateTo !== undefined
  ) {
    return true;
  }
  if (query.isIssue !== undefined) return true;
  if (query.city !== undefined) return true;
  return false;
}
