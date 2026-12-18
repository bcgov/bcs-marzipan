import { z } from 'zod';

import {
  LOOK_AHEAD_STATUS,
  RELEASE_SCHEDULING_MODES,
  VISIBILITY,
} from '../constants/constants';
import { releaseSchedulingSuperRefine } from '../utils/activity-release-scheduling';
import { RELEASE_TIME_OFFSET_MAX_MINUTES } from '../utils/activity-release-time';
import {
  ACTIVITY_RICH_TEXT_MAX_BYTES,
  isActivityRichTextStorageRefine,
  plainTextFromActivityRichField,
} from '../utils/activity-rich-text';
import {
  activitySchedulingSuperRefine,
  type ActivitySchedulingLookupResolvers,
} from '../validation/activity-scheduling-validation';
import {
  zodConstraintIssueParams,
  zodRequiredIssueParams,
} from '../validation/zod-issue-kind';

const CHARACTER_LIMIT_EXCEEDED_MESSAGE = 'Maximum character limit exceeded';
export const ACTIVITY_SUMMARY_MAX_LENGTH = 6000;
export const ACTIVITY_BRIEF_RICH_TEXT_MAX_LENGTH = 4000;
export const ACTIVITY_OPTIONAL_TEXT_MAX_LENGTH = 6000;
export const ACTIVITY_SCHEDULING_NOTES_MAX_LENGTH = 4000;
export const ACTIVITY_VENUE_TEXT_MAX_LENGTH = 255;

/**
 * Activity Zod Schemas
 *
 * These schemas are source of truth for and define API request/response contracts.
 * The database schema (Drizzle) is the source of truth for DB types.
 * Compile-time checks in schema-helpers.ts ensure alignment.
 *
 * When adding required create/edit fields, see `src/validation/REQUIRED_FIELDS.md`.
 */

// ============================================================================
// Shared Field Schemas
// ============================================================================

/**
 * Base Venue Address Schema - nested object for venue address fields
 * This is the single source of truth for venue address structure.
 * Use with appropriate modifiers (.nullable(), .optional()) as needed.
 */
export const venueAddressSchema = z.object({
  venueName: z
    .string()
    .max(ACTIVITY_VENUE_TEXT_MAX_LENGTH, CHARACTER_LIMIT_EXCEEDED_MESSAGE)
    .nullable()
    .optional(),
  addressLine1: z
    .string()
    .max(ACTIVITY_VENUE_TEXT_MAX_LENGTH, CHARACTER_LIMIT_EXCEEDED_MESSAGE)
    .nullable()
    .optional(),
  addressLine2: z
    .string()
    .max(ACTIVITY_VENUE_TEXT_MAX_LENGTH, CHARACTER_LIMIT_EXCEEDED_MESSAGE)
    .nullable()
    .optional(),
  city: z
    .string()
    .max(ACTIVITY_VENUE_TEXT_MAX_LENGTH, CHARACTER_LIMIT_EXCEEDED_MESSAGE)
    .nullable()
    .optional(),
  provinceOrState: z
    .string()
    .max(ACTIVITY_VENUE_TEXT_MAX_LENGTH, CHARACTER_LIMIT_EXCEEDED_MESSAGE)
    .nullable()
    .optional(),
  country: z
    .string()
    .max(ACTIVITY_VENUE_TEXT_MAX_LENGTH, CHARACTER_LIMIT_EXCEEDED_MESSAGE)
    .nullable()
    .optional(),
});

/**
 * Venue Address Schema for requests (nullable and optional)
 */
export const venueAddressFieldsSchema = venueAddressSchema
  .nullable()
  .optional();

/**
 * Base venue address object shape: each field is optional and may be `string | null`.
 * Clients may send only the fields they set (e.g. city and country only).
 */
export type VenueAddressBase = z.infer<typeof venueAddressSchema>;

/**
 * Venue Address type inferred from schema
 */
export type VenueAddress = z.infer<typeof venueAddressFieldsSchema>;

/**
 * Preprocess helper for UUID fields that may receive empty strings from forms
 */
const emptyStringToNull = (val: unknown) => (val === '' ? null : val);

const ACTIVITY_RICH_TEXT_INVALID_STORAGE =
  'Must be empty, plain/markdown, or valid Tip Tap document (JSON)';

const activityRichTextStoredStringSchema = z
  .string()
  .max(ACTIVITY_RICH_TEXT_MAX_BYTES)
  .refine(isActivityRichTextStorageRefine, {
    message: ACTIVITY_RICH_TEXT_INVALID_STORAGE,
    ...zodConstraintIssueParams(),
  });

const activitySummaryStoredStringSchema =
  activityRichTextStoredStringSchema.refine(
    (value) =>
      plainTextFromActivityRichField(value).length <=
      ACTIVITY_SUMMARY_MAX_LENGTH,
    {
      message: CHARACTER_LIMIT_EXCEEDED_MESSAGE,
      ...zodConstraintIssueParams(),
    }
  );

const activityBriefRichTextStoredStringSchema =
  activityRichTextStoredStringSchema.refine(
    (value) =>
      plainTextFromActivityRichField(value).length <=
      ACTIVITY_BRIEF_RICH_TEXT_MAX_LENGTH,
    {
      message: CHARACTER_LIMIT_EXCEEDED_MESSAGE,
      ...zodConstraintIssueParams(),
    }
  );

// ============================================================================
// Database Field Schemas (for request validation)
// ============================================================================

/**
 * Core activity fields schema
 * These fields exist in the database activities table
 */
const TITLE_REQUIRED_MESSAGE = 'An activity title is required';
const SUMMARY_REQUIRED_MESSAGE = 'A summary is required';
const MAX_CHARACTER_LIMIT_EXCEEDED_MESSAGE = CHARACTER_LIMIT_EXCEEDED_MESSAGE;

const activityCoreFieldsSchema = z.object({
  // Required fields
  title: z.preprocess(
    (val) => (val === undefined || val === null ? '' : val),
    z
      .string()
      .min(1, { message: TITLE_REQUIRED_MESSAGE })
      .max(255, MAX_CHARACTER_LIMIT_EXCEEDED_MESSAGE)
  ),
  summary: z.preprocess(
    (val) => (val === undefined || val === null ? '' : val),
    activitySummaryStoredStringSchema
  ),
  significance: z.preprocess(
    emptyStringToNull,
    z.union([activityBriefRichTextStoredStringSchema, z.null()]).optional()
  ),
  schedulingNotes: z
    .string()
    .max(
      ACTIVITY_SCHEDULING_NOTES_MAX_LENGTH,
      MAX_CHARACTER_LIMIT_EXCEEDED_MESSAGE
    )
    .optional()
    .nullable(),
  // Status IDs (numbers for database; venue optional when activity has no venue)
  // Note: These are numbers in requests (matching database schema) but converted to strings
  // in responses for consistent JSON serialization. See activity-response.schema.ts for details.
  // activityStatusId is optional on create; backend sets it from markAsReviewed + role (new or reviewed).
  dateStatusId: z.number().int().optional(), // Optional: server applies lookup defaults when omitted on create
  timeStatusId: z.number().int().optional(), // Optional: server applies lookup defaults when omitted on create
  venueStatusId: z.number().int().nullable().optional(),
  activityStatusId: z.number().int().optional(),

  // Boolean flags
  isIssue: z.boolean().default(false),
  isAllDay: z.boolean().default(false),
  isConfidential: z.boolean().default(false),

  // Visibility control
  visibility: z.enum(VISIBILITY).default('global'), // 'global' or 'team' - controls base access visibility

  // Optional scheduling fields (YYYY-MM-DD for dates, HH:mm for times)
  startDate: z.string().date().nullable().optional(),
  endDate: z.string().date().nullable().optional(),
  startTime: z.string().time().nullable().optional(),
  endTime: z.string().time().nullable().optional(),

  // Optional text fields
  notes: z
    .string()
    .max(
      ACTIVITY_OPTIONAL_TEXT_MAX_LENGTH,
      MAX_CHARACTER_LIMIT_EXCEEDED_MESSAGE
    )
    .nullable()
    .optional(), // Maps to legacy Comments
  executiveSummary: z.preprocess(
    emptyStringToNull,
    z.union([activityBriefRichTextStoredStringSchema, z.null()]).optional()
  ),
  translationsRequiredStatusId: z.number().int().nullable().optional(), // tbd, required, no_translations, or null (N/A)

  // Optional enum fields
  lookAheadStatus: z.enum(LOOK_AHEAD_STATUS).nullable().optional(),
  /**
   * Bucket key matching `reports.config.sections[].filter.lookAheadSection`.
   * Allowed values are derived at runtime from the look-ahead source reports'
   * configs (see `LookAheadPolicyService`); the schema keeps it as a bounded
   * string so admin-defined keys flow through without code changes.
   */
  lookAheadSection: z.string().min(1).max(50).nullable().optional(),
  lookAheadSectionIsManual: z.boolean().optional(),
  isLongTermOutlook: z.boolean().optional(),

  newsReleaseOriginId: z.number().int().nullable().optional(),
  releaseSchedulingMode: z.enum(RELEASE_SCHEDULING_MODES).nullable().optional(),
  releaseTimeOffsetMinutes: z
    .number()
    .int()
    .min(0)
    .max(RELEASE_TIME_OFFSET_MAX_MINUTES)
    .nullable()
    .optional(),
  leadTeamId: z.number().int(), // Required - primary association for which team leads this activity

  // Optional lookup ID fields
  newsReleaseDistributionId: z.number().int().nullable().optional(),
  premierRequestedId: z.number().int().nullable().optional(),

  // UI convenience: single comms lead (converted to commsContacts with isLead on submit)
  commsContactLeadId: z.number().int().nullable().optional(),
});

// ============================================================================
// Request Schemas
// ============================================================================

/**
 * Representative schema.
 * Array can mix entries by representativeId (lookup) or representativeName (freeform).
 * Backend uses representativeId when present, else representativeName.
 * Each non-empty array entry must include a positive id or a non-empty name.
 */
const representativeSchema = z
  .object({
    representativeId: z.number().int().optional(),
    representativeName: z
      .string()
      .max(255, MAX_CHARACTER_LIMIT_EXCEEDED_MESSAGE)
      .optional(),
  })
  .refine(
    (data) => {
      const hasId =
        data.representativeId !== undefined && data.representativeId > 0;
      const hasName =
        typeof data.representativeName === 'string' &&
        data.representativeName.trim().length > 0;
      return hasId || hasName;
    },
    {
      message:
        'Each representative must have a representativeId or a non-empty representativeName',
      ...zodConstraintIssueParams(),
    }
  );

/**
 * Event planner schema (one entry per planner).
 * eventPlannerId = lookup table; eventPlannerName = one-off free text.
 * Backend prefers id when present. isLead marks the lead planner (exactly one per activity when non-empty).
 */
const eventPlannerSchema = z.object({
  eventPlannerId: z.number().int().optional(),
  eventPlannerName: z
    .string()
    .max(255, MAX_CHARACTER_LIMIT_EXCEEDED_MESSAGE)
    .optional(),
  isLead: z.boolean().default(false),
});

/**
 * Activity organization schema (ministries and organizations on the activity).
 * organizationId = lookup; organizationName = free text. Exactly one isLead when non-empty.
 */
const activityOrganizationSchema = z
  .object({
    organizationId: z.number().int().optional(),
    organizationName: z
      .string()
      .max(255, MAX_CHARACTER_LIMIT_EXCEEDED_MESSAGE)
      .optional(),
    isLead: z.boolean().default(false),
  })
  .refine(
    (data) => {
      const hasId =
        data.organizationId !== undefined && data.organizationId > 0;
      const hasName =
        typeof data.organizationName === 'string' &&
        data.organizationName.trim().length > 0;
      return hasId || hasName;
    },
    {
      message:
        'Each organization must have an organizationId or a non-empty organizationName',
      ...zodConstraintIssueParams(),
    }
  );

export { activityOrganizationSchema };

/**
 * Comms contact schema
 * Supports identifying the lead contact via isLead flag
 */
const commsContactSchema = z.object({
  userId: z.number().int(),
  isLead: z.boolean().default(false),
});

/** User-facing validation when create/update payloads include categoryIds. */
export const ACTIVITY_CATEGORY_IDS_MESSAGE = 'Exactly one category is required';

/** Exactly one category per activity (wire format remains an array for future multi-select). */
export const activityCategoryIdsSchema = z
  .array(z.number().int())
  .length(1, { message: ACTIVITY_CATEGORY_IDS_MESSAGE });

/**
 * Junction table ID arrays for request payloads
 * These fields create many-to-many relationships
 */
const junctionTableIdsSchema = z.object({
  categoryIds: activityCategoryIdsSchema.optional(),
  tagIds: z.array(z.number().int()).optional(),
  commsMaterialIds: z.array(z.number().int()).optional(),
  translationLanguageIds: z.array(z.number().int()).optional(),
  eventPlanners: z.array(eventPlannerSchema).optional(),
  organizations: z.array(activityOrganizationSchema).optional(),
  representatives: z.array(representativeSchema).optional(),
  sharedWithTeamIds: z.array(z.number().int()).optional(), // Editor-type teams the activity is shared with
  commsContacts: z.array(commsContactSchema).optional(), // Comms contacts with isLead flag (exactly one must have isLead=true)
});

const ORGANIZATIONS_REQUIRED_MESSAGE = 'Lead organization is required';
const ORGANIZATION_LEAD_REFINE_MESSAGE =
  'Exactly one lead organization must be selected';
const ORGANIZATION_LEAD_REFINE_PATH = ['organizations'] as const;
const LEAD_CONTACT_REFINE_MESSAGE = 'A lead contact is required';
const LEAD_CONTACT_REFINE_PATH = ['commsContacts'] as const;

/** Create requests require exactly one category ID. */
const createJunctionTableIdsSchema = junctionTableIdsSchema.extend({
  categoryIds: activityCategoryIdsSchema,
  organizations: z
    .array(activityOrganizationSchema)
    .min(1, { message: ORGANIZATIONS_REQUIRED_MESSAGE }),
});

/** Field-level create validation so RHF trigger('commsContacts') catches empty arrays. */
const createCommsContactsFieldSchema = z
  .array(commsContactSchema)
  .min(1, { message: LEAD_CONTACT_REFINE_MESSAGE })
  .refine(
    (contacts) =>
      contacts.length === 0 || contacts.filter((c) => c.isLead).length === 1,
    {
      message: LEAD_CONTACT_REFINE_MESSAGE,
      ...zodConstraintIssueParams(),
    }
  )
  .optional();

/** Create: commsContacts must include at least one entry. */
function createLeadContactPresenceRefine(data: {
  commsContacts?: Array<{ userId: number; isLead: boolean }>;
}): boolean {
  return (data.commsContacts ?? []).length >= 1;
}

/** Update: when commsContacts is provided and non-empty, exactly one must be lead. */
function updateLeadContactRefine(data: {
  commsContacts?: Array<{ userId: number; isLead: boolean }>;
}): boolean {
  const contacts = data.commsContacts ?? [];
  if (contacts.length === 0) return true;
  return contacts.filter((c) => c.isLead).length === 1;
}

const EVENT_PLANNER_LEAD_REFINE_MESSAGE =
  'When event planners are provided, exactly one must be marked as lead';
const EVENT_PLANNER_LEAD_REFINE_PATH = ['eventPlanners'] as const;

/** When eventPlanners is provided and non-empty, exactly one must have isLead true. */
function eventPlannerLeadRefine(data: {
  eventPlanners?: Array<{
    eventPlannerId?: number;
    eventPlannerName?: string;
    isLead?: boolean;
  }>;
}): boolean {
  const planners = data.eventPlanners ?? [];
  if (planners.length === 0) return true;
  return planners.filter((p) => p.isLead === true).length === 1;
}

function organizationLeadRefine(data: {
  organizations?: Array<{
    organizationId?: number;
    organizationName?: string;
    isLead?: boolean;
  }>;
}): boolean {
  const orgs = data.organizations ?? [];
  if (orgs.length === 0) return true;
  return orgs.filter((o) => o.isLead === true).length === 1;
}

/** Create: organizations must include at least one entry. */
function createOrganizationPresenceRefine(data: {
  organizations?: Array<unknown>;
}): boolean {
  return (data.organizations ?? []).length >= 1;
}

/**
 * Base schema for create (no refinements).
 * Used to build create and update schemas without calling .partial() on a refined schema (Zod v4).
 */
const createBaseSchema = activityCoreFieldsSchema
  .merge(createJunctionTableIdsSchema)
  .extend({
    venueAddress: venueAddressFieldsSchema,
    activityHistoryNotes: z.string().max(1000).optional(),
    /** When true and user is admin/sysAdmin, backend sets initial status to reviewed; otherwise new. Ignored for non-admin. */
    markAsReviewed: z.boolean().optional(),
    /** When true and user has activities.complete, backend sets status to completed. Mutually exclusive with markAsReviewed. */
    markAsCompleted: z.boolean().optional(),
  });

/**
 * Schema for creating a new activity via HTTP request
 *
 * Includes core activity fields plus junction table ID arrays and venue address.
 * Excludes auto-generated fields (id, displayId, audit fields, rowVersion).
 * Requires at least one Comms contact with exactly one marked as lead.
 */
const createActivityRequestSchemaBase = createBaseSchema
  .extend({
    commsContacts: createCommsContactsFieldSchema,
  })
  .refine(createLeadContactPresenceRefine, {
    message: LEAD_CONTACT_REFINE_MESSAGE,
    path: [...LEAD_CONTACT_REFINE_PATH],
    ...zodRequiredIssueParams(),
  })
  .refine(eventPlannerLeadRefine, {
    message: EVENT_PLANNER_LEAD_REFINE_MESSAGE,
    path: [...EVENT_PLANNER_LEAD_REFINE_PATH],
    ...zodConstraintIssueParams(),
  })
  .refine(createOrganizationPresenceRefine, {
    message: ORGANIZATIONS_REQUIRED_MESSAGE,
    path: [...ORGANIZATION_LEAD_REFINE_PATH],
    ...zodRequiredIssueParams(),
  })
  .refine(organizationLeadRefine, {
    message: ORGANIZATION_LEAD_REFINE_MESSAGE,
    path: [...ORGANIZATION_LEAD_REFINE_PATH],
    ...zodConstraintIssueParams(),
  })
  .refine(
    (data) => plainTextFromActivityRichField(data.summary).trim().length > 0,
    {
      message: SUMMARY_REQUIRED_MESSAGE,
      path: ['summary'],
      ...zodRequiredIssueParams(),
    }
  );

export const createActivityRequestSchema = createActivityRequestSchemaBase
  .superRefine(activitySchedulingSuperRefine('create'))
  .superRefine(releaseSchedulingSuperRefine);

/** Create schema with lookup resolvers for Confirmed/Pitched cross-field rules in the UI. */
export function createActivityRequestSchemaWithLookups(
  resolvers: ActivitySchedulingLookupResolvers
) {
  return createActivityRequestSchemaBase
    .superRefine(activitySchedulingSuperRefine('create', resolvers))
    .superRefine(releaseSchedulingSuperRefine);
}

/**
 * Schema for updating an activity via HTTP request
 *
 * All fields are optional (partial update).
 * ID comes from URL parameter, not request body.
 * When commsContacts is provided and non-empty, enforces the same lead-contact rule as create.
 *
 * When organizations is provided and non-empty, exactly one must be lead.
 *
 * Boolean/enum fields on `activityCoreFieldsSchema` use `.default()` for create.
 * Re-declare them here without defaults so omitted PATCH keys stay omitted after
 * parse; otherwise Zod materializes e.g. `isAllDay: false` and the service
 * overwrites stored all-day state before scheduling validation.
 */
export const updateActivityRequestSchema = createBaseSchema
  .partial()
  .extend({
    /**
     * Optimistic concurrency token: the operational `lastUpdatedDateTime` the client loaded.
     * When supplied and the activity has changed since, the save is rejected with
     * 409 instead of silently overwriting the newer state (e.g. a team that was
     * unshared while the editor held the form open).
     */
    ifUnmodifiedSince: z.string().datetime().optional(),
    /** When caller has activities.publicLastUpdated.defer, set true to also bump publicLastUpdated*. */
    renewPublicLastUpdated: z.boolean().optional(),
    isIssue: z.boolean().optional(),
    isAllDay: z.boolean().optional(),
    isConfidential: z.boolean().optional(),
    visibility: z.enum(VISIBILITY).optional(),
  })
  .refine(updateLeadContactRefine, {
    message: LEAD_CONTACT_REFINE_MESSAGE,
    path: [...LEAD_CONTACT_REFINE_PATH],
    ...zodConstraintIssueParams(),
  })
  .refine(eventPlannerLeadRefine, {
    message: EVENT_PLANNER_LEAD_REFINE_MESSAGE,
    path: [...EVENT_PLANNER_LEAD_REFINE_PATH],
    ...zodConstraintIssueParams(),
  })
  .refine(organizationLeadRefine, {
    message: ORGANIZATION_LEAD_REFINE_MESSAGE,
    path: [...ORGANIZATION_LEAD_REFINE_PATH],
    ...zodConstraintIssueParams(),
  })
  .refine(
    (data) => !(data.markAsReviewed === true && data.markAsCompleted === true),
    {
      message:
        'markAsReviewed and markAsCompleted are mutually exclusive; set at most one',
      path: ['markAsCompleted'],
      ...zodConstraintIssueParams(),
    }
  )
  .superRefine(activitySchedulingSuperRefine('update'))
  .superRefine(releaseSchedulingSuperRefine);

/**
 * Administrative bulk action request. This intentionally permits only the
 * operations available from the activity list bulk-actions UI.
 */
export const bulkUpdateActivitiesRequestSchema = z
  .object({
    activityIds: z.array(z.number().int().positive()).min(1).max(100),
    operation: z.enum([
      'review',
      'issue',
      'tags',
      'sharedWith',
      'flag',
      'delete',
    ]),
    tagIds: z.array(z.number().int().positive()).max(100).optional(),
    teamIds: z.array(z.number().int().positive()).max(100).optional(),
    flagTeamId: z.number().int().positive().optional(),
    assigneeIds: z
      .array(z.number().int().positive())
      .min(1)
      .max(100)
      .optional(),
    deleteReason: z.string().min(10).max(1000).trim().optional(),
  })
  .superRefine((data, ctx) => {
    const addRequiredIssue = (field: string) => {
      ctx.addIssue({
        code: 'custom',
        message: `${field} is required for ${data.operation}.`,
        path: [field],
      });
    };
    if (data.operation === 'tags' && data.tagIds === undefined) {
      addRequiredIssue('tagIds');
    }
    if (data.operation === 'sharedWith' && data.teamIds === undefined) {
      addRequiredIssue('teamIds');
    }
    if (data.operation === 'flag' && data.flagTeamId === undefined) {
      addRequiredIssue('flagTeamId');
    }
    if (data.operation === 'delete' && data.deleteReason === undefined) {
      addRequiredIssue('deleteReason');
    }
    if (data.operation === 'flag' && data.assigneeIds === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'assigneeIds is required for flag.',
        path: ['assigneeIds'],
      });
    }
  });

/**
 * Bulk unshare request: removes one team from several activities' Shared With lists.
 * Separate from bulkUpdateActivitiesRequestSchema because unsharing requires only
 * activities.unshare, not the edit permissions the other bulk operations need.
 */
export const bulkUnshareActivitiesRequestSchema = z.object({
  activityIds: z.array(z.number().int().positive()).min(1).max(100),
  teamId: z.number().int().positive(),
});

/**
 * Per-activity outcome for a bulk unshare. Activities that were not shared with the
 * team, or are locked by another user, are reported as `skipped` with a reason
 * rather than failing the whole batch.
 */
export const bulkUnshareActivitiesResultSchema = z.object({
  results: z.array(
    z.object({
      activityId: z.number().int(),
      status: z.enum(['updated', 'skipped']),
      reason: z.string().optional(),
    })
  ),
  summary: z.object({
    updated: z.number().int(),
    skipped: z.number().int(),
  }),
});

/**
 * Schema for soft deleting an activity
 * Requires a reason to be provided for audit and admin review purposes
 */
export const softDeleteRequestSchema = z.object({
  reason: z
    .string()
    .min(10, 'Reason must be at least 10 characters')
    .max(1000, 'Reason must not exceed 1000 characters')
    .trim(),
});

/**
 * Schema for requesting delete (comms contacts)
 * Same validation as soft delete: reason required for audit.
 */
export const requestDeleteRequestSchema = z.object({
  reason: z
    .string()
    .min(10, 'Reason must be at least 10 characters')
    .max(1000, 'Reason must not exceed 1000 characters')
    .trim(),
});

/**
 * Schema for restoring an activity from delete_requested or deleted
 */
export const restoreRequestSchema = z.object({
  note: z.string().max(1000).optional(),
});

/**
 * Schema for adding a standalone activity history note
 */
export const addActivityHistoryNoteRequestSchema = z.object({
  note: z
    .string()
    .min(1, 'Note is required')
    .max(1000, 'Note must not exceed 1000 characters')
    .trim(),
});

/**
 * Schema for hard delete (permanent) request body.
 * Reason is optional but recommended for audit; when provided, same validation as soft delete.
 */
export const hardDeleteRequestSchema = z.object({
  reason: z
    .string()
    .min(10, 'Reason must be at least 10 characters')
    .max(1000, 'Reason must not exceed 1000 characters')
    .trim()
    .optional(),
});

/** Request body for hard delete; defaults to {} when body is omitted. */
export const hardDeleteRequestBodySchema = hardDeleteRequestSchema.default({});

// ============================================================================
// TypeScript Types
// ============================================================================

/**
 * TypeScript types inferred from Zod schemas
 *
 * These are the single source of truth for API request types.
 * For API response types, use ActivityResponse from activity-response.schema.ts.
 * For database types, use Activity from @corpcal/database/types.
 */
export type CreateActivityRequest = z.infer<typeof createActivityRequestSchema>;
export type UpdateActivityRequest = z.infer<typeof updateActivityRequestSchema>;
export type BulkUpdateActivitiesRequest = z.infer<
  typeof bulkUpdateActivitiesRequestSchema
>;
export type BulkUnshareActivitiesRequest = z.infer<
  typeof bulkUnshareActivitiesRequestSchema
>;
export type BulkUnshareActivitiesResult = z.infer<
  typeof bulkUnshareActivitiesResultSchema
>;
export type SoftDeleteRequest = z.infer<typeof softDeleteRequestSchema>;
export type RequestDeleteRequest = z.infer<typeof requestDeleteRequestSchema>;
export type RestoreRequest = z.infer<typeof restoreRequestSchema>;
export type AddActivityHistoryNoteRequest = z.infer<
  typeof addActivityHistoryNoteRequestSchema
>;
export type HardDeleteRequest = z.infer<typeof hardDeleteRequestSchema>;

/**
 * Form data type for create/edit activity forms.
 * Schedule dates may be empty in UI state until filled; Zod requires them on submit.
 */
export type ActivityFormData = Omit<
  CreateActivityRequest,
  'startDate' | 'endDate'
> & {
  startDate?: string;
  endDate?: string;
};
