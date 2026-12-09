import { z } from 'zod';

const hexColorSchema = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/, 'Must be a valid hex color');

/**
 * Recurring lockout header strip still renders sanitized HTML via SystemBanner.
 */
export const htmlSystemBannerModelSchema = z.object({
  id: z.number().int(),
  isActive: z.boolean(),
  content: z.string(),
  backgroundColor: hexColorSchema,
  textColor: hexColorSchema,
  variant: z.enum(['info', 'warning', 'success']),
  isDismissible: z.boolean(),
  dismissScope: z.enum(['persistent', 'session']),
  startDateTime: z.string().datetime().nullable(),
  endDateTime: z.string().datetime().nullable(),
  createdDateTime: z.string().datetime(),
  lastUpdatedDateTime: z.string().datetime(),
});

export type HtmlSystemBannerModel = z.infer<typeof htmlSystemBannerModelSchema>;
