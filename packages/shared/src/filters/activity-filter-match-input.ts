import type { ActivityListItem } from '../schemas/activity-list-item.schema';
import type { ActivityResponse } from '../schemas/activity-response.schema';

/**
 * Normalized per-activity fields consumed by {@link activityMatchesFilterState}.
 *
 * This is the single shape that both the Reports server path and the Activity
 * List client path map their source records into, so the filter predicate is
 * evaluated identically regardless of origin (API response vs table row).
 *
 * All values are pre-resolved IDs / display strings; the matcher performs no
 * lookups except the optional translation-language label resolution documented
 * on {@link ActivityFilterMatchInput.translationLanguageNames}.
 */
export interface ActivityFilterMatchInput {
  id: number;
  /** Scheduled start/end as ISO strings (or null when unset). */
  startDate: string | null;
  endDate: string | null;
  /** Category lookup IDs on the activity. */
  categoryIds: number[];
  activityStatusId: number;
  lookAheadStatus: string | null;
  lookAheadSection: string | null;
  isLongTermOutlook: boolean;
  /** Date confirmation status name (matched case-insensitively against confirmed labels). */
  dateStatusName: string;
  /** Time confirmation status name (matched case-insensitively against confirmed labels). */
  timeStatusName: string;
  tagIds: number[];
  leadTeamId: number | null;
  /** Lead organization id (legacy filters used ministry ids; same integer for ministry orgs). */
  leadOrganizationId: number | null;
  leadOrgId: number | null;
  /** True when lead org is freeform or missing (matches {@link LEAD_ORG_FILTER_OTHER_ID}). */
  leadOrganizationIsFreeform: boolean;
  createdDateTime: string | null;
  /** Client-visible last update instant (public last updated). */
  lastUpdatedDateTime: string | null;
  commsContactLeadUserId: number | null;
  eventPlannerLeadIds: number[];
  translationsRequiredStatusId: number | null;
  /**
   * Display labels of the activity's required translation languages.
   * Used to evaluate the language dimension when `translationLanguageIds` is
   * unavailable, by resolving the filter's language IDs to labels via
   * {@link ActivityFilterMatchOptions.translationLanguageLabelById}.
   */
  translationLanguageNames: string[];
  /**
   * Direct translation-language IDs when the source can provide them.
   * Preferred over name resolution; when present the matcher compares IDs.
   */
  translationLanguageIds?: number[] | null;
}

/** Activity list/report row or full response — fields needed for filter matching. */
export type ActivityFilterSource = ActivityListItem | ActivityResponse;

function resolveLeadOrganizationFromDetails(
  organizationDetails: ActivityFilterSource['organizationDetails']
): { catalogId: number | null; isFreeform: boolean } {
  const lead = organizationDetails?.find((o) => o.isLead);
  if (!lead) {
    return { catalogId: null, isFreeform: true };
  }
  const orgId = lead.organizationId;
  if (typeof orgId === 'number' && Number.isFinite(orgId) && orgId > 0) {
    return { catalogId: orgId, isFreeform: false };
  }
  return { catalogId: null, isFreeform: true };
}

/**
 * Maps an activity list/report row or full response to the shared filter-match input.
 * Used by the Reports server path and any consumer holding the API response.
 */
export function activityResponseToFilterMatchInput(
  activity: ActivityFilterSource
): ActivityFilterMatchInput {
  const commsLead = activity.commsContacts.find((c) => c.isLead);
  const leadOrg = resolveLeadOrganizationFromDetails(
    activity.organizationDetails
  );
  return {
    id: activity.id,
    startDate: activity.startDate,
    endDate: activity.endDate,
    categoryIds: activity.categoryIds ?? [],
    activityStatusId: activity.activityStatusId,
    lookAheadStatus: activity.lookAheadStatus ?? null,
    lookAheadSection: activity.lookAheadSection ?? null,
    isLongTermOutlook: activity.isLongTermOutlook ?? false,
    dateStatusName: activity.dateStatus ?? '',
    timeStatusName: activity.timeStatus ?? '',
    tagIds: activity.tags.map((t) => t.id),
    leadTeamId: activity.leadTeamId ?? null,
    leadOrganizationId: leadOrg.catalogId,
    leadOrgId: leadOrg.catalogId,
    leadOrganizationIsFreeform: leadOrg.isFreeform,
    createdDateTime: activity.createdDateTime ?? null,
    lastUpdatedDateTime: activity.publicLastUpdatedDateTime ?? null,
    commsContactLeadUserId: commsLead?.userId ?? null,
    eventPlannerLeadIds: activity.eventPlannerLeadIds ?? [],
    translationsRequiredStatusId: activity.translationsRequiredStatusId ?? null,
    translationLanguageNames: activity.translationsRequired ?? [],
  };
}
