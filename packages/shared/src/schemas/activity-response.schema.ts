import { z } from 'zod';

import {
  LOOK_AHEAD_STATUS,
  RELEASE_SCHEDULING_MODES,
  VISIBILITY,
} from '../constants/constants';
import { activityFlagResponseSchema } from './activity-flag.schema';
import { venueAddressSchema as baseVenueAddressSchema } from './activity.schema';
import { organizationJurisdictionSchema } from './lookup.schema';

/**
 * Activity API Response Schema
 *
 * This schema uses 2 layers defined in Zod:
 * - Layer 1: activityDbFieldsSchema - Fields from database with API transformations
 * - Layer 2: activityComputedFieldsSchema - Fields computed from joins/lookups
 * - Final: activityResponseSchema - Merged schema for API responses
 */

/**
 * Venue Address Schema for responses
 * Uses base schema from activity.schema.ts with nullable modifier
 */
const venueAddressSchema = baseVenueAddressSchema.nullable();

/**
 * Layer 1: Database Fields Schema
 *
 * These fields come directly from the database activities table.
 * Types are transformed for API consumption:
 * - Date/time fields -> ISO strings
 * - rowVersion is omitted (internal field)
 *
 * ID Type Strategy:
 * - Serial IDs (auto-increment): Use z.number().int() - matches database type
 * - UUID IDs: Use z.string().uuid() - matches database type
 *
 * This provides true end-to-end type safety with no conversion required.
 * Serial IDs remain numbers throughout the stack (database -> API -> frontend -> API -> database).
 *
 * Fields here must exist in the database Activity type.
 * See validate-types.ts for compile-time verification.
 */
export const activityDbFieldsSchema = z.object({
  // Primary key
  id: z.number().int(),
  displayId: z.string().nullable(), // May be null during creation, then set after activity ID is generated

  // Status flags
  isIssue: z.boolean(),
  isConfidential: z.boolean(),

  // Overview
  title: z.string(),
  summary: z.string(),
  significance: z.string().nullable(),

  // Scheduling
  isAllDay: z.boolean(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  dateStatusId: z.number().int().optional(),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  timeStatusId: z.number().int().optional(),
  venueStatusId: z.number().int().nullable(),
  schedulingNotes: z.string().nullable(),

  // News Release
  newsReleaseOriginId: z.number().int().nullable(),
  newsReleaseDistributionId: z.number().int().nullable(),
  releaseSchedulingMode: z.enum(RELEASE_SCHEDULING_MODES).nullable().optional(),
  releaseTimeOffsetMinutes: z.number().int().nullable(),
  releaseTime: z.string().datetime().nullable(),

  // Look Ahead
  executiveSummary: z.string().nullable(),
  lookAheadStatus: z.enum(LOOK_AHEAD_STATUS).nullable().optional(), // Omitted when user lacks lookAhead view
  /** Bucket key driven by report admin configuration; see activity.schema.ts. Omitted when user lacks lookAhead view. */
  lookAheadSection: z.string().min(1).max(50).nullable().optional(),
  lookAheadSectionIsManual: z.boolean().optional(),
  isLongTermOutlook: z.boolean().optional(),

  /** Omitted when user lacks notes view permission. */
  notes: z.string().nullable().optional(),
  translationsRequiredStatusId: z.number().int().nullable().optional(),
  premierRequestedId: z.number().int().nullable(),
  visibility: z.enum(VISIBILITY), // 'global' or 'team' - controls base access visibility

  // Ownership
  leadTeamId: z.number().int(),
  activityStatusId: z.number().int(),

  // Audit fields (transformed to ISO strings for API)
  createdBy: z.number().int(),
  /** Operational last update; included when the viewer may edit (concurrency). */
  lastUpdatedBy: z.number().int().optional(),
  createdDateTime: z.string().datetime(),
  lastUpdatedDateTime: z.string().datetime().optional(),
  /** Client-visible last update. */
  publicLastUpdatedBy: z.number().int(),
  publicLastUpdatedDateTime: z.string().datetime(),
});

/**
 * Tag Schema for computed fields
 */
const tagSchema = z.object({
  id: z.number().int(),
  text: z.string(),
});

/**
 * Event planner detail item (id/name + display name + isLead).
 * Matches activity_event_planners junction: eventPlannerId and eventPlannerName can be null from DB
 * (event planner is optional on the form). name is the computed display name for API/UI.
 */
export const eventPlannerDetailSchema = z.object({
  eventPlannerId: z.number().int().optional().nullable(),
  eventPlannerName: z.string().optional().nullable(),
  name: z.string(),
  isLead: z.boolean(),
});

export type EventPlannerDetail = z.infer<typeof eventPlannerDetailSchema>;

/**
 * Organization detail item on an activity (lookup id/name + display + isLead).
 */
export const organizationDetailSchema = z.object({
  organizationId: z.number().int().optional().nullable(),
  organizationName: z.string().optional().nullable(),
  name: z.string(),
  abbreviation: z.string().nullable().optional(),
  isLead: z.boolean(),
  jurisdiction: organizationJurisdictionSchema.nullable().optional(),
  organizationTypeId: z.number().int().nullable().optional(),
});

export const commsMaterialReleaseSummarySchema = z.object({
  releaseTypeId: z.number().int(),
  reportAbbrev: z.string(),
  reportSortOrder: z.number().int(),
  allowsTranslation: z.boolean(),
  audience: z.enum(['media', 'public']),
});

export type CommsMaterialReleaseSummary = z.infer<
  typeof commsMaterialReleaseSummarySchema
>;

export type OrganizationDetail = z.infer<typeof organizationDetailSchema>;

/**
 * Layer 2: Computed Fields Schema
 *
 * These fields are computed from joins and lookups - they don't exist
 * directly in the database activities table.
 * They are populated by the service layer during response mapping.
 *
 * IMPORTANT: Display names/values from lookups.
 * Forms submit IDs for database storage.
 * UI components should display these name fields.
 */
export const activityComputedFieldsSchema = z.object({
  // Junction table data (from many-to-many relationships)
  // These arrays contain names or display names from lookups.
  // Using .default([]) ensures clients always receive arrays instead of undefined.
  category: z.array(z.string()).default([]),
  categoryIds: z.array(z.number().int()).default([]),
  tags: z.array(tagSchema).default([]),
  commsMaterials: z.array(z.string()).default([]),
  commsMaterialReleases: z.array(commsMaterialReleaseSummarySchema).default([]),
  translationsRequired: z.array(z.string()).default([]).optional(),
  representativesAttending: z.array(z.string()).default([]), // Representative display names
  sharedWith: z.array(z.string()).default([]), // Team names the activity is shared with
  sharedWithTeamIds: z.array(z.number().int()).default([]), // Team IDs matching sharedWith, for membership checks (e.g. unshare eligibility)
  commsContacts: z
    .array(
      z.object({
        userId: z.number().int(),
        name: z.string(),
        isLead: z.boolean(),
      })
    )
    .default([]), // All comms contacts with isLead flag

  /** Compact grid summary (lead token + joint count). */
  leadOrg: z.string().nullable(),
  organizationDetails: z.array(organizationDetailSchema).default([]),

  // Event planner details (id/name + display name + isLead) for form hydration and display
  eventPlannerDetails: z.array(eventPlannerDetailSchema).default([]),
  // Event planner display names (derived from eventPlannerDetails for list/table)
  eventPlanners: z.array(z.string()).default([]),
  // Event planner lookup IDs for this activity (for client-side filtering; derived from eventPlannerDetails)
  eventPlannerLeadIds: z.array(z.number().int()).default([]),

  // Computed status names (from lookup joins; optional if lookup missing). Not view-redacted.
  dateStatus: z.string().optional(),
  timeStatus: z.string().optional(),
  venueStatus: z.string().nullable(),
  activityStatus: z.string(),

  // Computed lookup names
  newsReleaseOrigin: z.string().nullable(),
  newsReleaseDistribution: z.string().nullable(),
  premierRequested: z.string().nullable(),
  translationsRequiredStatus: z.string().nullable().optional(),
  leadMinistry: z.string().nullable(),
  leadMinistryAbbreviation: z.string().nullable(),
  /** Lead team label for display (team + ministry); independent of lead-options scope. */
  leadTeamDisplayName: z.string().nullable(),

  // Venue address (from venue_addresses table join)
  venueAddress: venueAddressSchema,

  // Whether the current user may edit this activity (comms contact, lead-team member, or bypass).
  // When false, user has view-only access (e.g. shared-with only). Omitted when not authenticated.
  canEdit: z.boolean().optional(),

  // Dotted field paths that have changed since the last Reviewed snapshot.
  // Only included for users with activities.review permission; omitted for non-reviewers.
  changedFieldsSinceReview: z.array(z.string()).optional(),

  // Whether the activity is eligible for manual completion (activities.complete permission).
  // Only included for users with activities.complete; omitted otherwise.
  markCompleteEligible: z.boolean().optional(),

  // Flags: team-scoped activity flags visible to all team members.
  // Only flags for teams the current user belongs to are included.
  // Empty array when the user has no teams or no flags exist for their teams.
  flags: z.array(activityFlagResponseSchema).default([]),
});

/**
 * Activity Response Schema
 *
 * The complete API response schema, merging database fields with computed fields.
 * This is the single source of truth for the ActivityResponse type.
 */
// merge is deprecated in favor of extend, but extend causes type inference issues.
export const activityResponseSchema = activityDbFieldsSchema.merge(
  activityComputedFieldsSchema
);

/**
 * TypeScript types inferred from Zod schemas
 * These are the single source of truth for API response types
 */
export type ActivityResponse = z.infer<typeof activityResponseSchema>;
export type ActivityDbFields = z.infer<typeof activityDbFieldsSchema>;
export type ActivityComputedFields = z.infer<
  typeof activityComputedFieldsSchema
>;
