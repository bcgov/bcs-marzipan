import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  activeRecurringLockoutBannerResponseSchema,
  bannerSettingsSchema,
  createResponseWrapperSchema,
  createSystemBannerTemplateRequestSchema,
  recurringLockoutBannerSettingsSchema,
  systemBannerTemplateSchema,
  updateSystemBannerTemplateRequestSchema,
  upsertBannerSettingsRequestSchema,
  upsertRecurringLockoutBannerSettingsRequestSchema,
} from '@corpcal/shared/schemas';

export class UpsertBannerSettingsDto extends createZodDto(
  upsertBannerSettingsRequestSchema
) {}

export class BannerSettingsDto extends createZodDto(bannerSettingsSchema) {}

export class BannerSettingsResponseWrapperDto extends createZodDto(
  createResponseWrapperSchema(bannerSettingsSchema)
) {}

export class BannerSettingsNullableResponseWrapperDto extends createZodDto(
  createResponseWrapperSchema(bannerSettingsSchema.nullable())
) {}

export class UpsertRecurringLockoutBannerSettingsDto extends createZodDto(
  upsertRecurringLockoutBannerSettingsRequestSchema
) {}

export class RecurringLockoutBannerSettingsDto extends createZodDto(
  recurringLockoutBannerSettingsSchema
) {}

export class RecurringLockoutBannerSettingsResponseWrapperDto extends createZodDto(
  createResponseWrapperSchema(recurringLockoutBannerSettingsSchema)
) {}

export class RecurringLockoutBannerSettingsNullableResponseWrapperDto extends createZodDto(
  createResponseWrapperSchema(recurringLockoutBannerSettingsSchema.nullable())
) {}

export class ActiveRecurringLockoutBannerResponseWrapperDto extends createZodDto(
  createResponseWrapperSchema(activeRecurringLockoutBannerResponseSchema)
) {}

export class CreateSystemBannerTemplateDto extends createZodDto(
  createSystemBannerTemplateRequestSchema
) {}

export class UpdateSystemBannerTemplateDto extends createZodDto(
  updateSystemBannerTemplateRequestSchema
) {}

export class SystemBannerTemplateResponseWrapperDto extends createZodDto(
  createResponseWrapperSchema(systemBannerTemplateSchema)
) {}

export class SystemBannerTemplateListResponseWrapperDto extends createZodDto(
  createResponseWrapperSchema(z.array(systemBannerTemplateSchema))
) {}
