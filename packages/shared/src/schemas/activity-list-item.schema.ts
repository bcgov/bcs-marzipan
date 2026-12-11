import { z } from 'zod';

import {
  activityComputedFieldsSchema,
  activityDbFieldsSchema,
  eventPlannerDetailSchema,
} from './activity-response.schema';

const commsContactSchema = z.object({
  userId: z.number().int(),
  name: z.string(),
  isLead: z.boolean(),
});

/** Discriminator for list/report bulk payloads vs full {@link ActivityResponse}. */
export const ACTIVITY_LIST_ITEM_SHAPE = 'list' as const;

/** Active edit lock on an activity (activity list GET only). */
export const activityListEditLockSchema = z.object({
  userId: z.number().int(),
  username: z.string(),
});

export type ActivityListEditLock = z.infer<typeof activityListEditLockSchema>;

/**
 * Slim read model for activity list and report bulk endpoints.
 * Uses the same property names as {@link ActivityResponse} where fields overlap
 * so report export and filter helpers can consume either shape.
 */
export const activityListItemSchema = z.object({
  /** Set on API list/report payloads; optional in schema for legacy test fixtures. */
  _shape: z.literal(ACTIVITY_LIST_ITEM_SHAPE).optional(),
  id: activityDbFieldsSchema.shape.id,
  displayId: activityDbFieldsSchema.shape.displayId,
  title: activityDbFieldsSchema.shape.title,
  summary: activityDbFieldsSchema.shape.summary,
  executiveSummary: activityDbFieldsSchema.shape.executiveSummary,
  significance: activityDbFieldsSchema.shape.significance,
  schedulingNotes: activityDbFieldsSchema.shape.schedulingNotes,
  isIssue: activityDbFieldsSchema.shape.isIssue,
  isConfidential: activityDbFieldsSchema.shape.isConfidential,
  category: activityComputedFieldsSchema.shape.category,
  categoryIds: activityComputedFieldsSchema.shape.categoryIds,
  tags: activityComputedFieldsSchema.shape.tags,
  lookAheadStatus: activityDbFieldsSchema.shape.lookAheadStatus,
  lookAheadSection: activityDbFieldsSchema.shape.lookAheadSection,
  lookAheadSectionIsManual:
    activityDbFieldsSchema.shape.lookAheadSectionIsManual,
  isLongTermOutlook: activityDbFieldsSchema.shape.isLongTermOutlook,
  isAllDay: activityDbFieldsSchema.shape.isAllDay,
  startDate: activityDbFieldsSchema.shape.startDate,
  endDate: activityDbFieldsSchema.shape.endDate,
  startTime: activityDbFieldsSchema.shape.startTime,
  endTime: activityDbFieldsSchema.shape.endTime,
  dateStatus: activityComputedFieldsSchema.shape.dateStatus,
  timeStatus: activityComputedFieldsSchema.shape.timeStatus,
  venueAddress: activityComputedFieldsSchema.shape.venueAddress,
  premierRequested: activityComputedFieldsSchema.shape.premierRequested,
  representativesAttending:
    activityComputedFieldsSchema.shape.representativesAttending,
  leadOrg: activityComputedFieldsSchema.shape.leadOrg,
  organizationDetails: activityComputedFieldsSchema.shape.organizationDetails,
  leadMinistry: activityComputedFieldsSchema.shape.leadMinistry,
  leadMinistryAbbreviation:
    activityComputedFieldsSchema.shape.leadMinistryAbbreviation,
  leadTeamDisplayName: activityComputedFieldsSchema.shape.leadTeamDisplayName,
  leadTeamId: activityDbFieldsSchema.shape.leadTeamId,
  /** Lead organization id (ministry org when lead org is type ministry). */
  leadOrganizationId: z.number().int().nullable(),
  /** Shared-with team display names, for the list table shares indicator. */
  sharedWith: activityComputedFieldsSchema.shape.sharedWith,
  /** Needed by list bulk actions to tell which of the user's teams can be unshared. */
  sharedWithTeamIds: activityComputedFieldsSchema.shape.sharedWithTeamIds,
  visibility: activityDbFieldsSchema.shape.visibility,
  commsContacts: commsContactSchema.array().default([]),
  eventPlanners: activityComputedFieldsSchema.shape.eventPlanners,
  eventPlannerLeadIds: activityComputedFieldsSchema.shape.eventPlannerLeadIds,
  eventPlannerDetails: eventPlannerDetailSchema.array().default([]),
  translationsRequired: activityComputedFieldsSchema.shape.translationsRequired,
  translationsRequiredStatus:
    activityComputedFieldsSchema.shape.translationsRequiredStatus,
  translationsRequiredStatusId:
    activityDbFieldsSchema.shape.translationsRequiredStatusId,
  commsMaterials: activityComputedFieldsSchema.shape.commsMaterials,
  commsMaterialReleases:
    activityComputedFieldsSchema.shape.commsMaterialReleases,
  newsReleaseOriginId: activityDbFieldsSchema.shape.newsReleaseOriginId,
  newsReleaseOrigin: activityComputedFieldsSchema.shape.newsReleaseOrigin,
  newsReleaseDistribution:
    activityComputedFieldsSchema.shape.newsReleaseDistribution,
  activityStatus: activityComputedFieldsSchema.shape.activityStatus,
  activityStatusId: activityDbFieldsSchema.shape.activityStatusId,
  /** Operational last update (always on list; drives concurrency when editing). */
  lastUpdatedBy: z.number().int(),
  lastUpdatedDateTime: z.string().datetime(),
  /** Client-visible last update (reports, stale reminders, default display). */
  publicLastUpdatedDateTime:
    activityDbFieldsSchema.shape.publicLastUpdatedDateTime,
  publicLastUpdatedBy: activityDbFieldsSchema.shape.publicLastUpdatedBy,
  createdDateTime: activityDbFieldsSchema.shape.createdDateTime,
  canEdit: activityComputedFieldsSchema.shape.canEdit,
  changedFieldsSinceReview: z.array(z.string()).optional(),
  flags: activityComputedFieldsSchema.shape.flags,
  /** Present on GET /activities list when another user (or self) holds the edit lock. */
  editLock: activityListEditLockSchema.nullable().optional(),
  /**
   * Report payloads only: whether the viewer may open the activity detail page
   * (team visibility + `activities.view`).
   */
  canOpenActivity: z.boolean().optional(),
});

export type ActivityListItem = z.infer<typeof activityListItemSchema>;

/** Report section rows use the same slim shape as the activity list. */
export type ReportActivityRow = ActivityListItem;

export function isActivityListItemPayload(
  value: unknown
): value is ActivityListItem {
  if (value === null || typeof value !== 'object') return false;
  const o = value as Record<string, unknown>;
  return (
    o._shape === ACTIVITY_LIST_ITEM_SHAPE &&
    typeof o.id === 'number' &&
    typeof o.title === 'string' &&
    typeof o.isIssue === 'boolean' &&
    typeof o.activityStatusId === 'number'
  );
}

/** Maps a full {@link ActivityResponse} to the list/report read model. */
export function activityResponseToListItem(
  activity: import('./activity-response.schema').ActivityResponse
): ActivityListItem {
  return activityListItemSchema.parse({
    _shape: ACTIVITY_LIST_ITEM_SHAPE,
    id: activity.id,
    displayId: activity.displayId,
    title: activity.title,
    summary: activity.summary,
    executiveSummary: activity.executiveSummary ?? null,
    significance: activity.significance ?? null,
    schedulingNotes: activity.schedulingNotes ?? null,
    isIssue: activity.isIssue,
    isConfidential: activity.isConfidential,
    category: activity.category,
    categoryIds: activity.categoryIds ?? [],
    tags: activity.tags,
    lookAheadStatus: activity.lookAheadStatus ?? null,
    lookAheadSection: activity.lookAheadSection ?? null,
    lookAheadSectionIsManual: activity.lookAheadSectionIsManual ?? false,
    isLongTermOutlook: activity.isLongTermOutlook ?? false,
    isAllDay: activity.isAllDay,
    startDate: activity.startDate,
    endDate: activity.endDate,
    startTime: activity.startTime,
    endTime: activity.endTime,
    dateStatus: activity.dateStatus,
    timeStatus: activity.timeStatus,
    venueAddress: activity.venueAddress ?? null,
    premierRequested: activity.premierRequested ?? null,
    representativesAttending: activity.representativesAttending,
    leadOrg: activity.leadOrg,
    organizationDetails: activity.organizationDetails ?? [],
    leadMinistry: activity.leadMinistry,
    leadMinistryAbbreviation: activity.leadMinistryAbbreviation ?? null,
    leadTeamDisplayName: activity.leadTeamDisplayName ?? null,
    leadTeamId: activity.leadTeamId,
    leadOrganizationId:
      activity.organizationDetails?.find((o) => o.isLead)?.organizationId ??
      null,
    sharedWith: activity.sharedWith ?? [],
    sharedWithTeamIds: activity.sharedWithTeamIds ?? [],
    visibility: activity.visibility,
    commsContacts: activity.commsContacts,
    eventPlanners: activity.eventPlanners ?? [],
    eventPlannerLeadIds: activity.eventPlannerLeadIds ?? [],
    eventPlannerDetails: activity.eventPlannerDetails ?? [],
    translationsRequired: activity.translationsRequired ?? [],
    translationsRequiredStatus: activity.translationsRequiredStatus ?? null,
    translationsRequiredStatusId: activity.translationsRequiredStatusId ?? null,
    commsMaterials: activity.commsMaterials,
    commsMaterialReleases: activity.commsMaterialReleases ?? [],
    newsReleaseOriginId: activity.newsReleaseOriginId ?? null,
    newsReleaseOrigin: activity.newsReleaseOrigin ?? null,
    newsReleaseDistribution: activity.newsReleaseDistribution ?? null,
    activityStatus: activity.activityStatus,
    activityStatusId: activity.activityStatusId,
    lastUpdatedBy: activity.lastUpdatedBy ?? activity.publicLastUpdatedBy,
    lastUpdatedDateTime:
      activity.lastUpdatedDateTime ?? activity.publicLastUpdatedDateTime,
    publicLastUpdatedDateTime: activity.publicLastUpdatedDateTime,
    publicLastUpdatedBy: activity.publicLastUpdatedBy,
    createdDateTime: activity.createdDateTime,
    canEdit: activity.canEdit,
    changedFieldsSinceReview: activity.changedFieldsSinceReview,
    flags: activity.flags ?? [],
  });
}
