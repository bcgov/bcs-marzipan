import { ACTIVITY_LIST_ITEM_SHAPE, LOOK_AHEAD_STATUS } from '@corpcal/shared';
import type {
  ActivityListItem,
  LegacyActivity,
} from '@corpcal/shared/api/types';

/** Maps a legacy list row to a negative-id activity list item for the unified table API. */
export function mapLegacyActivityToListItem(
  legacy: LegacyActivity
): ActivityListItem {
  const imported = legacy.importedAt ?? new Date(0).toISOString();
  return {
    _shape: ACTIVITY_LIST_ITEM_SHAPE,
    id: -legacy.id,
    displayId: legacy.displayId,
    title: legacy.title ?? '(Untitled legacy record)',
    summary: legacy.summary ?? '',
    executiveSummary: null,
    significance: null,
    schedulingNotes: null,
    isIssue: false,
    isConfidential: false,
    category: legacy.categories ?? [],
    categoryIds: [],
    tags: (legacy.tags ?? []).map((text, index) => ({
      id: -(index + 1),
      text,
    })),
    lookAheadStatus: coerceLegacyLookAheadStatus(legacy.lookAheadStatus),
    lookAheadSection: null,
    lookAheadSectionIsManual: false,
    isLongTermOutlook: false,
    isAllDay: false,
    startDate: legacy.startDate,
    endDate: legacy.endDate,
    startTime: null,
    endTime: null,
    dateStatus: '',
    timeStatus: '',
    venueAddress: legacy.locationName
      ? {
          venueName: legacy.locationName,
          addressLine1: null,
          addressLine2: null,
          city: null,
          provinceOrState: null,
          country: null,
        }
      : null,
    premierRequested: null,
    representativesAttending: [],
    leadOrg: legacy.leadOrgName,
    organizationDetails: [],
    leadMinistry: legacy.ministryName ?? null,
    leadMinistryAbbreviation: null,
    leadTeamDisplayName: null,
    leadTeamId: 0,
    leadOrganizationId: null,
    sharedWith: [],
    sharedWithTeamIds: [],
    visibility: 'global',
    commsContacts: legacy.commsContactName
      ? [{ userId: 0, name: legacy.commsContactName, isLead: true }]
      : [],
    eventPlanners: [],
    eventPlannerLeadIds: [],
    eventPlannerDetails: [],
    translationsRequired: legacy.translations ?? [],
    translationsRequiredStatus: null,
    translationsRequiredStatusId: null,
    commsMaterials: legacy.commsMaterials ?? [],
    commsMaterialReleases: [],
    newsReleaseOriginId: null,
    newsReleaseOrigin: null,
    newsReleaseDistribution: null,
    activityStatus: legacy.activityStatus,
    activityStatusId: legacy.activityStatusId,
    publicLastUpdatedDateTime: imported,
    publicLastUpdatedBy: 0,
    lastUpdatedDateTime: imported,
    lastUpdatedBy: 0,
    createdDateTime: legacy.createdDateTime ?? new Date(0).toISOString(),
    flags: [],
  };
}

function coerceLegacyLookAheadStatus(
  value: string | null | undefined
): (typeof LOOK_AHEAD_STATUS)[number] | null {
  if (value == null || value === '') return 'none';
  if ((LOOK_AHEAD_STATUS as readonly string[]).includes(value)) {
    return value as (typeof LOOK_AHEAD_STATUS)[number];
  }
  return 'none';
}
