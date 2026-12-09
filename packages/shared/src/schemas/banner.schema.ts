import { z } from 'zod';

import { normalizeBannerAction } from '../banner/action-normalize';
import { BANNER_ICON_KEYS } from '../banner/icons';
import {
  deriveBannerLinkKind,
  isRelaxedBannerInternalPath,
} from '../banner/link-kind';
import { BANNER_APPEARANCE_PRESETS } from '../banner/presets';
import { BANNER_SCHEDULE_KINDS } from '../banner/schedule';
import { timeOfDayToMinutes } from '../recurring-edit-lockout';
import {
  ACTIVITY_RICH_TEXT_MAX_BYTES,
  isActivityRichTextStorageRefine,
  plainTextFromActivityRichField,
} from '../utils/activity-rich-text';
import { zodConstraintIssueParams } from '../validation/zod-issue-kind';

const hexColorSchema = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/, 'Must be a valid hex color');

const timeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must be in HH:mm format');

export const bannerScheduleKindSchema = z.enum(BANNER_SCHEDULE_KINDS);

const bannerScheduleCalendarDateSchema = z.string().date().nullable();

const nullableTimeOfDaySchema = timeOfDaySchema.nullable();

/** Recurring lockout banner plain-text templates still use this limit. */
export const BANNER_CONTENT_MAX_LENGTH = 500;

export const BANNER_BODY_PLAIN_TEXT_MAX_LENGTH = 200;
export const BANNER_CTA_LABEL_MAX_LENGTH = 20;

export const SYSTEM_BANNER_TEMPLATE_MAX_COUNT = 10;
export const SYSTEM_BANNER_TEMPLATE_NAME_MAX_LENGTH = 80;

export const DEFAULT_RECURRING_EDIT_LOCKOUT_START_TIME = '15:00';
export const DEFAULT_RECURRING_EDIT_LOCKOUT_END_TIME = '23:59';
export const DEFAULT_RECURRING_EDIT_LOCKOUT_BANNER_LEAD_MINUTES = 30;
export const DEFAULT_RECURRING_EDIT_LOCKOUT_COUNTDOWN_LEAD_MINUTES = 3;

const recurringLockoutBannerContentSchema = z
  .string()
  .trim()
  .min(1, 'Banner content is required')
  .max(
    BANNER_CONTENT_MAX_LENGTH,
    `Banner content must be ${BANNER_CONTENT_MAX_LENGTH} characters or fewer`
  );

const bannerLinkKindSchema = z.enum(['internal', 'external']);

export const bannerActionSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Button label is required')
    .max(
      BANNER_CTA_LABEL_MAX_LENGTH,
      `Button label must be ${BANNER_CTA_LABEL_MAX_LENGTH} characters or fewer`
    ),
  href: z.string().trim().min(1, 'Link URL or path is required'),
  linkKind: bannerLinkKindSchema,
});

const nullableBannerActionSchema = bannerActionSchema.nullable();

const bannerBodyRichTextSchema = z
  .string()
  .max(ACTIVITY_RICH_TEXT_MAX_BYTES)
  .refine(isActivityRichTextStorageRefine, {
    message: 'Body must be valid rich text',
    ...zodConstraintIssueParams(),
  })
  .refine(
    (value) =>
      plainTextFromActivityRichField(value).trim().length > 0 &&
      plainTextFromActivityRichField(value).length <=
        BANNER_BODY_PLAIN_TEXT_MAX_LENGTH,
    {
      message: `Banner body must be 1–${BANNER_BODY_PLAIN_TEXT_MAX_LENGTH} characters`,
      ...zodConstraintIssueParams(),
    }
  );

const bannerAppearancePresetSchema = z.enum(BANNER_APPEARANCE_PRESETS);
const bannerIconSchema = z.enum(BANNER_ICON_KEYS);

export const bannerSettingsSchema = z.object({
  id: z.number().int(),
  isActive: z.boolean(),
  bodyRichText: z.string(),
  appearancePreset: bannerAppearancePresetSchema,
  icon: bannerIconSchema,
  customBackgroundColor: hexColorSchema.nullable(),
  backgroundColor: hexColorSchema,
  textColor: hexColorSchema,
  primaryAction: nullableBannerActionSchema,
  secondaryAction: nullableBannerActionSchema,
  isDismissible: z.boolean(),
  scheduleKind: bannerScheduleKindSchema,
  scheduleStartDate: bannerScheduleCalendarDateSchema,
  scheduleEndDate: bannerScheduleCalendarDateSchema,
  dailyStartTimeOfDay: nullableTimeOfDaySchema,
  dailyEndTimeOfDay: nullableTimeOfDaySchema,
  createdDateTime: z.string().datetime(),
  lastUpdatedDateTime: z.string().datetime(),
});

function refineBannerAction(
  action: z.infer<typeof bannerActionSchema> | null,
  pathPrefix: string,
  ctx: z.RefinementCtx
): void {
  if (!action) {
    return;
  }

  const derivedKind = deriveBannerLinkKind(action.href);

  if (derivedKind !== action.linkKind) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [pathPrefix, 'linkKind'],
      message: 'Link kind does not match URL or path',
    });
  }

  if (action.linkKind === 'internal') {
    if (action.href.includes('\\')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [pathPrefix, 'href'],
        message: 'In-app link cannot contain backslashes',
      });
      return;
    }
    if (!isRelaxedBannerInternalPath(action.href)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [pathPrefix, 'href'],
        message: 'In-app link must start with /',
      });
    }
    return;
  }

  try {
    const url = new URL(action.href);
    if (url.protocol !== 'https:' && url.protocol !== 'mailto:') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [pathPrefix, 'href'],
        message: 'External link must use https or mailto',
      });
    }
  } catch {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [pathPrefix, 'href'],
      message: 'External link must be a valid URL',
    });
  }
}

function refineBannerAppearance(
  value: {
    appearancePreset: z.infer<typeof bannerAppearancePresetSchema>;
    customBackgroundColor: string | null;
  },
  ctx: z.RefinementCtx
): void {
  if (value.appearancePreset === 'custom') {
    if (!value.customBackgroundColor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customBackgroundColor'],
        message: 'Custom background colour is required',
      });
    }
    return;
  }

  if (value.customBackgroundColor !== null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['customBackgroundColor'],
      message: 'Custom background is only allowed for the custom preset',
    });
  }
}

const systemBannerTemplateNameSchema = z
  .string()
  .trim()
  .min(1, 'Template name is required')
  .max(
    SYSTEM_BANNER_TEMPLATE_NAME_MAX_LENGTH,
    `Template name must be ${SYSTEM_BANNER_TEMPLATE_NAME_MAX_LENGTH} characters or fewer`
  );

const bannerTemplateContentFieldsSchema = z.object({
  bodyRichText: bannerBodyRichTextSchema,
  appearancePreset: bannerAppearancePresetSchema.default('brand'),
  icon: bannerIconSchema.default('info'),
  customBackgroundColor: hexColorSchema.nullable().default(null),
  primaryAction: nullableBannerActionSchema.default(null),
  secondaryAction: nullableBannerActionSchema.default(null),
  isDismissible: z.boolean(),
});

function refineBannerTemplateContent(
  value: z.infer<typeof bannerTemplateContentFieldsSchema>,
  ctx: z.RefinementCtx
): void {
  refineBannerAppearance(value, ctx);
  refineBannerAction(value.primaryAction, 'primaryAction', ctx);
  refineBannerAction(value.secondaryAction, 'secondaryAction', ctx);
}

function withNormalizedBannerActions<
  T extends z.infer<typeof bannerTemplateContentFieldsSchema>,
>(value: T): T {
  return {
    ...value,
    primaryAction: normalizeBannerAction(value.primaryAction),
    secondaryAction: normalizeBannerAction(value.secondaryAction),
  };
}

export const bannerTemplateContentSchema = bannerTemplateContentFieldsSchema
  .transform(withNormalizedBannerActions)
  .superRefine(refineBannerTemplateContent);

export const systemBannerTemplateSchema = z.object({
  id: z.number().int(),
  name: systemBannerTemplateNameSchema,
  bodyRichText: z.string(),
  appearancePreset: bannerAppearancePresetSchema,
  icon: bannerIconSchema,
  customBackgroundColor: hexColorSchema.nullable(),
  backgroundColor: hexColorSchema,
  textColor: hexColorSchema,
  primaryAction: nullableBannerActionSchema,
  secondaryAction: nullableBannerActionSchema,
  isDismissible: z.boolean(),
  createdDateTime: z.string().datetime(),
  lastUpdatedDateTime: z.string().datetime(),
});

export const createSystemBannerTemplateRequestSchema =
  bannerTemplateContentFieldsSchema
    .extend({
      name: systemBannerTemplateNameSchema,
    })
    .transform(withNormalizedBannerActions)
    .superRefine(refineBannerTemplateContent);

export const updateSystemBannerTemplateRequestSchema =
  createSystemBannerTemplateRequestSchema;

function refineBannerSchedule(
  value: {
    scheduleKind: z.infer<typeof bannerScheduleKindSchema>;
    scheduleStartDate: string | null;
    scheduleEndDate: string | null;
    dailyStartTimeOfDay: string | null;
    dailyEndTimeOfDay: string | null;
  },
  ctx: z.RefinementCtx
): void {
  if (value.scheduleKind === 'none') {
    if (
      value.scheduleStartDate ||
      value.scheduleEndDate ||
      value.dailyStartTimeOfDay ||
      value.dailyEndTimeOfDay
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduleKind'],
        message: 'Clear schedule dates and times when schedule is not set',
      });
    }
    return;
  }

  if (value.scheduleKind === 'date_range') {
    if (!value.scheduleStartDate && !value.scheduleEndDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduleStartDate'],
        message: 'Set at least a start or end date',
      });
    }
    if (value.dailyStartTimeOfDay || value.dailyEndTimeOfDay) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dailyStartTimeOfDay'],
        message: 'Daily times are only used for daily schedule',
      });
    }
    if (
      value.scheduleStartDate &&
      value.scheduleEndDate &&
      value.scheduleEndDate < value.scheduleStartDate
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduleEndDate'],
        message: 'End date must be on or after start date',
      });
    }
    return;
  }

  if (value.scheduleKind === 'daily') {
    if (!value.dailyStartTimeOfDay || !value.dailyEndTimeOfDay) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dailyStartTimeOfDay'],
        message: 'Daily start and end times are required',
      });
    } else if (
      timeOfDayToMinutes(value.dailyEndTimeOfDay) <=
      timeOfDayToMinutes(value.dailyStartTimeOfDay)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dailyEndTimeOfDay'],
        message: 'Daily end time must be after start time',
      });
    }
    if (
      value.scheduleStartDate &&
      value.scheduleEndDate &&
      value.scheduleEndDate < value.scheduleStartDate
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduleEndDate'],
        message: 'End date must be on or after start date',
      });
    }
  }
}

export const upsertBannerSettingsRequestSchema = z
  .object({
    isActive: z.boolean(),
    bodyRichText: bannerBodyRichTextSchema,
    appearancePreset: bannerAppearancePresetSchema.default('brand'),
    icon: bannerIconSchema.default('info'),
    customBackgroundColor: hexColorSchema.nullable().default(null),
    primaryAction: nullableBannerActionSchema.default(null),
    secondaryAction: nullableBannerActionSchema.default(null),
    isDismissible: z.boolean(),
    scheduleKind: bannerScheduleKindSchema.default('none'),
    scheduleStartDate: bannerScheduleCalendarDateSchema.default(null),
    scheduleEndDate: bannerScheduleCalendarDateSchema.default(null),
    dailyStartTimeOfDay: nullableTimeOfDaySchema.default(null),
    dailyEndTimeOfDay: nullableTimeOfDaySchema.default(null),
  })
  .transform((value) => ({
    ...value,
    primaryAction: normalizeBannerAction(value.primaryAction),
    secondaryAction: normalizeBannerAction(value.secondaryAction),
  }))
  .superRefine((value, ctx) => {
    refineBannerSchedule(value, ctx);
    refineBannerAppearance(value, ctx);
    refineBannerAction(value.primaryAction, 'primaryAction', ctx);
    refineBannerAction(value.secondaryAction, 'secondaryAction', ctx);
  });

export const recurringLockoutBannerSettingsSchema = z.object({
  id: z.number().int(),
  isActive: z.boolean(),
  leadContent: z.string(),
  activeContent: z.string(),
  backgroundColor: hexColorSchema,
  textColor: hexColorSchema,
  variant: z.enum(['info', 'warning', 'success']),
  startTimeOfDay: timeOfDaySchema,
  endTimeOfDay: timeOfDaySchema,
  bannerLeadMinutes: z
    .number()
    .int()
    .min(0)
    .max(24 * 60),
  editCountdownLeadMinutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60),
  createdDateTime: z.string().datetime(),
  lastUpdatedDateTime: z.string().datetime(),
});

export const activeRecurringLockoutBannerSchema =
  recurringLockoutBannerSettingsSchema.extend({
    content: z.string(),
    phase: z.enum(['lead-up', 'active']),
  });

export const recurringLockoutBannerScheduleSchema = z.object({
  isActive: z.boolean(),
  startTimeOfDay: timeOfDaySchema,
  endTimeOfDay: timeOfDaySchema,
  bannerLeadMinutes: z
    .number()
    .int()
    .min(0)
    .max(24 * 60),
  editCountdownLeadMinutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60),
});

export const activeRecurringLockoutBannerResponseSchema = z.object({
  banner: activeRecurringLockoutBannerSchema.nullable(),
  schedule: recurringLockoutBannerScheduleSchema.nullable(),
});

export const upsertRecurringLockoutBannerSettingsRequestSchema = z
  .object({
    isActive: z.boolean(),
    leadContent: recurringLockoutBannerContentSchema,
    activeContent: recurringLockoutBannerContentSchema,
    backgroundColor: hexColorSchema,
    textColor: hexColorSchema,
    variant: z.enum(['info', 'warning', 'success']).default('warning'),
    startTimeOfDay: timeOfDaySchema.default(
      DEFAULT_RECURRING_EDIT_LOCKOUT_START_TIME
    ),
    endTimeOfDay: timeOfDaySchema.default(
      DEFAULT_RECURRING_EDIT_LOCKOUT_END_TIME
    ),
    bannerLeadMinutes: z
      .number()
      .int()
      .min(0, 'Banner lead time must be 0 or greater')
      .max(24 * 60, 'Banner lead time cannot exceed 1440 minutes')
      .default(DEFAULT_RECURRING_EDIT_LOCKOUT_BANNER_LEAD_MINUTES),
    editCountdownLeadMinutes: z
      .number()
      .int()
      .min(1, 'Edit countdown lead time must be at least 1 minute')
      .max(24 * 60, 'Edit countdown lead time cannot exceed 1440 minutes')
      .default(DEFAULT_RECURRING_EDIT_LOCKOUT_COUNTDOWN_LEAD_MINUTES),
  })
  .superRefine((value, ctx) => {
    if (
      timeOfDayToMinutes(value.endTimeOfDay) <=
      timeOfDayToMinutes(value.startTimeOfDay)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTimeOfDay'],
        message: 'End time must be after start time',
      });
    }
  });

export type BannerAction = z.infer<typeof bannerActionSchema>;
export type BannerSettings = z.infer<typeof bannerSettingsSchema>;
export type UpsertBannerSettingsBody = z.infer<
  typeof upsertBannerSettingsRequestSchema
>;
export type BannerTemplateContent = z.infer<typeof bannerTemplateContentSchema>;
export type SystemBannerTemplate = z.infer<typeof systemBannerTemplateSchema>;
export type CreateSystemBannerTemplateBody = z.infer<
  typeof createSystemBannerTemplateRequestSchema
>;
export type UpdateSystemBannerTemplateBody = z.infer<
  typeof updateSystemBannerTemplateRequestSchema
>;
export type RecurringLockoutBannerSettings = z.infer<
  typeof recurringLockoutBannerSettingsSchema
>;
export type ActiveRecurringLockoutBanner = z.infer<
  typeof activeRecurringLockoutBannerSchema
>;
export type RecurringLockoutBannerSchedule = z.infer<
  typeof recurringLockoutBannerScheduleSchema
>;
export type ActiveRecurringLockoutBannerResponse = z.infer<
  typeof activeRecurringLockoutBannerResponseSchema
>;
export type UpsertRecurringLockoutBannerSettingsBody = z.infer<
  typeof upsertRecurringLockoutBannerSettingsRequestSchema
>;
