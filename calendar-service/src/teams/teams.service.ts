import {
  ConflictException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';

import {
  organizations,
  permissions,
  rolePermissions,
  teamHistory,
  teams,
  users,
  userTeams,
} from '@corpcal/database/schema';
import { resolveUserDisplayName } from '@corpcal/shared';
import type {
  CommsContactCandidate,
  CreateTeamBody,
  HistoryChange,
  TeamDetail,
  TeamHistoryEntry,
  TeamListItem,
  UpdateTeamBody,
} from '@corpcal/shared/api/types';

import { ActivityDisplayIdSyncService } from '../activities/services/activity-display-id-sync.service';
import { loadUserColourKeysByIds } from '../common/user-colour-keys';
import type { DrizzleDbExecutor } from '../database/database.provider';
import { DatabaseService } from '../database/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { sortByStaffName } from '../users/staff-name-sort';

@Injectable()
export class TeamsService {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(forwardRef(() => ActivityDisplayIdSyncService))
    private readonly activityDisplayIdSyncService: ActivityDisplayIdSyncService,
    private readonly notificationsService: NotificationsService
  ) {}

  private async recordTeamHistory(
    teamId: number,
    changedByUserId: number,
    actionType: 'created' | 'updated',
    changes?: HistoryChange[],
    notes?: string | null,
    tx?: DrizzleDbExecutor
  ): Promise<void> {
    const db = tx ?? this.databaseService.db;
    await db.insert(teamHistory).values({
      teamId,
      changedByUserId,
      actionType,
      changes: changes ?? null,
      notes: notes ?? null,
    });
  }

  /**
   * Teams the current user can choose as lead team when creating/editing an activity.
   * Without activities.create.any: only the user's teams. With it: all active teams (so any activity's lead team can be displayed and selected).
   */
  async findLeadOptions(
    userTeamIds: number[],
    hasCreateAny: boolean
  ): Promise<TeamListItem[]> {
    let teamIds: number[];
    if (hasCreateAny) {
      const rows = await this.databaseService.db
        .select({ id: teams.id })
        .from(teams)
        .where(eq(teams.isActive, true));
      teamIds = rows.map((r) => r.id);
    } else {
      if (userTeamIds.length === 0) return [];
      teamIds = userTeamIds;
    }
    if (teamIds.length === 0) return [];
    return this.findManyByIds(teamIds);
  }

  /**
   * Active members of a team whose role grants `activities.edit`.
   * Shared by comms candidate list and eligible-id set.
   */
  private async fetchCommsEligibleUsersForTeam(teamId: number): Promise<
    Array<{
      id: number;
      displayName: string | null;
      adDisplayName: string | null;
      adUsername: string | null;
      adEmail: string | null;
    }>
  > {
    return this.databaseService.db
      .select({
        id: users.id,
        displayName: users.displayName,
        adDisplayName: users.adDisplayName,
        adUsername: users.adUsername,
        adEmail: users.adEmail,
      })
      .from(userTeams)
      .innerJoin(users, eq(users.id, userTeams.userId))
      .innerJoin(
        rolePermissions,
        and(
          eq(rolePermissions.roleId, users.roleId),
          eq(rolePermissions.isActive, true)
        )
      )
      .innerJoin(
        permissions,
        and(
          eq(permissions.id, rolePermissions.permissionId),
          eq(permissions.key, 'activities.edit')
        )
      )
      .where(
        and(
          eq(userTeams.teamId, teamId),
          eq(userTeams.isActive, true),
          eq(users.isActive, true)
        )
      );
  }

  /**
   * Active members of a team whose role grants activities.edit.
   * Used to populate the Comms contacts dropdown.
   */
  async findCommsContactCandidates(
    teamId: number,
    callerTeamIds: number[],
    canViewAnyTeam: boolean
  ): Promise<CommsContactCandidate[]> {
    if (!canViewAnyTeam && !callerTeamIds.includes(teamId)) {
      throw new ForbiddenException(
        'You may only view comms contact candidates for teams you belong to unless you can transfer activities across teams.'
      );
    }

    const rows = await this.fetchCommsEligibleUsersForTeam(teamId);
    const sorted = sortByStaffName(
      rows,
      (u) => resolveUserDisplayName(u),
      (u) => u.id
    );

    return sorted.map((u) => {
      const label = resolveUserDisplayName(u);
      return { id: u.id, label, value: u.id };
    });
  }

  /**
   * Returns the set of user IDs that are eligible comms contacts for the given team
   * (active team member + role grants activities.edit).
   */
  async getEligibleCommsUserIds(teamId: number): Promise<Set<number>> {
    const rows = await this.fetchCommsEligibleUsersForTeam(teamId);
    return new Set(rows.map((r) => r.id));
  }

  private async findManyByIds(teamIds: number[]): Promise<TeamListItem[]> {
    const teamRows = await this.databaseService.db
      .select({
        id: teams.id,
        name: teams.name,
        displayName: teams.displayName,
        abbreviation: teams.abbreviation,
        description: teams.description,
        sortOrder: teams.sortOrder,
        isActive: teams.isActive,
        appearsInShareWith: teams.appearsInShareWith,
        roleId: teams.roleId,
        primaryOrganizationId: teams.primaryOrganizationId,
      })
      .from(teams)
      .where(and(inArray(teams.id, teamIds), eq(teams.isActive, true)))
      .orderBy(asc(teams.sortOrder), teams.name);

    const memberCounts = await this.databaseService.db
      .select({
        teamId: userTeams.teamId,
        count: sql<number>`count(*)::int`,
      })
      .from(userTeams)
      .where(
        and(inArray(userTeams.teamId, teamIds), eq(userTeams.isActive, true))
      )
      .groupBy(userTeams.teamId);
    const memberMap = new Map(memberCounts.map((m) => [m.teamId, m.count]));

    const primaryOrganizationIds = [
      ...new Set(
        teamRows
          .map((t) => t.primaryOrganizationId)
          .filter((id): id is number => id != null)
      ),
    ];
    const primaryOrganizationNameRows =
      primaryOrganizationIds.length > 0
        ? await this.databaseService.db
            .select({
              id: organizations.id,
              displayName: organizations.displayName,
            })
            .from(organizations)
            .where(inArray(organizations.id, primaryOrganizationIds))
        : [];
    const ministryMap = new Map(
      primaryOrganizationNameRows.map((m) => [m.id, m.displayName])
    );

    return teamRows.map((t) => ({
      ...t,
      memberCount: memberMap.get(t.id) ?? 0,
      primaryOrganizationName:
        t.primaryOrganizationId != null
          ? (ministryMap.get(t.primaryOrganizationId) ?? null)
          : null,
    }));
  }

  async findAll(activeOnly = true): Promise<TeamListItem[]> {
    const teamRows = await this.databaseService.db
      .select({
        id: teams.id,
        name: teams.name,
        displayName: teams.displayName,
        abbreviation: teams.abbreviation,
        description: teams.description,
        sortOrder: teams.sortOrder,
        isActive: teams.isActive,
        appearsInShareWith: teams.appearsInShareWith,
        roleId: teams.roleId,
        primaryOrganizationId: teams.primaryOrganizationId,
      })
      .from(teams)
      .where(activeOnly ? eq(teams.isActive, true) : undefined)
      .orderBy(asc(teams.sortOrder), teams.name);

    const teamIds = teamRows.map((t) => t.id);
    if (teamIds.length === 0) return [];

    const memberCounts = await this.databaseService.db
      .select({
        teamId: userTeams.teamId,
        count: sql<number>`count(*)::int`,
      })
      .from(userTeams)
      .where(
        and(inArray(userTeams.teamId, teamIds), eq(userTeams.isActive, true))
      )
      .groupBy(userTeams.teamId);

    const memberMap = new Map(memberCounts.map((m) => [m.teamId, m.count]));

    const primaryOrganizationIds = [
      ...new Set(
        teamRows
          .map((t) => t.primaryOrganizationId)
          .filter((id): id is number => id != null)
      ),
    ];
    const primaryOrganizationNameRows =
      primaryOrganizationIds.length > 0
        ? await this.databaseService.db
            .select({
              id: organizations.id,
              displayName: organizations.displayName,
            })
            .from(organizations)
            .where(inArray(organizations.id, primaryOrganizationIds))
        : [];
    const ministryMap = new Map(
      primaryOrganizationNameRows.map((m) => [m.id, m.displayName])
    );

    return teamRows.map((t) => ({
      ...t,
      memberCount: memberMap.get(t.id) ?? 0,
      primaryOrganizationName:
        t.primaryOrganizationId != null
          ? (ministryMap.get(t.primaryOrganizationId) ?? null)
          : null,
    }));
  }

  async findOne(
    id: number,
    includeInactiveMembers = false
  ): Promise<TeamDetail | null> {
    const [t] = await this.databaseService.db
      .select({
        id: teams.id,
        name: teams.name,
        displayName: teams.displayName,
        abbreviation: teams.abbreviation,
        description: teams.description,
        sortOrder: teams.sortOrder,
        isActive: teams.isActive,
        appearsInShareWith: teams.appearsInShareWith,
        roleId: teams.roleId,
        primaryOrganizationId: teams.primaryOrganizationId,
      })
      .from(teams)
      .where(eq(teams.id, id))
      .limit(1);

    if (!t) return null;

    const memberConditions = [eq(userTeams.teamId, id)];
    if (!includeInactiveMembers) {
      memberConditions.push(eq(userTeams.isActive, true));
    }

    const memberRows = await this.databaseService.db
      .select({
        userId: userTeams.userId,
        role: userTeams.role,
      })
      .from(userTeams)
      .where(and(...memberConditions));

    const userIds = memberRows.map((m) => m.userId);

    const userRows =
      userIds.length > 0
        ? await this.databaseService.db
            .select({
              id: users.id,
              displayName: users.displayName,
              adDisplayName: users.adDisplayName,
              adUsername: users.adUsername,
              adEmail: users.adEmail,
            })
            .from(users)
            .where(inArray(users.id, userIds))
        : [];
    const userMap = new Map(
      userRows.map((u) => [u.id, resolveUserDisplayName(u)])
    );

    let primaryOrganizationName: string | null = null;
    if (t.primaryOrganizationId != null) {
      const [m] = await this.databaseService.db
        .select({ displayName: organizations.displayName })
        .from(organizations)
        .where(eq(organizations.id, t.primaryOrganizationId))
        .limit(1);
      primaryOrganizationName = m?.displayName ?? null;
    }

    return {
      ...t,
      primaryOrganizationName,
      memberCount: memberRows.length,
      members: sortByStaffName(
        memberRows.map((m) => ({
          userId: m.userId,
          userName: userMap.get(m.userId) ?? `User ${m.userId}`,
          role: m.role,
        })),
        (m) => m.userName,
        (m) => m.userId
      ),
    };
  }

  /**
   * Ensures no other team already uses the given name (case-insensitive).
   * @param excludeId When updating, the id of the team being updated, so it
   *   does not conflict with itself.
   */
  private async assertNameIsUnique(
    name: string,
    excludeId?: number
  ): Promise<void> {
    const normalizedName = name.trim().toLowerCase();
    const [existing] = await this.databaseService.db
      .select({ id: teams.id })
      .from(teams)
      .where(
        excludeId != null
          ? and(
              sql`lower(${teams.name}) = ${normalizedName}`,
              sql`${teams.id} <> ${excludeId}`
            )
          : sql`lower(${teams.name}) = ${normalizedName}`
      )
      .limit(1);

    if (existing) {
      throw new ConflictException('A team with this name already exists.');
    }
  }

  async create(dto: CreateTeamBody, createdBy: number): Promise<TeamDetail> {
    await this.assertNameIsUnique(dto.name);
    const [inserted] = await this.databaseService.db
      .insert(teams)
      .values({
        name: dto.name,
        abbreviation: dto.abbreviation,
        displayName: dto.displayName ?? null,
        description: dto.description ?? null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
        appearsInShareWith: dto.appearsInShareWith ?? true,
        roleId: dto.roleId ?? null,
        primaryOrganizationId: dto.primaryOrganizationId ?? null,
        createdBy,
        lastUpdatedBy: createdBy,
      })
      .returning();

    const changes: HistoryChange[] = [];
    if (dto.primaryOrganizationId != null) {
      changes.push({
        field: 'primaryOrganizationId',
        oldValue: null,
        newValue: dto.primaryOrganizationId,
      });
    }
    await this.recordTeamHistory(
      inserted.id,
      createdBy,
      'created',
      changes.length > 0 ? changes : undefined,
      dto.notes ?? null
    );

    const detail = await this.findOne(inserted.id);
    if (!detail) throw new NotFoundException('Team not found after create');
    return detail;
  }

  async update(
    id: number,
    dto: UpdateTeamBody,
    lastUpdatedBy: number
  ): Promise<TeamDetail> {
    const existing = await this.findOne(id);
    if (!existing) throw new NotFoundException('Team not found');

    if (dto.name !== undefined && dto.name !== existing.name) {
      await this.assertNameIsUnique(dto.name, id);
    }

    const updates: Partial<typeof teams.$inferInsert> = {};
    if (dto.name !== undefined) updates.name = dto.name;
    if (dto.abbreviation !== undefined) updates.abbreviation = dto.abbreviation;
    if (dto.displayName !== undefined) updates.displayName = dto.displayName;
    if (dto.description !== undefined) updates.description = dto.description;
    if (dto.sortOrder !== undefined) updates.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) updates.isActive = dto.isActive;
    if (dto.appearsInShareWith !== undefined)
      updates.appearsInShareWith = dto.appearsInShareWith;
    if (dto.roleId !== undefined) updates.roleId = dto.roleId;
    if (dto.primaryOrganizationId !== undefined)
      updates.primaryOrganizationId = dto.primaryOrganizationId ?? null;

    const abbreviationChanged =
      dto.abbreviation !== undefined &&
      dto.abbreviation !== existing.abbreviation;

    const applyUpdates = async (tx: DrizzleDbExecutor): Promise<void> => {
      if (Object.keys(updates).length > 0) {
        updates.lastUpdatedBy = lastUpdatedBy;
        updates.lastUpdatedDateTime = new Date();
        await tx.update(teams).set(updates).where(eq(teams.id, id));
      }
    };

    const changes: HistoryChange[] = [];
    if (dto.name !== undefined && dto.name !== existing.name) {
      changes.push({
        field: 'name',
        oldValue: existing.name,
        newValue: dto.name,
      });
    }
    if (
      dto.abbreviation !== undefined &&
      dto.abbreviation !== existing.abbreviation
    ) {
      changes.push({
        field: 'abbreviation',
        oldValue: existing.abbreviation,
        newValue: dto.abbreviation,
      });
    }
    if (
      dto.displayName !== undefined &&
      dto.displayName !== existing.displayName
    ) {
      changes.push({
        field: 'displayName',
        oldValue: existing.displayName,
        newValue: dto.displayName,
      });
    }
    if (
      dto.description !== undefined &&
      dto.description !== existing.description
    ) {
      changes.push({
        field: 'description',
        oldValue: existing.description,
        newValue: dto.description,
      });
    }
    if (dto.sortOrder !== undefined && dto.sortOrder !== existing.sortOrder) {
      changes.push({
        field: 'sortOrder',
        oldValue: existing.sortOrder,
        newValue: dto.sortOrder,
      });
    }
    if (dto.isActive !== undefined && dto.isActive !== existing.isActive) {
      changes.push({
        field: 'isActive',
        oldValue: existing.isActive,
        newValue: dto.isActive,
      });
    }
    if (
      dto.appearsInShareWith !== undefined &&
      dto.appearsInShareWith !== existing.appearsInShareWith
    ) {
      changes.push({
        field: 'appearsInShareWith',
        oldValue: existing.appearsInShareWith,
        newValue: dto.appearsInShareWith,
      });
    }
    if (
      dto.roleId !== undefined &&
      dto.roleId !== existing.roleId &&
      (dto.roleId ?? null) !== (existing.roleId ?? null)
    ) {
      changes.push({
        field: 'roleId',
        oldValue: existing.roleId ?? null,
        newValue: dto.roleId ?? null,
      });
    }
    if (
      dto.primaryOrganizationId !== undefined &&
      (dto.primaryOrganizationId ?? null) !==
        (existing.primaryOrganizationId ?? null)
    ) {
      changes.push({
        field: 'primaryOrganizationId',
        oldValue: existing.primaryOrganizationId ?? null,
        newValue: dto.primaryOrganizationId ?? null,
      });
    }

    if (abbreviationChanged) {
      await this.databaseService.db.transaction(async (tx) => {
        await applyUpdates(tx);
        if (changes.length > 0) {
          await this.recordTeamHistory(
            id,
            lastUpdatedBy,
            'updated',
            changes,
            dto.notes ?? null,
            tx
          );
        }
        await this.activityDisplayIdSyncService.refreshAfterTeamAbbreviationChange(
          tx,
          id,
          lastUpdatedBy
        );
      });
    } else {
      await applyUpdates(this.databaseService.db);
      if (changes.length > 0) {
        await this.recordTeamHistory(
          id,
          lastUpdatedBy,
          'updated',
          changes,
          dto.notes ?? null
        );
      }
    }

    const updated = await this.findOne(id);
    if (!updated) throw new NotFoundException('Team not found');

    const notifyFields = changes
      .map((change) => change.field)
      .filter((field) => field === 'name' || field === 'primaryOrganizationId');

    if (notifyFields.length > 0) {
      await this.notificationsService.notifyTeamUpdated({
        teamId: id,
        actorUserId: lastUpdatedBy,
        changedFields: notifyFields,
      });
    }

    return updated;
  }

  async getTeamHistory(teamId: number): Promise<TeamHistoryEntry[]> {
    const exists = await this.findOne(teamId);
    if (!exists) throw new NotFoundException('Team not found');

    const entries = await this.databaseService.db
      .select({
        id: teamHistory.id,
        teamId: teamHistory.teamId,
        changedByUserId: teamHistory.changedByUserId,
        actionType: teamHistory.actionType,
        changes: teamHistory.changes,
        notes: teamHistory.notes,
        timestamp: teamHistory.timestamp,
      })
      .from(teamHistory)
      .where(eq(teamHistory.teamId, teamId))
      .orderBy(desc(teamHistory.timestamp));

    const changerIds = [...new Set(entries.map((e) => e.changedByUserId))];
    const changerRows =
      changerIds.length > 0
        ? await this.databaseService.db
            .select({
              id: users.id,
              displayName: users.displayName,
              adDisplayName: users.adDisplayName,
              adUsername: users.adUsername,
              adEmail: users.adEmail,
            })
            .from(users)
            .where(inArray(users.id, changerIds))
        : [];
    const changerMap = new Map(
      changerRows.map((u) => [u.id, resolveUserDisplayName(u)])
    );

    const colourKeyMap = await loadUserColourKeysByIds(
      this.databaseService.db,
      changerIds
    );

    return entries.map((e) => ({
      id: e.id,
      teamId: e.teamId,
      changedByUserId: e.changedByUserId,
      actionType: e.actionType,
      changes: (e.changes as TeamHistoryEntry['changes']) ?? null,
      notes: e.notes,
      timestamp:
        e.timestamp instanceof Date
          ? e.timestamp.toISOString()
          : String(e.timestamp),
      changedByUserName: changerMap.get(e.changedByUserId),
      changedByUserColourKey: colourKeyMap.get(e.changedByUserId),
    }));
  }

  /** Sets sortOrder to 1..n following the given id order. */
  async reorderTeams(ids: number[], currentUserId: number): Promise<void> {
    if (ids.length === 0) return;
    const positions = sql.join(
      ids.map((id, index) => sql`when ${id}::int then ${index + 1}::int`),
      sql` `
    );
    await this.databaseService.db
      .update(teams)
      .set({
        sortOrder: sql`case ${teams.id} ${positions} end`,
        lastUpdatedBy: currentUserId,
        lastUpdatedDateTime: new Date(),
      })
      .where(inArray(teams.id, ids));
  }
}
