import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { normalizedLookupName } from './lookup-name-index';
import { ministries } from './ministry';
import { teamCategories, teamCommsMaterials, teamTags } from './relations';
import { users } from './user';

/**
 * ActivityStatus lookup table - Activity statuses
 * Used for both activity entry status and field review statuses
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/Status.cs
 * Values: 'new', 'reviewed', 'changed', 'deleted', 'delete_requested', 'completed', 'on_hold'
 */
export const activityStatuses = pgTable('activity_statuses', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  description: text('description'),
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

/**
 * Category lookup table - Classification categories for activities
 * Extensible by admins via admin UI.
 * Values: 'event', 'release', 'awareness', 'conference', 'fyi', 'social media', 'speech', 'tv radio'
 *
 * Access Control:
 * Categories can be restricted to specific teams via the visibility field and teamCategories junction table.
 * - visibility = 'global': Category is viewable by all teams
 * - visibility = 'team': Category is viewable only by teams listed in the teamCategories junction table
 */
export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    visibility: varchar('visibility', { length: 50 })
      .notNull()
      .default('global'), // 'global' or 'team'
    isActive: boolean('is_active').notNull().default(true),
    description: text('description'),
    /** Default Look Ahead section bucket when date is confirmed (automation). */
    lookAheadSection: varchar('look_ahead_section', { length: 50 }),
    createdDateTime: timestamp('created_date_time', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    lastUpdatedDateTime: timestamp('last_updated_date_time', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastUpdatedBy: integer('last_updated_by')
      .notNull()
      .references(() => users.id),
  },
  (table) => [
    uniqueIndex('categories_normalized_name_unique').on(
      normalizedLookupName(table.name)
    ),
    // Trigram index for ILIKE search on display_name
    index('idx_categories_display_name_trgm').using(
      'gin',
      sql`lower(${table.displayName}) gin_trgm_ops`
    ),
  ]
);

/**
 * DateStatus lookup table - Date statuses
 * Values: 'tbd', 'confirmed'
 */
export const dateStatuses = pgTable('date_statuses', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  description: text('description'),
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

/**
 * TimeStatus lookup table - Time statuses
 * Values: 'tbd', 'confirmed'
 */
export const timeStatuses = pgTable('time_statuses', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  description: text('description'),
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

/**
 * Translation required status lookup (comms-driven activity field).
 * Seeded names: `tbd`, `required` (implicit when languages selected), `no_translations`.
 * Activities may also leave the FK null when translations do not apply.
 */
export const translationRequiredStatuses = pgTable(
  'translation_required_statuses',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    description: text('description'),
    createdDateTime: timestamp('created_date_time', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    lastUpdatedDateTime: timestamp('last_updated_date_time', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastUpdatedBy: integer('last_updated_by')
      .notNull()
      .references(() => users.id),
  }
);

/**
 * VenueStatus lookup table — linked from activities.venue_status_id
 * Values: TBC, TBD (see seed data for `name` / `display_name`)
 */
export const venueStatuses = pgTable('venue_statuses', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  description: text('description'),
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

/**
 * City lookup table - Cities for activities
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/City.cs
 * TODO: Consider address complete common component
 */
export const cities = pgTable(
  'cities',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    provinceOrState: varchar('province_or_state', { length: 255 }),
    country: varchar('country', { length: 255 }),
    createdDateTime: timestamp('created_date_time', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    lastUpdatedDateTime: timestamp('last_updated_date_time', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastUpdatedBy: integer('last_updated_by')
      .notNull()
      .references(() => users.id),
  },
  (table) => ({
    normalizedNameUnique: uniqueIndex('cities_normalized_name_unique').on(
      normalizedLookupName(table.name)
    ),
  })
);

/**
 * Government Representative lookup table - Representatives for activities
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/GovernmentRepresentative.cs
 * TODO: Consider ministry API
 */
export const governmentRepresentatives = pgTable(
  'government_representatives',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    title: varchar('title', { length: 255 }),
    representativeType: varchar('representative_type', { length: 50 }), // 'premier', 'minister', 'minister_of_state', 'cabinet_member', 'mla', 'other'
    createdDateTime: timestamp('created_date_time', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    lastUpdatedDateTime: timestamp('last_updated_date_time', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastUpdatedBy: integer('last_updated_by')
      .notNull()
      .references(() => users.id),
  },
  (table) => ({
    normalizedNameUnique: uniqueIndex(
      'government_representatives_normalized_name_unique'
    ).on(normalizedLookupName(table.name)),
  })
);

/**
 * Event Planner lookup table - Event planners for activities
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/EventPlanner.cs
 */
export const eventPlanners = pgTable('event_planners', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  email: varchar('email', { length: 255 }),
  phone: varchar('phone', { length: 50 }),
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

/**
 * Theme lookup table - Classification themes for activities
 * Legacy: used UUID primary key.
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/Theme.cs
 * Note: The `key` column was removed as a legacy field
 */
export const themes = pgTable(
  'themes',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    topReleaseId: uuid('top_release_id'), // FK to News Release (integration)
    featureReleaseId: uuid('feature_release_id'), // FK to News Release (integration)
    createdDateTime: timestamp('created_date_time', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    lastUpdatedDateTime: timestamp('last_updated_date_time', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastUpdatedBy: integer('last_updated_by')
      .notNull()
      .references(() => users.id),
  },
  (table) => ({
    normalizedNameUnique: uniqueIndex('themes_normalized_name_unique').on(
      normalizedLookupName(table.name)
    ),
  })
);

/**
 * Tag lookup table - Classification tags for activities
 * Renamed from keywords table. Uses serial primary key.
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/Keyword.cs
 *
 * Access Control:
 * Tags can be restricted to specific teams via the visibility field and teamTags junction table.
 * - visibility = 'global': Tag is viewable by all teams
 * - visibility = 'team': Tag is viewable only by teams listed in the teamTags junction table
 */
export const tags = pgTable(
  'tags',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    visibility: varchar('visibility', { length: 50 })
      .notNull()
      .default('global'), // 'global' or 'team' - future feature flag use `global` for now
    isActive: boolean('is_active').notNull().default(true),
    description: text('description'),
    createdDateTime: timestamp('created_date_time', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    lastUpdatedDateTime: timestamp('last_updated_date_time', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastUpdatedBy: integer('last_updated_by')
      .notNull()
      .references(() => users.id),
  },
  (table) => [
    uniqueIndex('tags_normalized_name_unique').on(
      normalizedLookupName(table.name)
    ),
    // Trigram index for ILIKE search on display_name
    index('idx_tags_display_name_trgm').using(
      'gin',
      sql`lower(${table.displayName}) gin_trgm_ops`
    ),
  ]
);

/**
 * Release types lookup - Sister-app publication kinds (audience + workflow flags).
 * Linked from comms_materials when a material is syndicated to the sister app.
 */
export const releaseTypes = pgTable(
  'release_types',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Look Ahead report abbrev (max 6 chars). */
    reportAbbreviation: varchar('report_abbreviation', { length: 6 }),
    /** Sort order for release abbrevs on Look Ahead reports (NR first). */
    reportSortOrder: integer('report_sort_order').notNull().default(0),
    /** Sister-app audience: media or public (required on every row). */
    audience: varchar('audience', { length: 50 }).notNull(),
    allowsTranslation: boolean('allows_translation').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    description: text('description'),
    createdDateTime: timestamp('created_date_time', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    lastUpdatedDateTime: timestamp('last_updated_date_time', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastUpdatedBy: integer('last_updated_by')
      .notNull()
      .references(() => users.id),
  },
  (table) => ({
    normalizedNameUnique: uniqueIndex(
      'release_types_normalized_name_unique'
    ).on(normalizedLookupName(table.name)),
  })
);

/**
 * CommsMaterials lookup table - Comms materials types
 * Values: 'Backgrounder','Digital Content','Event or Media Plan','Factsheet','IGRS: Biography','IGRS: Briefing Note','IGRS: Gift','Information Bulletin','Issues Note','Itinerary','Key Messages','Media Advisory','Minister's Message','News Release','Opinion Editorial','Press Conference','Q&As','Quote','Report','Speaking Notes','Statement','Tech Briefing' (user editable)
 *
 * Access Control:
 * - visibility = 'global': viewable by all teams in list; selectable per form rules
 * - visibility = 'team': selectable only by teams in teamCommsMaterials when visibility = 'team'
 */
export const commsMaterials = pgTable(
  'comms_materials',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    visibility: varchar('visibility', { length: 50 })
      .notNull()
      .default('global'),
    releaseTypeId: integer('release_type_id').references(() => releaseTypes.id),
    isActive: boolean('is_active').notNull().default(true),
    description: text('description'),
    createdDateTime: timestamp('created_date_time', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    lastUpdatedDateTime: timestamp('last_updated_date_time', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastUpdatedBy: integer('last_updated_by')
      .notNull()
      .references(() => users.id),
  },
  (table) => [
    uniqueIndex('comms_materials_normalized_name_unique').on(
      normalizedLookupName(table.name)
    ),
    uniqueIndex('comms_materials_release_type_id_unique')
      .on(table.releaseTypeId)
      .where(sql`${table.releaseTypeId} IS NOT NULL`),
  ]
);

/**
 * TranslatedLanguage lookup table - Languages for translations (user-editable list).
 * shortcode: BCP 47 language tag for display, APIs, and external integrations (e.g. Nexus culture).
 */
export const translatedLanguages = pgTable(
  'translated_languages',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }).notNull(),
    /** BCP 47 language tag (e.g. fr, zh-Hans) */
    shortcode: varchar('shortcode', { length: 15 }),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    description: text('description'),
    createdDateTime: timestamp('created_date_time', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id),
    lastUpdatedDateTime: timestamp('last_updated_date_time', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
    lastUpdatedBy: integer('last_updated_by')
      .notNull()
      .references(() => users.id),
  },
  (table) => ({
    normalizedNameUnique: uniqueIndex(
      'translated_languages_normalized_name_unique'
    ).on(normalizedLookupName(table.name)),
  })
);

/**
 * News Release Origin lookup table - News release origins
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/NROrigin.cs (legacy entity name)
 */
export const newsReleaseOrigins = pgTable('news_release_origins', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  description: text('description'),
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

/**
 * Sector lookup table - Government sectors
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/Sector.cs
 */
export const sectors = pgTable('sectors', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  description: text('description'),
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

/**
 * NewsReleaseDistribution lookup table - News release distribution types
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/NRDistribution.cs
 */
export const newsReleaseDistributions = pgTable('news_release_distributions', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  description: text('description'),
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

/**
 * PremierRequested lookup table - Premier request types
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/PremierRequested.cs
 */
export const premierRequested = pgTable('premier_requested', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 255 }).notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  description: text('description'),
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

/**
 * ActivityFilter table - Saved filter queries for activities
 * Allows users to save and reuse complex filter configurations
 * Inferred from Hub.Legacy/Gcpe.Calendar.Data/Entity/ActivityFilter.cs
 */
export const activityFilters = pgTable('activity_filters', {
  id: serial('id').primaryKey(),
  queryString: varchar('query_string', { length: 300 }), // Query string representing the filter
  name: varchar('name', { length: 200 }), // Name of the saved filter
  sortOrder: integer('sort_order'), // Sort order for display purposes
  isActive: boolean('is_active'), // Whether the filter is active
  createdDateTime: timestamp('created_date_time', { withTimezone: true }), // Date and time the record was created
  createdBy: integer('created_by').references(() => users.id), // User who created the record
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  }), // Date and time the record was last updated
  lastUpdatedBy: integer('last_updated_by').references(() => users.id), // User who last updated the record
  timestamp: timestamp('timestamp', { withTimezone: true })
    .notNull()
    .defaultNow(), // Row version timestamp
});

/**
 * Reports lookup table - Report types and their configuration
 * Defines different report types and their settings
 * Examples: 'look-ahead', 'thirty-sixty-ninety', and future custom reports
 */
export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull().unique(), // Unique identifier like 'look-ahead', 'thirty-sixty-ninety'
  displayName: varchar('display_name', { length: 255 }).notNull(), // User-friendly name like 'Look Ahead', '30/60/90 Day Report'
  sortOrder: integer('sort_order').notNull().default(0),

  // Report active status (boolean, consistent with other lookup tables)
  isActive: boolean('is_active').notNull().default(true),

  // Visibility: 'global' or 'team' (multi-team support deferred to future work)
  visibility: varchar('visibility', { length: 50 }).notNull().default('team'),

  // Report configuration (JSONB).
  // Authoritative shape: ReportConfig in
  //   packages/shared/src/schemas/report-config.schema.ts
  // (Zod schema is the source of truth for validation and TS types; this
  // comment is a quick on-call reference. Update both together.)
  //
  // Top level:
  //   {
  //     fields: string[],                         // report-level field whitelist
  //     globalFilter?: FilterConfig,              // applied to all activities
  //     printTemplate?: string,                   // e.g. 'lookAheadV1'; falls back to reports.name
  //     sections: ReportSection[],
  //   }
  //
  // FilterConfig:
  //   { status?: string[], category?: string[], tags?: string[],
  //     dateRange?: { start: string, end: string },
  //     lookAheadSection?: string }               // bucket key (e.g. 'events', 'issues')
  // Section filters augment/override globalFilter (section wins on per-key overlap).
  //
  // ReportSection:
  //   {
  //     id: string,                               // stable, referenced by activities
  //     name: string,                             // canonical id-style label
  //     uiDisplayName?: string,                   // short label for activity form/filter UI
  //     reportDisplayName?: string,               // longer label for cover/section heading
  //     legendColor?: string,                     // '#RRGGBB' or '#RGB' swatch
  //     order: number,                            // ascending sort within report
  //     filter?: FilterConfig,                    // section-specific filter overrides
  //     fields?: string[],                        // optional per-section fields override
  //     printPerDayColumnHeaderRepeat?: boolean,  // per-day date row + cloned column header band
  //                                               // (look-ahead print rollup; opt-in, defaults to false)
  //     printOmitReleaseColumn?: boolean,         // hide Release column; widen Activity details (print/PDF)
  //   }
  config: jsonb('config'),

  description: text('description'), // Optional description of the report

  // Audit fields
  createdDateTime: timestamp('created_date_time', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdBy: integer('created_by')
    .notNull()
    .references(() => users.id),
  lastUpdatedDateTime: timestamp('last_updated_date_time', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
  lastUpdatedBy: integer('last_updated_by')
    .notNull()
    .references(() => users.id),
});

// Relations for lookup tables
// Note: Reverse relations are defined in activity.ts to avoid circular dependencies
export const governmentRepresentativesRelations = relations(
  governmentRepresentatives,
  ({ one }) => ({
    /** Ministry that designates this rep as its minister (via ministries.minister_government_rep_id). */
    ministryAsPortfolio: one(ministries, {
      fields: [governmentRepresentatives.id],
      references: [ministries.ministerGovernmentRepId],
    }),
  })
);

export const categoriesRelations = relations(categories, ({ many }) => ({
  teamCategories: many(teamCategories),
}));

export const tagsRelations = relations(tags, ({ many }) => ({
  teamTags: many(teamTags),
}));

export const releaseTypesRelations = relations(releaseTypes, ({ many }) => ({
  commsMaterials: many(commsMaterials),
}));

export const commsMaterialsRelations = relations(
  commsMaterials,
  ({ one, many }) => ({
    releaseType: one(releaseTypes, {
      fields: [commsMaterials.releaseTypeId],
      references: [releaseTypes.id],
    }),
    teamCommsMaterials: many(teamCommsMaterials),
  })
);
