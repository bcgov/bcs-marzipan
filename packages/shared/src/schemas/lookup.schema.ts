import { z } from 'zod';

import {
  RELEASE_TYPE_AUDIENCE,
  REPRESENTATIVE_TYPE,
  VISIBILITY,
} from '../constants/constants';
import { userColourKeySchema } from '../user-colour/userColourPalette';
import {
  BCP47_LANGUAGE_TAG_MAX_LENGTH,
  isPlausibleBcp47LanguageTag,
} from '../utils/bcp47-language-tag';
import { venueAddressSchema } from './activity.schema';
import {
  LOOKUP_SORT_MODES,
  REORDERABLE_LOOKUP_KEYS,
  type LookupSortMode,
  type ReorderableLookupKey,
} from './lookup-sort.constants';
import { refineLookupTeamVisibility } from './lookup-visibility-request';
import { reportConfigSchema } from './report-config.schema';

export {
  LOOKUP_SORT_MODES,
  REORDERABLE_LOOKUP_KEYS,
  type LookupSortMode,
  type ReorderableLookupKey,
};

/** Omit or empty sortOrder on create; server assigns next sort_order. */
const optionalCreateSortOrderSchema = z.preprocess(
  (v) => (v === '' || v == null ? undefined : v),
  z.number().int().optional()
);

/**
 * Lookup Response Schemas
 *
 * These schemas use pure Zod to define API response types for lookup tables.
 * Each lookup type has its own schema for full type safety while also
 * providing a common LookupItem interface for generic dropdown components.
 *
 * Fields are defined explicitly to match the database schema with API-appropriate
 * types. See validate-types.ts for compile-time verification that fields align
 * with database types.
 */

// ============================================
// Base Lookup Item Schema (Generic)
// ============================================

/**
 * Generic lookup item schema for dropdown components
 * All lookup endpoints return data in this format for UI consistency
 *
 * Note: Lookup id and value are numbers (serial IDs).
 */
export const lookupItemSchema = z.object({
  id: z.number().int(),
  label: z.string(),
  value: z.number().int(),
});

/**
 * Extended lookup item with optional additional fields
 * Used when lookups need extra metadata beyond the basic dropdown format
 */
export const extendedLookupItemSchema = lookupItemSchema.extend({
  name: z.string().optional(),
  displayName: z.string().optional(),
});

// ============================================
// Category Schema
// ============================================

/**
 * Category Response Schema
 * Fields from the categories table exposed via API
 */
export const categoryResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  description: z.string().nullable(),
  visibility: z.enum(VISIBILITY),
  lookAheadSection: z.string().min(1).max(50).nullable().optional(),
});

export const categoryLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  visibility: z.enum(VISIBILITY),
  description: z.string().nullable().optional(),
  lookAheadSection: z.string().min(1).max(50).nullable().optional(),
  /** Team display names for team-scoped categories. */
  teamNames: z.array(z.string()).optional(),
  /** Team IDs for team-scoped categories. */
  teamIds: z.array(z.number().int()).optional(),
});

// ============================================
// Tag Schema
// ============================================

/**
 * Tag Response Schema
 * Fields from the tags table exposed via API
 */
export const tagResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  visibility: z.enum(['global', 'team']),
  isActive: z.boolean(),
  description: z.string().nullable(),
});

export const tagLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
  visibility: z.enum(['global', 'team']),
  /** Team display names for team-scoped tags. */
  teamNames: z.array(z.string()).optional(),
  /** Team IDs for team-scoped tags. */
  teamIds: z.array(z.number().int()).optional(),
});

// ============================================
// Organization Schema
// ============================================

/**
 * Organization Response Schema
 * Fields from the organizations table exposed via API
 */
export const organizationTypeResponseSchema = z.object({
  id: z.number().int(),
  uuid: z.string().uuid(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
});

export const organizationResponseSchema = z.object({
  id: z.number().int(),
  uuid: z.string().uuid(),
  name: z.string(),
  displayName: z.string(),
  abbreviation: z.string().nullable(),
  organizationTypeId: z.number().int().nullable(),
  jurisdiction: z.string().nullable(),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  description: z.string().nullable(),
});

export const organizationLookupItemSchema = z.object({
  id: z.number().int(),
  label: z.string(),
  value: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  uuid: z.string().uuid().optional(),
  abbreviation: z.string().nullable().optional(),
  organizationTypeId: z.number().int().nullable().optional(),
  organizationTypeDisplayName: z.string().nullable().optional(),
  organizationTypeSortOrder: z.number().int().nullable().optional(),
  jurisdiction: z.string().nullable().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export const createOrganizationTypeRequestSchema = z.object({
  name: z.string().min(1).max(100),
  displayName: z.string().min(1).max(255),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
});

export const updateOrganizationTypeRequestSchema =
  createOrganizationTypeRequestSchema.partial();

/** Allowed `organizations.jurisdiction` values (see `@corpcal/database` schema). */
export const ORGANIZATION_JURISDICTIONS = [
  'bcgov',
  'federal',
  'provincial',
  'local_government',
  'other',
] as const;

export type OrganizationJurisdiction =
  (typeof ORGANIZATION_JURISDICTIONS)[number];

export const ORGANIZATION_JURISDICTION_LABELS: Record<
  OrganizationJurisdiction,
  string
> = {
  bcgov: 'BC government',
  federal: 'Federal',
  provincial: 'Provincial',
  local_government: 'Local government',
  other: 'Other',
};

export const organizationJurisdictionSchema = z.enum(
  ORGANIZATION_JURISDICTIONS
);

export const createOrganizationRequestSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  abbreviation: z.string().max(8).nullable().optional(),
  organizationTypeId: z.number().int(),
  jurisdiction: organizationJurisdictionSchema,
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
  description: z.string().nullable().optional(),
});

export const updateOrganizationRequestSchema =
  createOrganizationRequestSchema.partial();

// ============================================
// Ministry Schema
// ============================================

/**
 * Ministry Response Schema
 * Fields from the ministries table exposed via API
 */
export const ministryResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  abbreviation: z.string().min(1).max(8),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  ministerGovernmentRepId: z.number().int().nullable(),
  ministryGroupId: z.number().int().nullable().optional(),
});

export const ministryLookupItemSchema = z.object({
  id: z.number().int(),
  label: z.string(),
  value: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  abbreviation: z.string().max(8).nullable(),
  ministerGovernmentRepId: z.number().int().nullable().optional(),
  /** Joined from government_representatives when minister_government_rep_id is set */
  ministerDisplayName: z.string().nullable().optional(),
  ministryGroupId: z.number().int().nullable().optional(),
});

// ============================================
// User Schema
// ============================================

/**
 * User Response Schema
 * Fields from the users table exposed via API
 */
export const userResponseSchema = z.object({
  id: z.number().int(),
  adUsername: z.string().nullable(),
  adDisplayName: z.string().nullable(),
  adEmail: z.string().nullable(),
  isActive: z.boolean(),
  role: z.string(),
});

export const userLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  email: z.string().nullable(),
  username: z.string().nullable(),
  jobTitle: z.string().nullable().optional(),
  userColourKey: userColourKeySchema,
});

// ============================================
// Activity Status Schema
// ============================================

/**
 * Activity Status Response Schema
 * Fields from the activity_statuses table exposed via API
 */
export const activityStatusResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  description: z.string().nullable(),
});

export const activityStatusLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
});

// ============================================
// Date Status Schema
// ============================================

/**
 * Date Status Response Schema
 * Fields from the date_statuses table exposed via API
 */
export const dateStatusResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  description: z.string().nullable(),
});

export const dateStatusLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
});

// ============================================
// Time Status Schema
// ============================================

/**
 * Time Status Response Schema
 * Fields from the time_statuses table exposed via API
 */
export const timeStatusResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  description: z.string().nullable(),
});

export const timeStatusLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
});

// ============================================
// Translation Required Status Schema
// ============================================

/**
 * Translation Required Status Response Schema
 * Values: tbd, required (implicit when languages set), no_translations
 */
export const translationRequiredStatusResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  description: z.string().nullable(),
});

export const translationRequiredStatusLookupItemSchema =
  lookupItemSchema.extend({
    name: z.string(),
    displayName: z.string(),
  });

// ============================================
// Venue Status Schema
// ============================================

/**
 * Venue Status Response Schema
 * Fields from the venue_statuses table exposed via API
 */
export const venueStatusResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  description: z.string().nullable(),
});

export const venueStatusLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
});

// ============================================
// City Schema
// ============================================

/**
 * City Response Schema
 * Fields from the cities table exposed via API
 */
export const cityResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  provinceOrState: z.string().nullable(),
  country: z.string().nullable(),
});

export const cityLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
  provinceOrState: z.string().nullable(),
  country: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
});

// ============================================
// Release Types Schema
// ============================================

export const releaseTypeEmbeddedSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  reportAbbreviation: z.string().nullable().optional(),
  reportSortOrder: z.number().int().optional(),
  audience: z.enum(RELEASE_TYPE_AUDIENCE),
  allowsTranslation: z.boolean(),
});

export const releaseTypeResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  reportAbbreviation: z.string().max(6).nullable(),
  reportSortOrder: z.number().int(),
  audience: z.enum(RELEASE_TYPE_AUDIENCE),
  allowsTranslation: z.boolean(),
  isActive: z.boolean(),
  description: z.string().nullable(),
});

export const releaseTypeLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  reportAbbreviation: z.string().max(6).nullable().optional(),
  reportSortOrder: z.number().int().optional(),
  isActive: z.boolean(),
  audience: z.enum(RELEASE_TYPE_AUDIENCE),
  allowsTranslation: z.boolean(),
  description: z.string().nullable().optional(),
});

// ============================================
// Comms Materials Schema
// ============================================

/**
 * Comms Materials Response Schema
 * Fields from the comms_materials table exposed via API
 */
export const commsMaterialsResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  description: z.string().nullable(),
  visibility: z.enum(VISIBILITY),
  releaseTypeId: z.number().int().nullable(),
  releaseType: releaseTypeEmbeddedSchema.nullable().optional(),
});

export const commsMaterialsLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  visibility: z.enum(VISIBILITY).optional(),
  teamNames: z.array(z.string()).optional(),
  teamIds: z.array(z.number().int()).optional(),
  releaseTypeId: z.number().int().nullable().optional(),
  releaseType: releaseTypeEmbeddedSchema.nullable().optional(),
});

// ============================================
// Translation Languages Schema
// ============================================

/**
 * Translation Language Response Schema
 * Fields from the translated_languages table exposed via API.
 * shortcode: BCP 47 language tag when set.
 */
export const translationLanguageResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  shortcode: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  description: z.string().nullable(),
});

/**
 * Translation Language Lookup Item Schema.
 * shortcode: BCP 47 language tag when set.
 */
export const translationLanguageLookupItemSchema = lookupItemSchema.extend({
  name: z.string(),
  displayName: z.string(),
  shortcode: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  description: z.string().nullable().optional(),
});

// ============================================
// Government Representatives Schema
// ============================================

/**
 * Government Representative Response Schema
 * Fields from the government_representatives table exposed via API
 */
export const governmentRepresentativeResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  title: z.string().nullable(),
  email: z.string().nullable(),
  representativeType: z.enum(REPRESENTATIVE_TYPE).nullable(),
});

export const governmentRepresentativeLookupItemSchema = lookupItemSchema.extend(
  {
    name: z.string(),
    displayName: z.string(),
    sortOrder: z.number().int(),
    title: z.string().nullable(),
    /** Derived: ministry id when this rep is that ministry’s designated minister */
    ministryId: z.number().int().nullable().optional(),
    representativeType: z.enum(REPRESENTATIVE_TYPE).nullable(),
  }
);

// ============================================
// Report Schema
// ============================================

/**
 * Report Response Schema
 * Fields from the reports table exposed via API
 */
export const reportResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  visibility: z.enum(VISIBILITY),
  config: reportConfigSchema.nullable(),
  description: z.string().nullable(),
});

// ============================================
// Theme Schema
// ============================================

/**
 * Theme Response Schema
 * Fields from the themes table exposed via API
 */
export const themeResponseSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
});

export const themeLookupItemSchema = z.object({
  id: z.number().int(),
  label: z.string(),
  value: z.number().int(),
  name: z.string(),
  displayName: z.string(),
});

// ============================================
// Venue Preset Schema
// ============================================

/**
 * Venue Preset Item - admin-defined named venue for the activity form.
 * GET /lookups/venue-presets returns an array of these.
 * All active rows appear in the combobox; pinned rows also show as badges.
 */
export const venuePresetItemSchema = z
  .object({
    id: z.number().int(),
    sortOrder: z.number().int(),
    isActive: z.boolean(),
    isPinned: z.boolean(),
    pinnedSortOrder: z.number().int(),
  })
  .merge(venueAddressSchema);

// ============================================
// TypeScript Types (inferred from schemas)
// ============================================

// Generic lookup types
export type LookupItem = z.infer<typeof lookupItemSchema>;
export type ExtendedLookupItem = z.infer<typeof extendedLookupItemSchema>;

// Specific lookup response types
export type CategoryResponse = z.infer<typeof categoryResponseSchema>;
export type CategoryLookupItem = z.infer<typeof categoryLookupItemSchema>;

export type TagResponse = z.infer<typeof tagResponseSchema>;
export type TagLookupItem = z.infer<typeof tagLookupItemSchema>;

export type OrganizationResponse = z.infer<typeof organizationResponseSchema>;
export type OrganizationLookupItem = z.infer<
  typeof organizationLookupItemSchema
>;

export type MinistryResponse = z.infer<typeof ministryResponseSchema>;
export type MinistryLookupItem = z.infer<typeof ministryLookupItemSchema>;

export type UserResponse = z.infer<typeof userResponseSchema>;
export type UserLookupItem = z.infer<typeof userLookupItemSchema>;

export type ActivityStatusResponse = z.infer<
  typeof activityStatusResponseSchema
>;
export type ActivityStatusLookupItem = z.infer<
  typeof activityStatusLookupItemSchema
>;

export type DateStatusResponse = z.infer<typeof dateStatusResponseSchema>;
export type DateStatusLookupItem = z.infer<typeof dateStatusLookupItemSchema>;

export type TimeStatusResponse = z.infer<typeof timeStatusResponseSchema>;
export type TimeStatusLookupItem = z.infer<typeof timeStatusLookupItemSchema>;

export type TranslationRequiredStatusResponse = z.infer<
  typeof translationRequiredStatusResponseSchema
>;
export type TranslationRequiredStatusLookupItem = z.infer<
  typeof translationRequiredStatusLookupItemSchema
>;

export type VenueStatusResponse = z.infer<typeof venueStatusResponseSchema>;
export type VenueStatusLookupItem = z.infer<typeof venueStatusLookupItemSchema>;

export type CityResponse = z.infer<typeof cityResponseSchema>;
export type CityLookupItem = z.infer<typeof cityLookupItemSchema>;

export type CommsMaterialsResponse = z.infer<
  typeof commsMaterialsResponseSchema
>;
export type CommsMaterialsLookupItem = z.infer<
  typeof commsMaterialsLookupItemSchema
>;

export type ReleaseTypeResponse = z.infer<typeof releaseTypeResponseSchema>;
export type ReleaseTypeLookupItem = z.infer<typeof releaseTypeLookupItemSchema>;

export type TranslationLanguageResponse = z.infer<
  typeof translationLanguageResponseSchema
>;
export type TranslationLanguageLookupItem = z.infer<
  typeof translationLanguageLookupItemSchema
>;

export type GovernmentRepresentativeResponse = z.infer<
  typeof governmentRepresentativeResponseSchema
>;
export type GovernmentRepresentativeLookupItem = z.infer<
  typeof governmentRepresentativeLookupItemSchema
>;

export type ThemeResponse = z.infer<typeof themeResponseSchema>;
export type ThemeLookupItem = z.infer<typeof themeLookupItemSchema>;

export type ReportResponse = z.infer<typeof reportResponseSchema>;

export type VenuePresetItem = z.infer<typeof venuePresetItemSchema>;

// ============================================
// Request Schemas (for create/update operations)
// ============================================

/**
 * Create Category Request Schema
 * Fields required for creating a new category
 */
const createCategoryRequestBaseSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
  visibility: z.enum(VISIBILITY).default('global').optional(),
  description: z.string().nullable().optional(),
  /** When visibility='team', teams that can select this category. */
  teamIds: z.array(z.number().int()).optional(),
});

export const createCategoryRequestSchema = refineLookupTeamVisibility(
  createCategoryRequestBaseSchema
);

/**
 * Update Category Request Schema
 * All fields optional for partial updates
 */
export const updateCategoryRequestSchema = refineLookupTeamVisibility(
  createCategoryRequestBaseSchema.partial()
);

/**
 * Create Tag Request Schema
 */
const createTagRequestBaseSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.preprocess(
    (v) => (v === '' ? null : v),
    z.string().min(1).max(255).nullable().optional()
  ),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
  visibility: z.enum(['global', 'team']).default('global').optional(),
  description: z.string().nullable().optional(),
  /** When visibility='team', teams that can select this tag. */
  teamIds: z.array(z.number().int()).optional(),
});

export const createTagRequestSchema = refineLookupTeamVisibility(
  createTagRequestBaseSchema
);

/**
 * Update Tag Request Schema
 */
export const updateTagRequestSchema = refineLookupTeamVisibility(
  createTagRequestBaseSchema.partial()
);

/**
 * Create City Request Schema
 */
export const createCityRequestSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  provinceOrState: z.string().max(255).nullable().optional(),
  country: z.string().max(255).nullable().optional(),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
});

/**
 * Update City Request Schema
 */
export const updateCityRequestSchema = createCityRequestSchema.partial();

/**
 * Lookup sort mode settings (admin reorderable types).
 */
export const lookupSortSettingsResponseSchema = z.record(
  z.enum(REORDERABLE_LOOKUP_KEYS),
  z.enum(LOOKUP_SORT_MODES)
);

export const updateLookupSortModeRequestSchema = z.object({
  sortMode: z.enum(LOOKUP_SORT_MODES),
});

export type LookupSortSettingsResponse = z.infer<
  typeof lookupSortSettingsResponseSchema
>;
export type UpdateLookupSortModeRequest = z.infer<
  typeof updateLookupSortModeRequestSchema
>;

/**
 * Reorder Lookup Request Schema - item ids in their new display order
 */
export const reorderLookupRequestSchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Lookup IDs must be unique',
    }),
});

/**
 * Create Ministry Request Schema
 */
export const createMinistryRequestSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  abbreviation: z.string().min(1).max(8),
  ministerGovernmentRepId: z.number().int().nullable().optional(),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
  ministryGroupId: z.number().int().nullable().optional(),
});

/**
 * Update Ministry Request Schema
 */
export const updateMinistryRequestSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  displayName: z.string().min(1).max(255).optional(),
  abbreviation: z.string().min(1).max(8).optional(),
  ministerGovernmentRepId: z.number().int().nullable().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  ministryGroupId: z.number().int().nullable().optional(),
});

const createCommsMaterialRequestBaseSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
  description: z.string().nullable().optional(),
  visibility: z.enum(VISIBILITY).default('global').optional(),
  teamIds: z.array(z.number().int()).optional(),
  releaseTypeId: z.number().int().nullable().optional(),
});

/**
 * Create Comms Material Request Schema
 */
export const createCommsMaterialRequestSchema = refineLookupTeamVisibility(
  createCommsMaterialRequestBaseSchema
);

/**
 * Update Comms Material Request Schema
 */
export const updateCommsMaterialRequestSchema = refineLookupTeamVisibility(
  createCommsMaterialRequestBaseSchema.partial()
);

export const createReleaseTypeRequestSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  sortOrder: optionalCreateSortOrderSchema,
  reportAbbreviation: z.string().min(1).max(6).nullable().optional(),
  reportSortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().default(true).optional(),
  description: z.string().nullable().optional(),
  audience: z.enum(RELEASE_TYPE_AUDIENCE),
  allowsTranslation: z.boolean().default(false).optional(),
});

export const updateReleaseTypeRequestSchema =
  createReleaseTypeRequestSchema.partial();

const translationLanguageShortcodeSchema = z
  .string()
  .trim()
  .min(1, 'Shortcode is required')
  .max(BCP47_LANGUAGE_TAG_MAX_LENGTH)
  .refine(isPlausibleBcp47LanguageTag, {
    message: 'Shortcode must be a valid BCP 47 language tag (e.g. fr, zh-Hans)',
  });

/**
 * Create Translation Language Request Schema
 */
export const createTranslationLanguageRequestSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  shortcode: translationLanguageShortcodeSchema,
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().optional(),
  description: z.string().nullable().optional(),
});

/**
 * Update Translation Language Request Schema
 */
export const updateTranslationLanguageRequestSchema =
  createTranslationLanguageRequestSchema.partial();

/**
 * Create Government Representative Request Schema
 */
export const createGovernmentRepresentativeRequestSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  title: z.string().max(255).nullable().optional(),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
  representativeType: z.enum(REPRESENTATIVE_TYPE).nullable().optional(),
});

/**
 * Update Government Representative Request Schema
 */
export const updateGovernmentRepresentativeRequestSchema =
  createGovernmentRepresentativeRequestSchema.partial();

/**
 * Create Theme Request Schema
 */
export const createThemeRequestSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
});

/**
 * Update Theme Request Schema
 */
export const updateThemeRequestSchema = createThemeRequestSchema.partial();

/**
 * Create Activity Status Request Schema
 */
export const createActivityStatusRequestSchema = z.object({
  name: z.string().min(1).max(255),
  displayName: z.string().min(1).max(255),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
  description: z.string().nullable().optional(),
});

/**
 * Update Activity Status Request Schema
 */
export const updateActivityStatusRequestSchema =
  createActivityStatusRequestSchema.partial();

/**
 * Create Venue Preset Request Schema
 */
export const createVenuePresetRequestSchema = z.object({
  venueName: z.string().min(1).max(255),
  addressLine1: z.string().max(255).nullable().optional(),
  addressLine2: z.string().max(255).nullable().optional(),
  city: z.string().max(255).nullable().optional(),
  provinceOrState: z.string().max(255).nullable().optional(),
  country: z.string().max(255).nullable().optional(),
  sortOrder: optionalCreateSortOrderSchema,
  isActive: z.boolean().default(true).optional(),
  isPinned: z.boolean().default(false).optional(),
  pinnedSortOrder: z.number().int().default(0).optional(),
});

/**
 * Update Venue Preset Request Schema
 */
export const updateVenuePresetRequestSchema =
  createVenuePresetRequestSchema.partial();

// ============================================
// Request Type Exports
// ============================================

export type CreateCategoryRequest = z.infer<typeof createCategoryRequestSchema>;
export type UpdateCategoryRequest = z.infer<typeof updateCategoryRequestSchema>;
export type CreateTagRequest = z.infer<typeof createTagRequestSchema>;
export type UpdateTagRequest = z.infer<typeof updateTagRequestSchema>;
export type CreateCityRequest = z.infer<typeof createCityRequestSchema>;
export type UpdateCityRequest = z.infer<typeof updateCityRequestSchema>;
export type CreateMinistryRequest = z.infer<typeof createMinistryRequestSchema>;
export type UpdateMinistryRequest = z.infer<typeof updateMinistryRequestSchema>;
export type CreateCommsMaterialRequest = z.infer<
  typeof createCommsMaterialRequestSchema
>;
export type UpdateCommsMaterialRequest = z.infer<
  typeof updateCommsMaterialRequestSchema
>;
export type CreateReleaseTypeRequest = z.infer<
  typeof createReleaseTypeRequestSchema
>;
export type UpdateReleaseTypeRequest = z.infer<
  typeof updateReleaseTypeRequestSchema
>;
export type CreateTranslationLanguageRequest = z.infer<
  typeof createTranslationLanguageRequestSchema
>;
export type UpdateTranslationLanguageRequest = z.infer<
  typeof updateTranslationLanguageRequestSchema
>;
export type CreateGovernmentRepresentativeRequest = z.infer<
  typeof createGovernmentRepresentativeRequestSchema
>;
export type UpdateGovernmentRepresentativeRequest = z.infer<
  typeof updateGovernmentRepresentativeRequestSchema
>;
export type CreateThemeRequest = z.infer<typeof createThemeRequestSchema>;
export type UpdateThemeRequest = z.infer<typeof updateThemeRequestSchema>;
export type CreateActivityStatusRequest = z.infer<
  typeof createActivityStatusRequestSchema
>;
export type UpdateActivityStatusRequest = z.infer<
  typeof updateActivityStatusRequestSchema
>;
export type CreateVenuePresetRequest = z.infer<
  typeof createVenuePresetRequestSchema
>;
export type UpdateVenuePresetRequest = z.infer<
  typeof updateVenuePresetRequestSchema
>;
