import type { ActivityFilterState } from '../activity-filter-state';
import type { ReportDataQueryParams } from '../schemas/query-params.schema';
import {
  resolveActivityArchiveQueryFlags,
  type ActivityStatusArchiveIds,
} from './activity-archive-include';
import {
  isBoundedCalendarDateRangeActive,
  isDateRangeActive,
} from './activity-filter-date';
import { splitLeadOrganizationIdsForQuery } from './lead-org-filter';

export type { ActivityStatusArchiveIds } from './activity-archive-include';

export interface ActivityFilterPreferencesInput {
  filterState: ActivityFilterState;
}

function nonEmptyArray<T>(arr: T[]): T[] | undefined {
  return arr.length > 0 ? arr : undefined;
}

/**
 * Maps activity filter panel state to report / activities API query params.
 * All ID-list filters use array params with OR semantics on the server.
 *
 * Keyword search is intentionally excluded: the Activity List applies it
 * client-side over the cached list; Reports preview does the same over the
 * cached payload (stable fetch query key). Pass `search` separately when
 * exporting so PDF/CSV/XLSX match the on-screen filter.
 */
export function activityFilterStateToQueryParams(
  input: ActivityFilterPreferencesInput,
  statusArchive: ActivityStatusArchiveIds,
  canViewDeleted: boolean
): Partial<ReportDataQueryParams> {
  const { filterState: fs } = input;

  const { includeCompleted, includeDeleted } = resolveActivityArchiveQueryFlags(
    {
      filterState: fs,
      statusArchiveIds: statusArchive,
      canViewDeleted,
    }
  );

  const params: Partial<ReportDataQueryParams> = {
    includeCompleted,
    includeDeleted,
  };

  if (isDateRangeActive(fs.dateRange)) {
    if (!fs.dateRange.noStartDate && fs.dateRange.startDate !== '') {
      params.startDateFrom = fs.dateRange.startDate;
    }
    if (!fs.dateRange.noEndDate && fs.dateRange.endDate !== '') {
      params.startDateTo = fs.dateRange.endDate;
    }
    params.scheduledDateRangeOverlaps = true;
  }

  let activityStatusIds = fs.activityStatusIds;
  if (!canViewDeleted && statusArchive.deletedStatusId != null) {
    activityStatusIds = activityStatusIds.filter(
      (id) => id !== statusArchive.deletedStatusId
    );
  }
  const statusIds = nonEmptyArray(activityStatusIds);
  if (statusIds) params.activityStatusIds = statusIds;

  const leadTeamIds = nonEmptyArray(fs.leadTeamIds);
  if (leadTeamIds) params.leadTeamIds = leadTeamIds;

  const leadOrg = splitLeadOrganizationIdsForQuery(fs.leadOrganizationIds);
  const leadOrganizationIds = nonEmptyArray(leadOrg.catalogIds);
  if (leadOrganizationIds) params.leadOrganizationIds = leadOrganizationIds;
  if (leadOrg.includesOther) params.leadOrganizationIncludesOther = true;

  if (isBoundedCalendarDateRangeActive(fs.createdDateRange)) {
    if (fs.createdDateRange.startDate !== '') {
      params.createdDateFrom = fs.createdDateRange.startDate;
    }
    if (fs.createdDateRange.endDate !== '') {
      params.createdDateTo = fs.createdDateRange.endDate;
    }
  }

  if (isBoundedCalendarDateRangeActive(fs.lastUpdatedDateRange)) {
    if (fs.lastUpdatedDateRange.startDate !== '') {
      params.lastUpdatedDateFrom = fs.lastUpdatedDateRange.startDate;
    }
    if (fs.lastUpdatedDateRange.endDate !== '') {
      params.lastUpdatedDateTo = fs.lastUpdatedDateRange.endDate;
    }
  }

  const commsIds = nonEmptyArray(fs.commsContactLeadUserIds);
  if (commsIds) params.commsContactLeadUserIds = commsIds;

  const plannerIds = nonEmptyArray(fs.eventPlannerLeadIds);
  if (plannerIds) params.eventPlannerLeadIds = plannerIds;

  const tagIds = nonEmptyArray(fs.tagIds);
  if (tagIds) params.tagIds = tagIds;

  const categoryIds = nonEmptyArray(fs.categoryIds);
  if (categoryIds) params.categoryIds = categoryIds;

  const translationStatusIds = nonEmptyArray(fs.translationRequiredStatusIds);
  if (translationStatusIds) {
    params.translationRequiredStatusIds = translationStatusIds;
  }

  const translationLanguageIds = nonEmptyArray(fs.translationLanguageIds);
  if (translationLanguageIds) {
    params.translationLanguageIds = translationLanguageIds;
  }

  const lookAheadStatuses = nonEmptyArray(fs.lookAheadStatusValues);
  if (lookAheadStatuses) params.lookAheadStatusValues = lookAheadStatuses;

  const lookAheadSections = nonEmptyArray(fs.lookAheadSectionValues);
  if (lookAheadSections) params.lookAheadSectionValues = lookAheadSections;

  if (fs.dateConfirmedFilter !== 'any') {
    params.dateConfirmedFilter = fs.dateConfirmedFilter;
  }
  if (fs.timeConfirmedFilter !== 'any') {
    params.timeConfirmedFilter = fs.timeConfirmedFilter;
  }

  return params;
}
