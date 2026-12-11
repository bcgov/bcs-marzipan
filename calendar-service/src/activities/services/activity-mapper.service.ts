import { Injectable, Logger } from '@nestjs/common';

import type { Activity } from '@corpcal/database/types';
import {
  DEFAULT_LOOK_AHEAD_STATUS,
  DEFAULT_STATUS,
  DEFAULT_VISIBILITY,
  LOOK_AHEAD_STATUS,
  toCalendarDateStringFromDb,
  toCivilTimeStringFromDb,
  type ActivityListItem,
  type ActivityResponse,
  type EventPlannerDetail,
  type LookAheadStatus,
  type OrganizationDetail,
  type Visibility,
} from '@corpcal/shared';
import type { ActivityFlagResponse } from '@corpcal/shared/api/types';
import {
  ACTIVITY_LIST_ITEM_SHAPE,
  activityListItemSchema,
  activityResponseSchema,
  type CommsMaterialReleaseSummary,
} from '@corpcal/shared/schemas';
import {
  formatActivityOrganizationsGridSummary,
  parseReleaseSchedulingMode,
} from '@corpcal/shared/utils';

type ActivityAuditTimestampsBase = {
  createdDateTime: string;
  createdBy: number;
  publicLastUpdatedDateTime: string;
  publicLastUpdatedBy: number;
};

type ActivityAuditTimestampsWithOperational = ActivityAuditTimestampsBase & {
  lastUpdatedDateTime: string;
  lastUpdatedBy: number;
};

function mapActivityAuditTimestamps(
  activity: Activity,
  includeOperationalLastUpdated: true
): ActivityAuditTimestampsWithOperational;
function mapActivityAuditTimestamps(
  activity: Activity,
  includeOperationalLastUpdated: false
): ActivityAuditTimestampsBase;
function mapActivityAuditTimestamps(
  activity: Activity,
  includeOperationalLastUpdated: boolean
): ActivityAuditTimestampsBase | ActivityAuditTimestampsWithOperational;
function mapActivityAuditTimestamps(
  activity: Activity,
  includeOperationalLastUpdated: boolean
): ActivityAuditTimestampsBase | ActivityAuditTimestampsWithOperational {
  const createdDateTime =
    activity.createdDateTime?.toISOString() ?? new Date().toISOString();
  const operationalLastUpdatedDateTime =
    activity.lastUpdatedDateTime?.toISOString() ?? createdDateTime;
  const publicLastUpdatedDateTime =
    activity.publicLastUpdatedDateTime?.toISOString() ?? createdDateTime;
  const publicLastUpdatedBy =
    activity.publicLastUpdatedBy ?? activity.createdBy ?? 0;

  const base: ActivityAuditTimestampsBase = {
    createdDateTime,
    createdBy: activity.createdBy ?? 0,
    publicLastUpdatedDateTime,
    publicLastUpdatedBy,
  };

  if (!includeOperationalLastUpdated) {
    return base;
  }

  return {
    ...base,
    lastUpdatedDateTime: operationalLastUpdatedDateTime,
    lastUpdatedBy: activity.lastUpdatedBy ?? 0,
  };
}

/** Related rows joined when mapping an activity to API shapes. */
export type ActivityMapperRelatedData = {
  categories?: string[];
  categoryIds?: number[];
  tags?: Array<{ id: number; text: string }>;
  activityStatus?: string;
  dateStatus?: string;
  timeStatus?: string;
  venueStatus?: string;
  newsReleaseOrigin?: string | null;
  newsReleaseDistribution?: string | null;
  premierRequested?: string | null;
  venueAddress?: {
    venueName: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    provinceOrState: string | null;
    country: string | null;
  } | null;
  commsMaterials?: string[];
  commsMaterialReleases?: CommsMaterialReleaseSummary[];
  translationsRequired?: string[];
  representativesAttending?: string[];
  sharedWith?: string[];
  sharedWithTeamIds?: number[];
  commsContacts?: Array<{
    userId: number;
    name: string;
    isLead: boolean;
  }>;
  eventPlannerDetails?: EventPlannerDetail[];
  eventPlanners?: string[];
  eventPlannerLeadIds?: number[];
  organizationDetails?: OrganizationDetail[];
  translationsRequiredStatus?: string | null;
  leadMinistry?: string | null;
  leadMinistryAbbreviation?: string | null;
  leadTeamDisplayName?: string | null;
  canEdit?: boolean;
  /** When true, include operational last-updated on detail responses (e.g. authorized mutations). */
  includeOperationalLastUpdated?: boolean;
  changedFieldsSinceReview?: string[];
  flags?: ActivityFlagResponse[];
};

/**
 * Service for mapping database Activity entities to API ActivityResponse DTOs
 */
@Injectable()
export class ActivityMapperService {
  private readonly logger = new Logger(ActivityMapperService.name);

  /**
   * Map database Activity to API ActivityResponse
   * Validates against Zod schema to ensure DTO matches schema contract
   */
  mapToResponseDto(
    activity: Activity,
    relatedData?: ActivityMapperRelatedData
  ): ActivityResponse {
    const dto = this.buildResponseDto(activity, relatedData);
    const forParse = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined)
    ) as ActivityResponse;

    // Runtime validation to ensure response matches schema contract
    try {
      return activityResponseSchema.parse(forParse);
    } catch (error) {
      // Log validation errors with context for debugging
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown validation error';
      this.logger.error(
        `Response validation failed for activity ${activity.id}: ${errorMessage}`,
        error instanceof Error ? error.stack : undefined
      );
      // Fail-fast in all environments to prevent invalid responses
      throw new Error(
        `Response validation failed: ${errorMessage}. This indicates a mismatch between the mapping logic and the ActivityResponse schema.`
      );
    }
  }

  /**
   * Build the ActivityResponse DTO without schema validation.
   * Used by performance-sensitive callers that need the mapped shape for
   * internal comparison work before the public validated DTO is emitted.
   */
  buildResponseDto(
    activity: Activity,
    relatedData?: ActivityMapperRelatedData
  ): ActivityResponse {
    // Calendar dates and civil times come from `@corpcal/database` as strings
    // (Drizzle's `date()` and `time()` default to mode `'string'`). The
    // helpers below pass them through verbatim, and only fall back to UTC
    // component extraction when a JS `Date` arrives — never reading
    // host-local getters. See `docs/DATE_AND_TIMEZONE.md`.
    const formatDate = (
      value: Date | string | null | undefined
    ): string | null => toCalendarDateStringFromDb(value);

    const formatTime = (value: string | null | undefined): string | null =>
      toCivilTimeStringFromDb(value);

    const dto: ActivityResponse = {
      id: activity.id,
      displayId: activity.displayId ?? null,

      // Activity status and category
      activityStatusId: activity.activityStatusId ?? 0,
      dateStatusId: activity.dateStatusId ?? 0,
      timeStatusId: activity.timeStatusId ?? 0,
      venueStatusId: activity.venueStatusId ?? null,
      category: relatedData?.categories ?? [],
      categoryIds: relatedData?.categoryIds ?? [],

      // Basic info
      title: activity.title ?? '',
      summary: activity.summary ?? '',
      isIssue: activity.isIssue ?? false,
      isConfidential: activity.isConfidential ?? false,

      organizationDetails: relatedData?.organizationDetails ?? [],
      leadOrg: formatActivityOrganizationsGridSummary(
        (relatedData?.organizationDetails ?? []).map((d) => ({
          abbreviation: d.abbreviation,
          displayName: d.name,
          name: d.name,
          isLead: d.isLead,
        }))
      ),

      tags: relatedData?.tags ?? [],

      // Approvals
      significance: activity.significance ?? null,
      activityStatus: relatedData?.activityStatus ?? DEFAULT_STATUS,

      // Scheduling
      dateStatus: relatedData?.dateStatus ?? DEFAULT_STATUS,
      timeStatus: relatedData?.timeStatus ?? DEFAULT_STATUS,
      venueStatus: relatedData?.venueStatus ?? null,
      isAllDay: activity.isAllDay ?? false,
      startDate: formatDate(activity.startDate),
      startTime: formatTime(activity.startTime),
      endDate: formatDate(activity.endDate),
      endTime: formatTime(activity.endTime),
      schedulingNotes: activity.schedulingNotes ?? null,

      // Comms
      commsMaterials: relatedData?.commsMaterials ?? [],
      commsMaterialReleases: relatedData?.commsMaterialReleases ?? [],
      newsReleaseOriginId: activity.newsReleaseOriginId ?? null,
      newsReleaseDistributionId: activity.newsReleaseDistributionId ?? null,
      releaseSchedulingMode: parseReleaseSchedulingMode(
        activity.releaseSchedulingMode
      ),
      releaseTimeOffsetMinutes: activity.releaseTimeOffsetMinutes ?? null,
      releaseTime: activity.releaseTime
        ? activity.releaseTime.toISOString()
        : null,
      translationsRequired: relatedData?.translationsRequired ?? [],

      // Event
      representativesAttending: relatedData?.representativesAttending ?? [],
      venueAddress: relatedData?.venueAddress ?? null,
      eventPlannerDetails: (relatedData?.eventPlannerDetails ?? []).map(
        (d) => ({
          ...d,
          eventPlannerName: d.eventPlannerName ?? undefined,
        })
      ),
      eventPlanners: relatedData?.eventPlanners ?? [],
      eventPlannerLeadIds: relatedData?.eventPlannerLeadIds ?? [],

      // Reports
      executiveSummary: activity.executiveSummary ?? null,
      lookAheadStatus: LOOK_AHEAD_STATUS.includes(
        activity.lookAheadStatus as LookAheadStatus
      )
        ? (activity.lookAheadStatus as LookAheadStatus)
        : (DEFAULT_LOOK_AHEAD_STATUS satisfies LookAheadStatus),
      // `lookAheadSection` is a free-form string bucket key (validated at write
      // time against the report config allowlist via LookAheadPolicyService).
      // Pass through whatever the DB stored, normalizing nullish to null.
      lookAheadSection: activity.lookAheadSection ?? null,
      lookAheadSectionIsManual: activity.lookAheadSectionIsManual ?? false,
      isLongTermOutlook: activity.isLongTermOutlook ?? false,

      // Notes and additional fields
      notes: activity.notes ?? null,
      translationsRequiredStatusId:
        activity.translationsRequiredStatusId ?? null,
      premierRequestedId: activity.premierRequestedId ?? null,
      visibility:
        (activity.visibility as Visibility) ??
        (DEFAULT_VISIBILITY satisfies Visibility),

      // Sharing
      leadTeamId: activity.leadTeamId,
      sharedWith: relatedData?.sharedWith ?? [],
      sharedWithTeamIds: relatedData?.sharedWithTeamIds ?? [],
      commsContacts: relatedData?.commsContacts ?? [],

      // Computed lookup names
      newsReleaseOrigin: relatedData?.newsReleaseOrigin ?? null,
      newsReleaseDistribution: relatedData?.newsReleaseDistribution ?? null,
      premierRequested: relatedData?.premierRequested ?? null,
      translationsRequiredStatus:
        relatedData?.translationsRequiredStatus ?? null,
      leadMinistry: relatedData?.leadMinistry ?? null,
      leadMinistryAbbreviation: relatedData?.leadMinistryAbbreviation ?? null,
      leadTeamDisplayName: relatedData?.leadTeamDisplayName ?? null,

      // Edit access for current user (set when authenticated)
      ...(relatedData?.canEdit !== undefined && {
        canEdit: relatedData.canEdit,
      }),

      // Review diff (only for activities.review users)
      ...(relatedData?.changedFieldsSinceReview !== undefined && {
        changedFieldsSinceReview: relatedData.changedFieldsSinceReview,
      }),

      // Flags: team-scoped activity assignments
      flags: relatedData?.flags ?? [],

      // Meta
      ...mapActivityAuditTimestamps(
        activity,
        relatedData?.includeOperationalLastUpdated === true ||
          relatedData?.canEdit === true
      ),
    };

    return dto;
  }

  /**
   * Map database Activity to API ActivityListItem (list/report bulk endpoints).
   */
  mapToListItemDto(
    activity: Activity,
    relatedData?: ActivityMapperRelatedData
  ): ActivityListItem {
    const formatDate = (
      value: Date | string | null | undefined
    ): string | null => toCalendarDateStringFromDb(value);

    const formatTime = (value: string | null | undefined): string | null =>
      toCivilTimeStringFromDb(value);

    const eventPlannerDetails = (relatedData?.eventPlannerDetails ?? []).map(
      (d) => ({
        ...d,
        eventPlannerName: d.eventPlannerName ?? undefined,
      })
    );

    const dto: ActivityListItem = {
      _shape: ACTIVITY_LIST_ITEM_SHAPE,
      id: activity.id,
      displayId: activity.displayId ?? null,
      title: activity.title ?? '',
      summary: activity.summary ?? '',
      executiveSummary: activity.executiveSummary ?? null,
      significance: activity.significance ?? null,
      schedulingNotes: activity.schedulingNotes ?? null,
      isIssue: activity.isIssue ?? false,
      isConfidential: activity.isConfidential ?? false,
      category: relatedData?.categories ?? [],
      categoryIds: relatedData?.categoryIds ?? [],
      tags: relatedData?.tags ?? [],
      lookAheadStatus: LOOK_AHEAD_STATUS.includes(
        activity.lookAheadStatus as LookAheadStatus
      )
        ? (activity.lookAheadStatus as LookAheadStatus)
        : (DEFAULT_LOOK_AHEAD_STATUS satisfies LookAheadStatus),
      lookAheadSection: activity.lookAheadSection ?? null,
      lookAheadSectionIsManual: activity.lookAheadSectionIsManual ?? false,
      isLongTermOutlook: activity.isLongTermOutlook ?? false,
      isAllDay: activity.isAllDay ?? false,
      startDate: formatDate(activity.startDate),
      endDate: formatDate(activity.endDate),
      startTime: formatTime(activity.startTime),
      endTime: formatTime(activity.endTime),
      dateStatus: relatedData?.dateStatus ?? DEFAULT_STATUS,
      timeStatus: relatedData?.timeStatus ?? DEFAULT_STATUS,
      venueAddress: relatedData?.venueAddress ?? null,
      premierRequested: relatedData?.premierRequested ?? null,
      representativesAttending: relatedData?.representativesAttending ?? [],
      leadOrg: formatActivityOrganizationsGridSummary(
        (relatedData?.organizationDetails ?? []).map((d) => ({
          abbreviation: d.abbreviation,
          displayName: d.name,
          name: d.name,
          isLead: d.isLead,
        }))
      ),
      organizationDetails: relatedData?.organizationDetails ?? [],
      leadMinistry: relatedData?.leadMinistry ?? null,
      leadMinistryAbbreviation: relatedData?.leadMinistryAbbreviation ?? null,
      leadTeamDisplayName: relatedData?.leadTeamDisplayName ?? null,
      leadTeamId: activity.leadTeamId,
      leadOrganizationId:
        relatedData?.organizationDetails?.find((d) => d.isLead)
          ?.organizationId ?? null,
      sharedWith: relatedData?.sharedWith ?? [],
      sharedWithTeamIds: relatedData?.sharedWithTeamIds ?? [],
      visibility:
        (activity.visibility as Visibility) ??
        (DEFAULT_VISIBILITY satisfies Visibility),
      commsContacts: relatedData?.commsContacts ?? [],
      eventPlanners: relatedData?.eventPlanners ?? [],
      eventPlannerLeadIds: relatedData?.eventPlannerLeadIds ?? [],
      eventPlannerDetails,
      translationsRequired: relatedData?.translationsRequired ?? [],
      translationsRequiredStatus:
        relatedData?.translationsRequiredStatus ?? null,
      translationsRequiredStatusId:
        activity.translationsRequiredStatusId ?? null,
      commsMaterials: relatedData?.commsMaterials ?? [],
      commsMaterialReleases: relatedData?.commsMaterialReleases ?? [],
      newsReleaseOriginId: activity.newsReleaseOriginId ?? null,
      newsReleaseOrigin: relatedData?.newsReleaseOrigin ?? null,
      newsReleaseDistribution: relatedData?.newsReleaseDistribution ?? null,
      activityStatus: relatedData?.activityStatus ?? DEFAULT_STATUS,
      activityStatusId: activity.activityStatusId ?? 0,
      ...mapActivityAuditTimestamps(activity, true),
      ...(relatedData?.canEdit !== undefined && {
        canEdit: relatedData.canEdit,
      }),
      ...(relatedData?.changedFieldsSinceReview !== undefined && {
        changedFieldsSinceReview: relatedData.changedFieldsSinceReview,
      }),
      flags: relatedData?.flags ?? [],
    };

    return activityListItemSchema.parse(dto);
  }
}
