import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import {
  PERMISSIONS,
  type AuthUser,
  type ResponseWrapper,
} from '@corpcal/shared';
import type { SystemBannerTemplate } from '@corpcal/shared/api/types';
import {
  createSystemBannerTemplateRequestSchema,
  updateSystemBannerTemplateRequestSchema,
} from '@corpcal/shared/schemas';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  CreateSystemBannerTemplateDto,
  SystemBannerTemplateListResponseWrapperDto,
  SystemBannerTemplateResponseWrapperDto,
  UpdateSystemBannerTemplateDto,
} from '../common/dto';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { RequirePermission } from '../policy/decorators/require-permission.decorator';
import { assertSystemBannerCustomPresetAllowed } from './banner-custom-preset.guard';
import { BannerTemplateService } from './banner-template.service';

const BANNER_TEMPLATES_READ_FORBIDDEN_DESCRIPTION =
  'Caller lacks settings.manage.system_banner permission.';

const BANNER_TEMPLATES_WRITE_FORBIDDEN_DESCRIPTION =
  'Caller lacks settings.manage.system_banner permission, or non-system administrators cannot use the custom appearance preset.';

@ApiTags('banner')
@Controller('banner/templates')
@RequirePermission(PERMISSIONS.SETTINGS.MANAGE_SYSTEM_BANNER)
export class BannerTemplatesController {
  constructor(private readonly bannerTemplateService: BannerTemplateService) {}

  @ApiOperation({ summary: 'List system banner templates' })
  @ApiResponse({
    status: 200,
    description: 'Templates retrieved successfully',
    type: SystemBannerTemplateListResponseWrapperDto,
  })
  @ApiResponse({
    status: 403,
    description: BANNER_TEMPLATES_READ_FORBIDDEN_DESCRIPTION,
  })
  @Get()
  async listTemplates(): Promise<ResponseWrapper<SystemBannerTemplate[]>> {
    const data = await this.bannerTemplateService.listTemplates();
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Get a system banner template' })
  @ApiResponse({
    status: 200,
    description: 'Template retrieved successfully',
    type: SystemBannerTemplateResponseWrapperDto,
  })
  @ApiResponse({
    status: 403,
    description: BANNER_TEMPLATES_READ_FORBIDDEN_DESCRIPTION,
  })
  @Get(':id')
  async getTemplate(
    @Param('id', ParseIntPipe) id: number
  ): Promise<ResponseWrapper<SystemBannerTemplate>> {
    const data = await this.bannerTemplateService.getTemplate(id);
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Create a system banner template' })
  @ApiResponse({
    status: 201,
    description: 'Template created successfully',
    type: SystemBannerTemplateResponseWrapperDto,
  })
  @ApiResponse({
    status: 403,
    description: BANNER_TEMPLATES_WRITE_FORBIDDEN_DESCRIPTION,
  })
  @ApiBody({ type: CreateSystemBannerTemplateDto })
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createTemplate(
    @Body(new ZodValidationPipe(createSystemBannerTemplateRequestSchema))
    body: CreateSystemBannerTemplateDto,
    @CurrentUser() user: AuthUser
  ): Promise<ResponseWrapper<SystemBannerTemplate>> {
    assertSystemBannerCustomPresetAllowed(user, body.appearancePreset);
    const data = await this.bannerTemplateService.createTemplate(body, user.id);
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Update a system banner template' })
  @ApiResponse({
    status: 200,
    description: 'Template updated successfully',
    type: SystemBannerTemplateResponseWrapperDto,
  })
  @ApiResponse({
    status: 403,
    description: BANNER_TEMPLATES_WRITE_FORBIDDEN_DESCRIPTION,
  })
  @ApiBody({ type: UpdateSystemBannerTemplateDto })
  @Patch(':id')
  async updateTemplate(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(updateSystemBannerTemplateRequestSchema))
    body: UpdateSystemBannerTemplateDto,
    @CurrentUser() user: AuthUser
  ): Promise<ResponseWrapper<SystemBannerTemplate>> {
    assertSystemBannerCustomPresetAllowed(user, body.appearancePreset);
    const data = await this.bannerTemplateService.updateTemplate(
      id,
      body,
      user.id
    );
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Delete a system banner template' })
  @ApiResponse({
    status: 200,
    description: 'Template deleted successfully',
  })
  @ApiResponse({
    status: 403,
    description: BANNER_TEMPLATES_READ_FORBIDDEN_DESCRIPTION,
  })
  @Delete(':id')
  async deleteTemplate(
    @Param('id', ParseIntPipe) id: number
  ): Promise<ResponseWrapper<null>> {
    await this.bannerTemplateService.deleteTemplate(id);
    return { success: true, data: null };
  }
}
