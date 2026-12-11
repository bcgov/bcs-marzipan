import type { ActivityResponse } from '../schemas/activity-response.schema';
import type { ActivityFormData } from '../schemas/activity.schema';
import { normalizeEventPlannerFormEntries } from './activity-form-event-planner-normalize';
import { normalizeOrganizationFormEntries } from './activity-form-organization-normalize';
import { sortFormEntriesLeadFirst } from './sort-form-entries-lead-first';

function trimVenueNullable(v: string | null | undefined): string | null {
  if (v == null) return null;
  const t = v.trim();
  return t === '' ? null : t;
}

/** Stable empty venue object so RHF nested defaults use explicit `null` (not missing keys / undefined). */
export function normalizeVenueAddressForForm(
  input: ActivityResponse['venueAddress']
): NonNullable<ActivityFormData['venueAddress']> {
  const empty = {
    venueName: null as string | null,
    addressLine1: null as string | null,
    addressLine2: null as string | null,
    city: null as string | null,
    provinceOrState: null as string | null,
    country: null as string | null,
  };
  if (input == null || typeof input !== 'object') {
    return empty;
  }
  return {
    venueName: trimVenueNullable(input.venueName),
    addressLine1: trimVenueNullable(input.addressLine1),
    addressLine2: trimVenueNullable(input.addressLine2),
    city: trimVenueNullable(input.city),
    provinceOrState: trimVenueNullable(input.provinceOrState),
    country: trimVenueNullable(input.country),
  };
}

/**
 * Optional lookups to resolve response display names to IDs for form fields.
 * Pass these when mapping an ActivityResponse to form data so junction arrays are populated.
 */
export interface MapResponseToFormDataLookups {
  categoryNameToId?: (name: string) => number | undefined;
  commsMaterialNameToId?: (name: string) => number | undefined;
  translationLanguageNameToId?: (name: string) => number | undefined;
  sharedWithTeamNameToId?: (name: string) => number | undefined;
}

/**
 * Maps an API ActivityResponse to ActivityFormData for use in edit forms.
 * Response has computed fields (e.g. category names, tag objects); form expects IDs and request shape.
 * When lookups are provided, name-based arrays are resolved to ID arrays.
 */
export function mapResponseToFormData(
  response: ActivityResponse,
  lookups?: MapResponseToFormDataLookups
): ActivityFormData {
  const categoryIds =
    lookups?.categoryNameToId && response.category?.length > 0
      ? response.category
          .map((name) => lookups.categoryNameToId?.(name))
          .filter((id): id is number => id !== undefined)
      : undefined;

  const tagIds =
    response.tags?.length > 0 ? response.tags.map((t) => t.id) : undefined;

  const commsMaterialIds =
    lookups?.commsMaterialNameToId && response.commsMaterials?.length > 0
      ? response.commsMaterials
          .map((name) => lookups.commsMaterialNameToId?.(name))
          .filter((id): id is number => id !== undefined)
      : undefined;

  const translationLanguageIds =
    lookups?.translationLanguageNameToId &&
    (response.translationsRequired?.length ?? 0) > 0
      ? (response.translationsRequired ?? [])
          .map((name) => lookups.translationLanguageNameToId?.(name))
          .filter((id): id is number => id !== undefined)
      : undefined;

  const sharedWithTeamIds =
    lookups?.sharedWithTeamNameToId && response.sharedWith?.length > 0
      ? response.sharedWith
          .map((name) => lookups.sharedWithTeamNameToId?.(name))
          .filter((id): id is number => id !== undefined)
      : undefined;

  const representatives =
    response.representativesAttending?.length > 0
      ? response.representativesAttending.map((name) => ({
          representativeName: name,
        }))
      : undefined;

  const commsContacts =
    response.commsContacts?.length > 0
      ? response.commsContacts.map((c) => ({
          userId: c.userId,
          isLead: c.isLead,
        }))
      : undefined;

  const eventPlanners =
    response.eventPlannerDetails?.length > 0
      ? response.eventPlannerDetails.map((d) => ({
          eventPlannerId: d.eventPlannerId ?? undefined,
          eventPlannerName: d.eventPlannerName ?? undefined,
          isLead: d.isLead,
        }))
      : response.eventPlanners?.length > 0
        ? response.eventPlanners.map((name, i) => ({
            eventPlannerName: name,
            isLead: i === 0,
          }))
        : undefined;

  const organizations =
    response.organizationDetails?.length > 0
      ? response.organizationDetails.map((d) => ({
          organizationId: d.organizationId ?? undefined,
          organizationName: d.organizationName ?? undefined,
          isLead: d.isLead,
        }))
      : undefined;

  return {
    title: response.title,
    summary: response.summary,
    significance: response.significance ?? undefined,
    schedulingNotes: response.schedulingNotes ?? undefined,
    dateStatusId: response.dateStatusId ?? undefined,
    timeStatusId: response.timeStatusId ?? undefined,
    venueStatusId: response.venueStatusId ?? undefined,
    activityStatusId: response.activityStatusId,
    isIssue: response.isIssue,
    isAllDay: response.isAllDay,
    isConfidential: response.isConfidential,
    visibility: response.visibility,
    startDate: response.startDate ?? undefined,
    endDate: response.endDate ?? undefined,
    startTime: response.startTime ?? undefined,
    endTime: response.endTime ?? undefined,
    translationsRequiredStatusId:
      response.translationsRequiredStatusId ?? undefined,
    notes: response.notes ?? undefined,
    executiveSummary: response.executiveSummary ?? undefined,
    lookAheadStatus: response.lookAheadStatus ?? undefined,
    lookAheadSection: response.lookAheadSection ?? undefined,
    lookAheadSectionIsManual: response.lookAheadSectionIsManual ?? false,
    isLongTermOutlook: response.isLongTermOutlook ?? false,
    organizations: normalizeOrganizationFormEntries(organizations),
    releaseSchedulingMode: response.releaseSchedulingMode ?? undefined,
    releaseTimeOffsetMinutes: response.releaseTimeOffsetMinutes ?? undefined,
    newsReleaseOriginId: response.newsReleaseOriginId ?? undefined,
    leadTeamId: response.leadTeamId ?? 0,
    eventPlanners: normalizeEventPlannerFormEntries(
      eventPlanners?.length ? eventPlanners : undefined
    ),
    newsReleaseDistributionId: response.newsReleaseDistributionId ?? undefined,
    premierRequestedId: response.premierRequestedId ?? undefined,
    categoryIds: categoryIds?.length ? categoryIds : [],
    tagIds: tagIds?.length ? tagIds : undefined,
    commsMaterialIds: commsMaterialIds?.length ? commsMaterialIds : undefined,
    translationLanguageIds: translationLanguageIds?.length
      ? translationLanguageIds
      : undefined,
    representatives: representatives?.length ? representatives : undefined,
    sharedWithTeamIds: sharedWithTeamIds?.length
      ? sharedWithTeamIds
      : undefined,
    commsContacts: commsContacts?.length
      ? sortFormEntriesLeadFirst(commsContacts)
      : undefined,
    venueAddress: normalizeVenueAddressForForm(response.venueAddress),
  };
}
