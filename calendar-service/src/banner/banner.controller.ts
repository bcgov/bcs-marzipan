import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import {
  PERMISSIONS,
  type AuthUser,
  type ResponseWrapper,
} from '@corpcal/shared';
import type {
  ActiveRecurringLockoutBannerResponse,
  BannerSettings,
  RecurringLockoutBannerSettings,
} from '@corpcal/shared/api/types';
import {
  upsertBannerSettingsRequestSchema,
  upsertRecurringLockoutBannerSettingsRequestSchema,
} from '@corpcal/shared/schemas';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  ActiveRecurringLockoutBannerResponseWrapperDto,
  BannerSettingsNullableResponseWrapperDto,
  BannerSettingsResponseWrapperDto,
  RecurringLockoutBannerSettingsNullableResponseWrapperDto,
  RecurringLockoutBannerSettingsResponseWrapperDto,
  UpsertBannerSettingsDto,
  UpsertRecurringLockoutBannerSettingsDto,
} from '../common/dto';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequirePermission } from '../policy/decorators/require-permission.decorator';
import { assertSystemBannerCustomPresetAllowed } from './banner-custom-preset.guard';
import { BannerService } from './banner.service';

const BANNER_SETTINGS_READ_FORBIDDEN_DESCRIPTION =
  'Caller lacks settings.manage.system_banner permission.';

const BANNER_SETTINGS_WRITE_FORBIDDEN_DESCRIPTION =
  'Caller lacks settings.manage.system_banner permission, or non-system administrators cannot use the custom appearance preset.';

@ApiTags('banner')
@Controller('banner')
export class BannerController {
  constructor(private readonly bannerService: BannerService) {}

  @ApiOperation({
    summary: 'Get active banner',
    description:
      'Returns the currently active and scheduled system banner for authenticated users, or null when no banner should be shown.',
  })
  @ApiResponse({
    status: 200,
    description: 'Active banner retrieved successfully',
    type: BannerSettingsNullableResponseWrapperDto,
  })
  @Get()
  async getActiveBanner(): Promise<ResponseWrapper<BannerSettings | null>> {
    const data = await this.bannerService.getActiveBanner();
    return { success: true, data };
  }

  @ApiOperation({
    summary: 'Get active recurring lockout banner',
    description:
      'Returns the recurring lockout banner when active for the current time of day, plus schedule metadata for client-side boundary refresh.',
  })
  @ApiResponse({
    status: 200,
    description: 'Active recurring lockout banner retrieved successfully',
    type: ActiveRecurringLockoutBannerResponseWrapperDto,
  })
  @Get('recurring-lockout')
  async getActiveRecurringLockoutBanner(): Promise<
    ResponseWrapper<ActiveRecurringLockoutBannerResponse>
  > {
    const data =
      await this.bannerService.getActiveRecurringLockoutBannerState();
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Get current banner settings' })
  @ApiResponse({
    status: 200,
    description: 'Current banner settings retrieved successfully',
    type: BannerSettingsNullableResponseWrapperDto,
  })
  @ApiResponse({
    status: 403,
    description: BANNER_SETTINGS_READ_FORBIDDEN_DESCRIPTION,
  })
  @RequirePermission(PERMISSIONS.SETTINGS.MANAGE_SYSTEM_BANNER)
  @Get('settings')
  async getBannerSettings(): Promise<ResponseWrapper<BannerSettings | null>> {
    const data = await this.bannerService.getCurrentBannerSettings();
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Get recurring lockout banner settings' })
  @ApiResponse({
    status: 200,
    description: 'Recurring lockout banner settings retrieved successfully',
    type: RecurringLockoutBannerSettingsNullableResponseWrapperDto,
  })
  @RequirePermission(PERMISSIONS.SETTINGS.MANAGE_RECURRING_LOCKOUT)
  @Get('recurring-lockout/settings')
  async getRecurringLockoutBannerSettings(): Promise<
    ResponseWrapper<RecurringLockoutBannerSettings | null>
  > {
    const data =
      await this.bannerService.getCurrentRecurringLockoutBannerSettings();
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Create or update banner settings' })
  @ApiResponse({
    status: 200,
    description: 'Banner settings saved successfully',
    type: BannerSettingsResponseWrapperDto,
  })
  @ApiResponse({
    status: 403,
    description: BANNER_SETTINGS_WRITE_FORBIDDEN_DESCRIPTION,
  })
  @ApiBody({ type: UpsertBannerSettingsDto })
  @RequirePermission(PERMISSIONS.SETTINGS.MANAGE_SYSTEM_BANNER)
  @Patch('settings')
  async upsertBannerSettings(
    @Body(new ZodValidationPipe(upsertBannerSettingsRequestSchema))
    body: UpsertBannerSettingsDto,
    @CurrentUser() user: AuthUser
  ): Promise<ResponseWrapper<BannerSettings>> {
    assertSystemBannerCustomPresetAllowed(user, body.appearancePreset);
    const data = await this.bannerService.upsertBannerSettings(body, user.id);
    return { success: true, data };
  }

  @ApiOperation({
    summary: 'Create or update recurring lockout banner settings',
  })
  @ApiResponse({
    status: 200,
    description: 'Recurring lockout banner settings saved successfully',
    type: RecurringLockoutBannerSettingsResponseWrapperDto,
  })
  @ApiBody({ type: UpsertRecurringLockoutBannerSettingsDto })
  @RequirePermission(PERMISSIONS.SETTINGS.MANAGE_RECURRING_LOCKOUT)
  @Patch('recurring-lockout/settings')
  async upsertRecurringLockoutBannerSettings(
    @Body(
      new ZodValidationPipe(upsertRecurringLockoutBannerSettingsRequestSchema)
    )
    body: UpsertRecurringLockoutBannerSettingsDto,
    @CurrentUser() user: AuthUser
  ): Promise<ResponseWrapper<RecurringLockoutBannerSettings>> {
    const data = await this.bannerService.upsertRecurringLockoutBannerSettings(
      body,
      user.id
    );
    return { success: true, data };
  }
}
