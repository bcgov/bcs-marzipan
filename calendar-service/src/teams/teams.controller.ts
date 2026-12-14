import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { PERMISSIONS, type AuthUser } from '@corpcal/shared';
import type {
  CommsContactCandidate,
  TeamDetail,
  TeamHistoryEntry,
  TeamListItem,
} from '@corpcal/shared/api/types';
import {
  createTeamBodySchema,
  reorderTeamsRequestSchema,
  teamDetailQuerySchema,
  teamListQuerySchema,
  updateTeamBodySchema,
  type TeamDetailQuery,
  type TeamListQuery,
} from '@corpcal/shared/schemas';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ApiZodQueries } from '../common/swagger/zod-query.openapi';
import {
  RequireAnyPermission,
  RequirePermission,
} from '../policy/decorators/require-permission.decorator';
import {
  CreateTeamDto,
  ReorderTeamsDto,
  TeamDetailResponseWrapperDto,
  TeamHistoryResponseWrapperDto,
  TeamListResponseWrapperDto,
  UpdateTeamDto,
} from './dto/teams.dto';
import { TeamsService } from './teams.service';

@ApiTags('teams')
@Controller('teams')
@RequirePermission('teams.view')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @ApiOperation({
    summary: 'List teams',
    description: 'Returns all teams with member count and optional ministry.',
  })
  @ApiZodQueries(teamListQuerySchema)
  @ApiResponse({
    status: 200,
    description: 'List of teams',
    type: TeamListResponseWrapperDto,
  })
  @Get()
  async findAll(
    @Query(new ZodValidationPipe(teamListQuerySchema))
    query: TeamListQuery = {}
  ): Promise<{ success: boolean; data: TeamListItem[] }> {
    const active =
      query?.activeOnly === undefined || query.activeOnly === 'true';
    const data = await this.teamsService.findAll(active);
    return { success: true, data };
  }

  @ApiOperation({
    summary: 'List teams for lead team dropdown',
    description:
      "Returns teams the current user may choose as activity lead team: user's teams, or (with activities.create.any) all active teams so any activity's lead team can be displayed and selected.",
  })
  @ApiResponse({
    status: 200,
    description: 'List of teams for lead team select',
    type: TeamListResponseWrapperDto,
  })
  @RequireAnyPermission(
    PERMISSIONS.ACTIVITIES.CREATE,
    PERMISSIONS.ACTIVITIES.EDIT
  )
  @Get('lead-options')
  async getLeadOptions(
    @CurrentUser() user: AuthUser
  ): Promise<{ success: boolean; data: TeamListItem[] }> {
    const hasCreateAny = user.permissions?.includes(
      PERMISSIONS.ACTIVITIES.CREATE_ANY
    );
    const data = await this.teamsService.findLeadOptions(
      user.teamIds ?? [],
      hasCreateAny ?? false
    );
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Set team display order for activity pickers' })
  @ApiResponse({ status: 200, description: 'Order saved' })
  @ApiBody({ type: ReorderTeamsDto })
  @RequirePermission('teams.edit')
  @Put('order')
  async reorderTeams(
    @Body(new ZodValidationPipe(reorderTeamsRequestSchema))
    body: ReorderTeamsDto,
    @CurrentUser() user: AuthUser
  ): Promise<{ success: boolean }> {
    await this.teamsService.reorderTeams(body.ids, user.id);
    return { success: true };
  }

  @ApiOperation({
    summary: 'List eligible comms contact candidates for a team',
    description:
      'Returns active members of the given team whose role grants activities.edit. ' +
      "Restricted to the caller's teams unless the caller has activities.create.any " +
      'or users.transfer_activities.',
  })
  @ApiParam({ name: 'teamId', description: 'Lead team ID' })
  @ApiResponse({
    status: 200,
    description: 'List of eligible comms contacts',
  })
  @ApiResponse({
    status: 403,
    description:
      'Caller is not a member of this team and cannot access cross-team candidates',
  })
  @RequireAnyPermission(
    PERMISSIONS.ACTIVITIES.CREATE,
    PERMISSIONS.ACTIVITIES.EDIT,
    PERMISSIONS.USERS.TRANSFER_ACTIVITIES
  )
  @Get(':teamId/comms-contact-candidates')
  async getCommsContactCandidates(
    @Param('teamId', ParseIntPipe) teamId: number,
    @CurrentUser() user: AuthUser
  ): Promise<{ success: boolean; data: CommsContactCandidate[] }> {
    const canViewAnyTeam =
      user.permissions?.includes(PERMISSIONS.ACTIVITIES.CREATE_ANY) ||
      user.permissions?.includes(PERMISSIONS.USERS.TRANSFER_ACTIVITIES);
    const data = await this.teamsService.findCommsContactCandidates(
      teamId,
      user.teamIds ?? [],
      canViewAnyTeam ?? false
    );
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Get team by ID' })
  @ApiParam({ name: 'teamId', description: 'Team ID' })
  @ApiZodQueries(teamDetailQuerySchema)
  @ApiResponse({
    status: 200,
    description: 'Team details. Returns data: null when team is not found.',
    type: TeamDetailResponseWrapperDto,
  })
  @Get(':teamId')
  async findOne(
    @Param('teamId', ParseIntPipe) teamId: number,
    @Query(new ZodValidationPipe(teamDetailQuerySchema))
    query: TeamDetailQuery = {}
  ): Promise<{ success: boolean; data: TeamDetail | null }> {
    const data = await this.teamsService.findOne(
      teamId,
      query?.includeInactiveMembers === 'true'
    );
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Create team' })
  @ApiBody({ type: CreateTeamDto })
  @ApiResponse({
    status: 201,
    description: 'Team created',
    type: TeamDetailResponseWrapperDto,
  })
  @RequirePermission('teams.create')
  @Post()
  async create(
    @Body(new ZodValidationPipe(createTeamBodySchema)) dto: CreateTeamDto,
    @CurrentUser() user: AuthUser
  ): Promise<{ success: boolean; data: TeamDetail }> {
    const data = await this.teamsService.create(dto, user.id);
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Update team' })
  @ApiParam({ name: 'teamId', description: 'Team ID' })
  @ApiBody({ type: UpdateTeamDto })
  @ApiResponse({
    status: 200,
    description: 'Team updated',
    type: TeamDetailResponseWrapperDto,
  })
  @ApiResponse({ status: 404, description: 'Team not found' })
  @RequirePermission('teams.edit')
  @Patch(':teamId')
  async update(
    @Param('teamId', ParseIntPipe) teamId: number,
    @Body(new ZodValidationPipe(updateTeamBodySchema)) dto: UpdateTeamDto,
    @CurrentUser() user: AuthUser
  ): Promise<{ success: boolean; data: TeamDetail }> {
    const data = await this.teamsService.update(teamId, dto, user.id);
    return { success: true, data };
  }

  @ApiOperation({ summary: 'Get team change history' })
  @ApiParam({ name: 'teamId', description: 'Team ID' })
  @ApiResponse({
    status: 200,
    description: 'Team history entries',
    type: TeamHistoryResponseWrapperDto,
  })
  @ApiResponse({ status: 404, description: 'Team not found' })
  @Get(':teamId/history')
  async getHistory(
    @Param('teamId', ParseIntPipe) teamId: number
  ): Promise<{ success: boolean; data: TeamHistoryEntry[] }> {
    const data = await this.teamsService.getTeamHistory(teamId);
    return { success: true, data };
  }
}
