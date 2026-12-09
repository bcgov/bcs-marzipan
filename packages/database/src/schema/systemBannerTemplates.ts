import { sql } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './user';

export const systemBannerTemplates = pgTable(
  'system_banner_templates',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 80 }).notNull(),
    bodyRichText: text('body_rich_text').notNull(),
    appearancePreset: varchar('appearance_preset', { length: 32 })
      .notNull()
      .default('brand'),
    icon: varchar('icon', { length: 32 }).notNull().default('info'),
    customBackgroundColor: varchar('custom_background_color', { length: 20 }),
    primaryActionLabel: varchar('primary_action_label', { length: 32 }),
    primaryActionHref: text('primary_action_href'),
    primaryActionLinkKind: varchar('primary_action_link_kind', { length: 16 }),
    secondaryActionLabel: varchar('secondary_action_label', { length: 32 }),
    secondaryActionHref: text('secondary_action_href'),
    secondaryActionLinkKind: varchar('secondary_action_link_kind', {
      length: 16,
    }),
    isDismissible: boolean('is_dismissible').notNull().default(true),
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
    nameNormalizedUnique: uniqueIndex(
      'system_banner_templates_name_normalized_unique'
    ).on(sql`lower(trim(${table.name}))`),
  })
);
