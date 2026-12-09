import {
  boolean,
  date,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

import { users } from './user';

export const bannerSettings = pgTable('banner_settings', {
  id: serial('id').primaryKey(),
  isActive: boolean('is_active').notNull().default(false),
  bodyRichText: text('body_rich_text').notNull(),
  appearancePreset: varchar('appearance_preset', { length: 32 })
    .notNull()
    .default('brand'),
  icon: varchar('icon', { length: 32 }).notNull().default('info'),
  customBackgroundColor: varchar('custom_background_color', { length: 20 }),
  backgroundColor: varchar('background_color', { length: 20 })
    .notNull()
    .default('#003366'),
  textColor: varchar('text_color', { length: 20 }).notNull().default('#FFFFFF'),
  primaryActionLabel: varchar('primary_action_label', { length: 32 }),
  primaryActionHref: text('primary_action_href'),
  primaryActionLinkKind: varchar('primary_action_link_kind', { length: 16 }),
  secondaryActionLabel: varchar('secondary_action_label', { length: 32 }),
  secondaryActionHref: text('secondary_action_href'),
  secondaryActionLinkKind: varchar('secondary_action_link_kind', {
    length: 16,
  }),
  isDismissible: boolean('is_dismissible').notNull().default(true),
  scheduleKind: varchar('schedule_kind', { length: 16 })
    .notNull()
    .default('none'),
  scheduleStartDate: date('schedule_start_date'),
  scheduleEndDate: date('schedule_end_date'),
  dailyStartTimeOfDay: varchar('daily_start_time_of_day', { length: 5 }),
  dailyEndTimeOfDay: varchar('daily_end_time_of_day', { length: 5 }),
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
