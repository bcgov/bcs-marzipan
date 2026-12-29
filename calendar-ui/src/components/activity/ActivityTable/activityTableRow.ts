import type {
  ActivityFlagResponse,
  ActivityListItem,
  ActivityResponse,
} from '@corpcal/shared/api/types';
import type { LegacyActivity } from '@/api/legacyActivitiesApi';

/**
 * View-model for the activity table. Mapped from {@link ActivityListItem}
 * (or full {@link ActivityResponse}) with minimal transformations for display.
 *
 * All date/time fields are ISO strings to match the API contract.
 */
export interface ActivityTableRow {
  // Identity
  /** Legacy rows use `-legacyId` so they never collide with real activity ids. */
  id: number;
  displayId: string | null;
  isLegacy?: boolean;
  legacyId?: number;
  legacyCreatedDateTime?: string | null;

  // Overview column
  title: string;
  activityCategories: string[];
  categoryIds: number[];
  isConfidential: boolean;
  isIssue: boolean;

  // Summary column
  summary: string;
  /** Executive summary (raw rich-text/string); used for keyword search parity with Reports. */
  executiveSummary: string;
  tags: Array<{ id: number; text: string }>;
  lookAheadStatus: string | null;
  lookAheadSection: string | null;
  isLongTermOutlook: boolean;

  // Scheduling column
  allDay: boolean;
  startDate: string | null;
  endDate: string | null;
  dateStatus: string;
  startTime: string | null;
  endTime: string | null;
  timeStatus: string;
  venue: string | null;
  premierRequested: string | null;
  activityRepresentatives: string[];

  // Leads column
  leadOrg: string | null;
  leadMinistry: string | null;
  /** Ministry acronym for table display; falls back to leadMinistry when absent */
  leadMinistryAbbreviation: string | null;
  /** Lead team display name (used outside the Comms column). */
  leadTeamDisplayName: string | null;
  /** Designated comms lead name when present. */
  commsLeadName: string | null;
  /** Comms lead name, or first listed contact when no lead is designated. */
  commsContactName: string | null;
  /** Event planner display names */
  eventPlanners: string[];
  /** Event planner lookup IDs for client-side filtering */
  eventPlannerLeadIds: number[];
  /** Lead team ID for client-side team filter */
  leadTeamId: number | null;
  leadOrganizationId: number | null;
  leadOrganizationIsFreeform: boolean;
  commsContactLeadUserId: number | null;
  /** All comms contact user IDs (for bulk edit eligibility). */
  commsContactUserIds: number[];

  // Materials column
  translationsRequired: string[];
  translationsRequiredStatus: string | null;
  /** Translation required status ID for ID-based filtering (parity with server). */
  translationsRequiredStatusId: number | null;
  commsMaterials: string[];

  // Status column
  activityStatus: string;
  activityStatusId: number;
  /** Dotted field paths changed since last review (ACTIVITIES.REVIEW holders). */
  changedFieldsSinceReview?: string[];
  lastUpdatedDateTime: string;
  lastUpdatedBy: number;
  createdDateTime: string;
  /** Holder of the activity edit lock, when present (activity list API). */
  editLock: { userId: number; username: string } | null;

  // Flags (team-scoped assignments)
  flags: ActivityFlagResponse[];

  /** Shared-with team display names for the grid shares indicator. */
  sharedWith: string[];
  /** Shared-with team IDs for bulk unshare eligibility. */
  sharedWithTeamIds: number[];
  visibility: string | null;
}

/**
 * Format a venue address for display.
 * Includes country only when it is not Canada.
 */
function resolveLeadOrganizationFromListItem(
  organizationDetails: ActivityListItem['organizationDetails']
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

/** Created instant used for audit date filtering (legacy rows prefer import created time). */
export function resolveActivityCreatedInstantForFilter(
  row: ActivityTableRow
): string | null {
  if (row.isLegacy && row.legacyCreatedDateTime) {
    const d = new Date(row.legacyCreatedDateTime);
    if (!Number.isNaN(d.getTime())) {
      return row.legacyCreatedDateTime;
    }
  }
  if (
    row.createdDateTime &&
    !Number.isNaN(new Date(row.createdDateTime).getTime())
  ) {
    return row.createdDateTime;
  }
  return null;
}

function formatVenueAddress(
  venueAddress: ActivityResponse['venueAddress']
): string | null {
  if (!venueAddress) return null;

  const parts: string[] = [];

  if (venueAddress.venueName) parts.push(venueAddress.venueName);
  if (venueAddress.addressLine1) parts.push(venueAddress.addressLine1);
  if (venueAddress.addressLine2) parts.push(venueAddress.addressLine2);
  if (venueAddress.city) parts.push(venueAddress.city);
  if (venueAddress.provinceOrState) parts.push(venueAddress.provinceOrState);

  if (venueAddress.country && venueAddress.country.toLowerCase() !== 'canada') {
    parts.push(venueAddress.country);
  }

  return parts.length > 0 ? parts.join(', ') : null;
}

/** Comms column contact: lead when set, otherwise the first listed contact. */
export function resolveCommsContactName(
  contacts: ActivityListItem['commsContacts']
): string | null {
  const lead = contacts.find((c) => c.isLead);
  return lead?.name ?? contacts[0]?.name ?? null;
}

/**
 * Map an activity list item or full API response to an ActivityTableRow.
 */
export function mapActivityToTableRow(
  activity: ActivityListItem | ActivityResponse
): ActivityTableRow {
  const commsLead = activity.commsContacts.find((c) => c.isLead);
  const commsContactName = resolveCommsContactName(activity.commsContacts);
  const isLegacyRow = activity.id < 0;

  return {
    id: activity.id,
    displayId: activity.displayId,
    ...(isLegacyRow
      ? {
          isLegacy: true,
          legacyId: -activity.id,
          legacyCreatedDateTime: activity.createdDateTime,
        }
      : {}),

    // Overview
    title: activity.title,
    activityCategories: activity.category,
    categoryIds: activity.categoryIds ?? [],
    isConfidential: activity.isConfidential,
    isIssue: activity.isIssue,

    // Summary
    summary: activity.summary,
    executiveSummary: activity.executiveSummary ?? '',
    tags: activity.tags,
    lookAheadStatus: activity.lookAheadStatus ?? null,
    lookAheadSection: activity.lookAheadSection ?? null,
    isLongTermOutlook: activity.isLongTermOutlook ?? false,

    // Scheduling
    allDay: activity.isAllDay,
    startDate: activity.startDate,
    endDate: activity.endDate,
    dateStatus: activity.dateStatus ?? '',
    startTime: activity.startTime,
    endTime: activity.endTime,
    timeStatus: activity.timeStatus ?? '',
    venue: formatVenueAddress(activity.venueAddress),
    premierRequested: activity.premierRequested,
    activityRepresentatives: activity.representativesAttending,

    // Leads
    leadOrg: activity.leadOrg,
    leadMinistry: activity.leadMinistry,
    leadMinistryAbbreviation: activity.leadMinistryAbbreviation ?? null,
    leadTeamDisplayName: activity.leadTeamDisplayName ?? null,
    commsLeadName: commsLead?.name ?? null,
    commsContactName,
    eventPlanners: activity.eventPlanners ?? [],
    eventPlannerLeadIds: activity.eventPlannerLeadIds ?? [],
    leadTeamId: activity.leadTeamId ?? null,
    ...(() => {
      const leadOrg = resolveLeadOrganizationFromListItem(
        activity.organizationDetails
      );
      return {
        leadOrganizationId: leadOrg.catalogId,
        leadOrganizationIsFreeform: leadOrg.isFreeform,
      };
    })(),
    commsContactLeadUserId: commsLead?.userId ?? null,
    commsContactUserIds: activity.commsContacts.map(
      (contact) => contact.userId
    ),

    // Materials
    translationsRequired: activity.translationsRequired ?? [],
    translationsRequiredStatus: activity.translationsRequiredStatus ?? null,
    translationsRequiredStatusId: activity.translationsRequiredStatusId ?? null,
    commsMaterials: activity.commsMaterials,

    // Status
    activityStatus: activity.activityStatus,
    activityStatusId: activity.activityStatusId ?? 0,
    lastUpdatedDateTime: activity.publicLastUpdatedDateTime,
    lastUpdatedBy: activity.publicLastUpdatedBy,
    createdDateTime: activity.createdDateTime,
    editLock: 'editLock' in activity ? (activity.editLock ?? null) : null,
    changedFieldsSinceReview:
      'changedFieldsSinceReview' in activity &&
      Array.isArray(activity.changedFieldsSinceReview)
        ? activity.changedFieldsSinceReview.filter(
            (v): v is string => typeof v === 'string'
          )
        : undefined,
    sharedWith: activity.sharedWith ?? [],
    sharedWithTeamIds: activity.sharedWithTeamIds ?? [],
    visibility: activity.visibility ?? null,

    // Flags
    flags: activity.flags ?? [],
  };
}

/** Map a flat legacy record into the shared table row so it can be filtered, sorted and paged with live activities. */
export function mapLegacyActivityToTableRow(
  legacy: LegacyActivity
): ActivityTableRow {
  // Epoch fallback keeps date sorting safe; cells hide it.
  const imported = legacy.importedAt ?? new Date(0).toISOString();

  return {
    id: -legacy.id,
    displayId: legacy.displayId,
    isLegacy: true,
    legacyId: legacy.id,
    legacyCreatedDateTime: legacy.createdDateTime,

    title: legacy.title ?? '(Untitled legacy record)',
    activityCategories: legacy.categories ?? [],
    categoryIds: [],
    isConfidential: false,
    isIssue: false,

    summary: legacy.summary ?? '',
    executiveSummary: '',
    tags: (legacy.tags ?? []).map((text, index) => ({
      id: -(index + 1),
      text,
    })),
    lookAheadStatus: legacy.lookAheadStatus,
    lookAheadSection: null,
    isLongTermOutlook: false,

    allDay: false,
    startDate: legacy.startDate,
    endDate: legacy.endDate,
    dateStatus: '',
    startTime: null,
    endTime: null,
    timeStatus: '',
    venue: legacy.locationName,
    premierRequested: null,
    activityRepresentatives: [],

    leadOrg: legacy.leadOrgName,
    leadMinistry: legacy.ministryName,
    leadMinistryAbbreviation: null,
    leadTeamDisplayName: null,
    commsLeadName: null,
    commsContactName: legacy.commsContactName,
    eventPlanners: [],
    eventPlannerLeadIds: [],
    leadTeamId: null,
    leadOrganizationId: null,
    /** Legacy rows have no catalog org id; align with server “Other” (missing/freeform). */
    leadOrganizationIsFreeform: true,
    commsContactLeadUserId: null,
    commsContactUserIds: [],

    translationsRequired: legacy.translations,
    translationsRequiredStatus: null,
    translationsRequiredStatusId: null,
    commsMaterials: legacy.commsMaterials,

    activityStatus: legacy.activityStatus,
    activityStatusId: legacy.activityStatusId,
    lastUpdatedDateTime: imported,
    lastUpdatedBy: 0,
    createdDateTime: legacy.createdDateTime ?? new Date(0).toISOString(),
    editLock: null,

    flags: [],
    sharedWith: [],
    sharedWithTeamIds: [],
    visibility: null,
  };
}
