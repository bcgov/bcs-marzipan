import { z } from 'zod';

import { ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX } from '../constants/activity-list-scope-limits';
import { ACTIVITY_LIST_SORT_KEYS } from './activity-list-page.schema';
import {
  commaSeparatedIntArray,
  commaSeparatedIntArrayPreserveEmpty,
  commaSeparatedStringArray,
  confirmedFilterEnum,
  requiredCommaSeparatedIntArray,
} from './query-param-helpers';

/**
 * Query Parameter Schemas
 *
 * These schemas handle HTTP query parameters which are always strings.
 * They use z.transform().pipe() to convert string inputs to their proper types.
 *
 * NOTE: Isolated in a separate file to prevent Zod v4 type inference issues
 * from affecting other schema type inferences (like z.infer on response schemas).
 *
 * Comma-separated ID lists use strict parsing: one invalid segment fails the
 * whole param (see query-param-helpers.ts).
 */

// ============================================
// Lookup Query Params
// ============================================

/**
 * Query params for lookup endpoints
 */
export const lookupQueryParamsSchema = z.object({
  userId: z.string().transform(Number).pipe(z.number().int()).optional(),
  role: z.string().optional(),
  organizationId: z
    .string()
    .transform(Number)
    .pipe(z.number().int())
    .optional(),
  userIds: z
    .union([
      z.array(z.string().transform(Number).pipe(z.number().int())),
      z.string().transform((val) =>
        val
          .split(',')
          .map((id) => parseInt(id.trim(), 10))
          .filter((id) => !isNaN(id))
      ),
    ])
    .optional(),
});

export type LookupQueryParams = z.infer<typeof lookupQueryParamsSchema>;

// ============================================
// Activity Filter Query Params
// ============================================

/**
 * Unified array-based activity filter query params.
 * Tabs pass single-element arrays; multi-select filters pass multiple IDs (OR semantics).
 */
export const filterActivitiesQuerySchema = z.object({
  title: z.string().optional().describe('Filter by title (partial match)'),
  startDateFrom: z.string().date().optional(),
  startDateTo: z.string().date().optional(),
  endDateFrom: z.string().date().optional(),
  endDateTo: z.string().date().optional(),
  /**
   * When true with startDateFrom/startDateTo, activity start and end must be
   * non-empty and the scheduled span must overlap the window (matches activity
   * list client filter).
   */
  scheduledDateRangeOverlaps: z
    .string()
    .optional()
    .transform((val): boolean | undefined =>
      val === undefined ? undefined : val === 'true'
    ),
  activityStatusIds: commaSeparatedIntArray(),
  activityIds: commaSeparatedIntArrayPreserveEmpty().refine(
    (val) =>
      val === undefined || val.length <= ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX,
    {
      message: `activityIds supports at most ${ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX} ids`,
    }
  ),
  leadTeamIds: commaSeparatedIntArray(),
  leadOrganizationIds: commaSeparatedIntArray(),
  /** Freeform or missing lead org (OR with catalog ids in `leadOrganizationIds`). */
  leadOrganizationIncludesOther: z
    .string()
    .optional()
    .transform((val): boolean | undefined =>
      val === undefined ? undefined : val === 'true'
    ),
  commsContactLeadUserIds: commaSeparatedIntArray(),
  flagAssigneeUserIds: commaSeparatedIntArray().refine(
    (val) =>
      val === undefined || val.length <= ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX,
    {
      message: `flagAssigneeUserIds supports at most ${ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX} ids`,
    }
  ),
  sharedWithTeamIds: commaSeparatedIntArray(),
  eventPlannerLeadIds: commaSeparatedIntArray(),
  tagIds: commaSeparatedIntArray(),
  categoryIds: commaSeparatedIntArray(),
  translationRequiredStatusIds: commaSeparatedIntArray(),
  translationLanguageIds: commaSeparatedIntArray(),
  lookAheadStatusValues: commaSeparatedStringArray(),
  lookAheadSectionValues: commaSeparatedStringArray(),
  dateConfirmedFilter: confirmedFilterEnum.optional(),
  timeConfirmedFilter: confirmedFilterEnum.optional(),
  createdDateFrom: z.string().date().optional(),
  createdDateTo: z.string().date().optional(),
  lastUpdatedDateFrom: z.string().date().optional(),
  lastUpdatedDateTo: z.string().date().optional(),
  search: z.string().optional(),
  city: z.string().optional(),
  isIssue: z
    .string()
    .transform((val) => val === 'true')
    .pipe(z.boolean())
    .optional(),
  includeCompleted: z
    .string()
    .optional()
    .transform((val): boolean | undefined =>
      val === undefined ? undefined : val === 'true'
    ),
  includeDeleted: z
    .string()
    .optional()
    .transform((val): boolean | undefined =>
      val === undefined ? undefined : val === 'true'
    ),
  /** All-tab unified list: merge legacy import rows when filters allow. */
  includeLegacy: z
    .string()
    .optional()
    .transform((val): boolean | undefined =>
      val === undefined ? undefined : val === 'true'
    ),
  sortKey: z.enum(ACTIVITY_LIST_SORT_KEYS).optional().default('startDate'),
  sortDirection: z.enum(['asc', 'desc']).optional().default('asc'),
  page: z
    .string()
    .default('1')
    .transform(Number)
    .pipe(z.number().int().positive())
    .describe('Page number (default: 1)'),
  limit: z
    .string()
    .default('20')
    .transform(Number)
    .pipe(z.number().int().positive().min(1).max(100))
    .describe('Page size (default: 20, max: 100)'),
});

/** Parsed query shape; Zod transforms infer many keys as required `T | undefined`. */
type ParsedFilterActivitiesQueryParams = z.infer<
  typeof filterActivitiesQuerySchema
>;

/** Activity list / findAll filters. Only pagination defaults are required keys. */
export type FilterActivitiesQueryParams = Pick<
  ParsedFilterActivitiesQueryParams,
  'page' | 'limit'
> &
  Partial<Omit<ParsedFilterActivitiesQueryParams, 'page' | 'limit'>> & {
    /** Internal (report generation): exclude activities with no Look Ahead section. */
    requireAssignedLookAheadSection?: boolean;
    /** Internal: restrict to configured LA section bucket keys (policy report configs). */
    allowedLookAheadSectionKeys?: string[];
  };

/** Int-array query fields serialized as comma-separated strings in HTTP. */
export const FILTER_ACTIVITIES_INT_ARRAY_KEYS = [
  'activityStatusIds',
  'activityIds',
  'leadTeamIds',
  'leadOrganizationIds',
  'commsContactLeadUserIds',
  'flagAssigneeUserIds',
  'sharedWithTeamIds',
  'eventPlannerLeadIds',
  'tagIds',
  'categoryIds',
  'translationRequiredStatusIds',
  'translationLanguageIds',
] as const satisfies readonly (keyof FilterActivitiesQueryParams)[];

/** String-array query fields serialized as comma-separated strings in HTTP. */
export const FILTER_ACTIVITIES_STRING_ARRAY_KEYS = [
  'lookAheadStatusValues',
  'lookAheadSectionValues',
] as const satisfies readonly (keyof FilterActivitiesQueryParams)[];

/**
 * Serialize activity filter params for HTTP query strings (arrays → comma-separated).
 */
export function serializeFilterActivitiesQueryParams(
  filters: Partial<FilterActivitiesQueryParams> | undefined
): Record<string, string | number | boolean | undefined> {
  if (filters == null) return {};
  const out: Record<string, string | number | boolean | undefined> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      out[key] = value.length === 0 ? '' : value.join(',');
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Reports report-data and export query: activity filters without pagination.
 */
export const reportDataQuerySchema = filterActivitiesQuerySchema.omit({
  page: true,
  limit: true,
  includeLegacy: true,
  sortKey: true,
  sortDirection: true,
});

export type ReportDataQueryParams = z.infer<typeof reportDataQuerySchema>;

export function reportDataQueryToActivityFindAllFilters(
  query: ReportDataQueryParams
): FilterActivitiesQueryParams {
  const { search: _search, ...rest } = query;
  return {
    ...rest,
    page: 1,
    limit: 100,
  };
}

// ============================================
// Teams / users / look-ahead query params
// ============================================

export const teamListQuerySchema = z.object({
  activeOnly: z
    .string()
    .optional()
    .describe('When `"true"` or omitted, return only active teams'),
});

export type TeamListQuery = z.infer<typeof teamListQuerySchema>;

export const teamDetailQuerySchema = z.object({
  includeInactiveMembers: z
    .string()
    .optional()
    .describe(
      'When `"true"`, includes team members with isActive=false (default: false)'
    ),
});

export type TeamDetailQuery = z.infer<typeof teamDetailQuerySchema>;

export const userListQuerySchema = z.object({
  search: z
    .string()
    .optional()
    .describe('Search by display name, username, or email'),
  teamIds: commaSeparatedIntArray().describe(
    'Filter users in any of these teams (comma-separated IDs)'
  ),
  roleIds: commaSeparatedIntArray().describe(
    'Filter users with any of these roles (comma-separated IDs)'
  ),
});

/** Transformed query fields infer as required `T | undefined`; all list filters are optional. */
export type UserListQuery = Partial<z.infer<typeof userListQuerySchema>>;

export const userActivityCountsQuerySchema = z.object({
  userIds: requiredCommaSeparatedIntArray().describe(
    'Comma-separated user IDs'
  ),
});

export type UserActivityCountsQuery = z.infer<
  typeof userActivityCountsQuerySchema
>;

export const userActivitiesQuerySchema = z.object({
  fromTeamId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .describe('Scope to activities where leadTeamId equals this team ID'),
});

export type UserActivitiesQuery = z.infer<typeof userActivitiesQuerySchema>;

export const lookAheadQuerySchema = z.object({
  startDate: z
    .string()
    .date()
    .optional()
    .describe('Filter activities with start date on or after (YYYY-MM-DD)'),
  endDate: z
    .string()
    .date()
    .optional()
    .describe('Filter activities with start date on or before (YYYY-MM-DD)'),
});

export type LookAheadQuery = z.infer<typeof lookAheadQuerySchema>;

/** Activity list terminal search probe (keyword + tab/panel scope). */
export const activityTerminalSearchProbeQuerySchema =
  reportDataQuerySchema.extend({
    search: z.string().trim().min(1),
    includeLegacy: z
      .string()
      .optional()
      .transform((val): boolean | undefined =>
        val === undefined ? undefined : val === 'true'
      ),
  });

export type ActivityTerminalSearchProbeQueryParams = z.infer<
  typeof activityTerminalSearchProbeQuerySchema
>;
