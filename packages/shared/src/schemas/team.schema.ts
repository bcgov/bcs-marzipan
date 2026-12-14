import { z } from 'zod';

import { removeWhitespace } from '../utils/collapseWhitespaceRuns';

/**
 * Team API Schemas
 *
 * Zod schemas for the teams CRUD API contract.
 * Timestamps are ISO strings for JSON serialization.
 * See history.schema.ts for TeamHistoryEntry.
 */

/** Matches `teams.abbreviation` in DB: trim, strip spaces, 1–6 chars. */
const teamAbbreviationValueSchema = z
  .string()
  .transform((s) => removeWhitespace(s.trim()))
  .pipe(
    z
      .string()
      .min(1, 'Abbreviation is required')
      .max(6, 'Abbreviation must be at most 6 characters')
  );

export const TEAM_DESCRIPTION_MAX_LENGTH = 1000;

// ============================================
// Response Schemas
// ============================================

/**
 * Team list item returned by GET /teams.
 */
export const teamListItemSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string().nullable(),
  /** Short code for activity displayId when the team has no lead ministry */
  abbreviation: z.string().min(1).max(6),
  description: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  /** Whether the team is offered in the activity "Share with" options */
  appearsInShareWith: z.boolean(),
  roleId: z.number().int().nullable(),
  memberCount: z.number().int(),
  primaryOrganizationId: z.number().int().nullable(),
  primaryOrganizationName: z.string().nullable(),
});

export type TeamListItem = z.infer<typeof teamListItemSchema>;

/**
 * Team member.
 */
export const teamMemberSchema = z.object({
  userId: z.number().int(),
  userName: z.string(),
  role: z.string(),
});

export type TeamMember = z.infer<typeof teamMemberSchema>;

/**
 * Team detail returned by GET /teams/:id.
 * Extends TeamListItem with members. Primary org is on the list item.
 */
export const teamDetailSchema = teamListItemSchema.extend({
  members: z.array(teamMemberSchema),
});

export type TeamDetail = z.infer<typeof teamDetailSchema>;

/**
 * Comms contact candidate returned by GET /teams/:id/comms-contact-candidates.
 * Active team member whose role grants activities.edit.
 */
export const commsContactCandidateSchema = z.object({
  id: z.number().int(),
  label: z.string(),
  value: z.number().int(),
});

export type CommsContactCandidate = z.infer<typeof commsContactCandidateSchema>;

// ============================================
// Request Body Schemas
// ============================================

/**
 * POST /teams - Create a new team.
 */
export const createTeamBodySchema = z.object({
  name: z.string().min(1).max(255),
  /** Stable short code (e.g. MR); used in activity displayId when there is no lead ministry. */
  abbreviation: teamAbbreviationValueSchema,
  displayName: z.string().max(255).optional(),
  description: z.string().max(TEAM_DESCRIPTION_MAX_LENGTH).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  appearsInShareWith: z.boolean().optional(),
  roleId: z.number().int().nullable().optional(),
  primaryOrganizationId: z.number().int().nullable().optional(),
  notes: z.string().optional(),
});

export type CreateTeamBody = z.infer<typeof createTeamBodySchema>;

/**
 * PATCH /teams/:id - Update an existing team.
 */
export const updateTeamBodySchema = z.object({
  name: z.string().min(1).max(255).optional(),
  abbreviation: teamAbbreviationValueSchema.optional(),
  displayName: z.string().max(255).optional(),
  description: z.string().max(TEAM_DESCRIPTION_MAX_LENGTH).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  appearsInShareWith: z.boolean().optional(),
  roleId: z.number().int().nullable().optional(),
  primaryOrganizationId: z.number().int().nullable().optional(),
  notes: z.string().optional(),
});

export type UpdateTeamBody = z.infer<typeof updateTeamBodySchema>;

/**
 * PUT /teams/order — team ids in their new display order (sort_order 1..n).
 */
export const reorderTeamsRequestSchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Team IDs must be unique',
    }),
});

export type ReorderTeamsRequest = z.infer<typeof reorderTeamsRequestSchema>;
