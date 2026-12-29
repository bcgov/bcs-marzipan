import { Injectable } from '@nestjs/common';
import { and, count, eq, type SQL } from 'drizzle-orm';

import { activities, activityStatuses } from '@corpcal/database/schema';
import {
  ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX,
  activityListQueryExcludesLegacyRows,
  HYDRATION_PROFILES,
  parseActivityListSearchLookupIntent,
  shouldRunActivityListDebouncedSearch,
  type ActivityStatusName,
} from '@corpcal/shared';
import type { ActivityListItem } from '@corpcal/shared/api/types';
import {
  type ActivityListIdsResponse,
  type ActivityListPageResponse,
  type ActivityListSortKey,
  type FilterActivitiesQueryParams,
} from '@corpcal/shared/schemas';

import { DatabaseService } from '../../database/database.service';
import { LegacyActivitiesService } from '../../legacy-activities/legacy-activities.service';
import {
  resolveDataScope,
  type RequestContext as RequestContextType,
} from '../../policy/dto/user-context.dto';
import { ActivitiesService } from './activities.service';
import {
  buildActivityFindAllConditions,
  resolveAllowIncludeDeleted,
  resolveCanViewDeleted,
} from './activity-find-all-filters';
import type { ListPageEntry } from './activity-list-entry-compare';
import { buildActivityListKeywordSqlConditions } from './activity-list-keyword-sql';
import { mapLegacyActivityToListItem } from './activity-list-legacy-mapper';
import {
  legacyListWhere,
  type LegacyListPredicateOptions,
} from './activity-list-legacy-predicates';
import { buildActivitiesListOrderBy } from './activity-list-sort';
import {
  countUnifiedListPage,
  fetchUnifiedListPageEntries,
} from './activity-list-unified-page-query';

@Injectable()
export class ActivityListPageService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly activitiesService: ActivitiesService,
    private readonly legacyActivitiesService: LegacyActivitiesService
  ) {}

  async findPage(
    query: FilterActivitiesQueryParams,
    ctx: RequestContextType
  ): Promise<ActivityListPageResponse> {
    const page = query.page;
    const limit = query.limit;
    const sortKey = query.sortKey ?? 'startDate';
    const sortDirection = query.sortDirection ?? 'asc';
    const searchRaw = (query.search ?? '').trim();
    const searchActive = shouldRunActivityListDebouncedSearch(searchRaw);
    const lookupIntent = parseActivityListSearchLookupIntent(searchRaw);

    const includeLegacy =
      query.includeLegacy === true &&
      !activityListQueryExcludesLegacyRows(query);

    const [deletedStatus, completedStatus, archivedStatus] = await Promise.all([
      this.statusIdByName('deleted'),
      this.statusIdByName('completed'),
      this.statusIdByName('archived'),
    ]);

    const deletedStatusId = deletedStatus?.id;
    const completedStatusId = completedStatus?.id;
    const archivedStatusId = archivedStatus?.id;

    const userPermissions = ctx?.user?.permissions;
    const canViewDeleted = resolveCanViewDeleted(userPermissions);
    const allowIncludeDeleted = resolveAllowIncludeDeleted(
      query.includeDeleted,
      userPermissions
    );

    const { search: _omittedSearch, ...filters } = query;

    const dataScope = resolveDataScope(ctx?.dataScope);
    const activityConditions = buildActivityFindAllConditions({
      filters,
      deletedStatusId,
      completedStatusId,
      archivedStatusId,
      allowIncludeDeleted,
      canViewDeleted,
      db: this.databaseService.db,
      dataScope,
    });

    const keywordUser = ctx?.user
      ? {
          permissions: ctx.user.permissions,
          roleName: ctx.user.roleName,
        }
      : undefined;

    if (searchActive) {
      activityConditions.push(
        ...buildActivityListKeywordSqlConditions(
          searchRaw,
          lookupIntent,
          keywordUser
        )
      );
    }

    const legacyPredicateOptions: LegacyListPredicateOptions = {
      deletedStatusId,
      completedStatusId,
      archivedStatusId,
      canViewDeleted,
      allowIncludeDeleted,
    };

    const activityWhere =
      activityConditions.length > 0 ? and(...activityConditions) : undefined;

    const legacySearch = searchActive ? searchRaw : '';
    const legacyWhere = includeLegacy
      ? legacyListWhere(
          query,
          legacySearch,
          lookupIntent,
          legacyPredicateOptions
        )
      : undefined;

    const totalItems = includeLegacy
      ? await countUnifiedListPage(
          this.databaseService.db,
          activityWhere,
          legacyWhere
        )
      : await this.countActivities(activityWhere);

    const offset = (page - 1) * limit;
    const entries: ListPageEntry[] = includeLegacy
      ? await fetchUnifiedListPageEntries(
          this.databaseService.db,
          activityWhere,
          legacyWhere,
          sortKey,
          sortDirection,
          offset,
          limit
        )
      : await this.activityPageEntries(
          activityWhere,
          sortKey,
          sortDirection,
          offset,
          limit
        );

    const activityIds = entries.filter((e) => !e.isLegacy).map((e) => e.id);
    const legacyIds = entries.filter((e) => e.isLegacy).map((e) => e.id);

    const items: ActivityListItem[] = [];

    if (activityIds.length > 0) {
      const hydrated = await this.activitiesService.findAll(
        {
          ...filters,
          activityIds,
          page: 1,
          limit: activityIds.length,
        },
        ctx,
        {
          profile: {
            ...HYDRATION_PROFILES.list,
            includeReviewDiff: true,
          },
          outputShape: 'list',
          includeEditLocks: true,
        }
      );
      const order = new Map(activityIds.map((id, i) => [id, i]));
      items.push(
        ...hydrated.sort(
          (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)
        )
      );
    }

    if (legacyIds.length > 0) {
      const legacyRows =
        await this.legacyActivitiesService.listByIds(legacyIds);
      const legacyById = new Map(legacyRows.map((r) => [r.id, r]));
      for (const legacyId of legacyIds) {
        const legacy = legacyById.get(legacyId);
        if (legacy) {
          items.push(mapLegacyActivityToListItem(legacy));
        }
      }
    }

    const entryOrder = new Map(
      entries.map((e, i) => [e.isLegacy ? -e.id : e.id, i])
    );
    items.sort(
      (a, b) => (entryOrder.get(a.id) ?? 0) - (entryOrder.get(b.id) ?? 0)
    );

    return { items, totalItems, page, limit };
  }

  /**
   * Resolves up to {@link ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX} current-activity ids
   * for the same filter/sort as the paginated list (excludes legacy rows).
   */
  async findMatchingIds(
    query: FilterActivitiesQueryParams,
    ctx: RequestContextType,
    maxIds: number = ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX
  ): Promise<ActivityListIdsResponse> {
    const sortKey = query.sortKey ?? 'startDate';
    const sortDirection = query.sortDirection ?? 'asc';
    const searchRaw = (query.search ?? '').trim();
    const searchActive = shouldRunActivityListDebouncedSearch(searchRaw);
    const lookupIntent = parseActivityListSearchLookupIntent(searchRaw);

    const [deletedStatus, completedStatus, archivedStatus] = await Promise.all([
      this.statusIdByName('deleted'),
      this.statusIdByName('completed'),
      this.statusIdByName('archived'),
    ]);

    const deletedStatusId = deletedStatus?.id;
    const completedStatusId = completedStatus?.id;
    const archivedStatusId = archivedStatus?.id;

    const userPermissions = ctx?.user?.permissions;
    const canViewDeleted = resolveCanViewDeleted(userPermissions);
    const allowIncludeDeleted = resolveAllowIncludeDeleted(
      query.includeDeleted,
      userPermissions
    );

    const { search: _omittedSearch, ...filters } = query;

    const dataScope = resolveDataScope(ctx?.dataScope);
    const activityConditions = buildActivityFindAllConditions({
      filters,
      deletedStatusId,
      completedStatusId,
      archivedStatusId,
      allowIncludeDeleted,
      canViewDeleted,
      db: this.databaseService.db,
      dataScope,
    });

    const keywordUser = ctx?.user
      ? {
          permissions: ctx.user.permissions,
          roleName: ctx.user.roleName,
        }
      : undefined;

    if (searchActive) {
      activityConditions.push(
        ...buildActivityListKeywordSqlConditions(
          searchRaw,
          lookupIntent,
          keywordUser
        )
      );
    }

    const activityWhere =
      activityConditions.length > 0 ? and(...activityConditions) : undefined;

    const totalItems = await this.countActivities(activityWhere);
    const orderBy = buildActivitiesListOrderBy(sortKey, sortDirection);
    const needsStatusJoin =
      sortKey === 'activityStatus' || sortKey === 'lookAheadStatus';

    const base = this.databaseService.db
      .select({ id: activities.id })
      .from(activities);
    const idQuery = needsStatusJoin
      ? base.innerJoin(
          activityStatuses,
          eq(activities.activityStatusId, activityStatuses.id)
        )
      : base;

    const rows = await idQuery
      .where(activityWhere)
      .orderBy(...orderBy)
      .limit(maxIds + 1);

    const capped = rows.length > maxIds;
    const ids = rows.slice(0, maxIds).map((r) => r.id);
    return { ids, totalItems, capped };
  }

  private async countActivities(where: SQL | undefined): Promise<number> {
    const [row] = await this.databaseService.db
      .select({ value: count() })
      .from(activities)
      .where(where);
    return Number(row?.value ?? 0);
  }

  private async activityPageEntries(
    where: SQL | undefined,
    sortKey: ActivityListSortKey,
    sortDirection: 'asc' | 'desc',
    offset: number,
    limit: number
  ): Promise<ListPageEntry[]> {
    const needsStatusJoin =
      sortKey === 'activityStatus' || sortKey === 'lookAheadStatus';
    const orderBy = buildActivitiesListOrderBy(sortKey, sortDirection);

    const base = this.databaseService.db
      .select({
        id: activities.id,
        startDate: activities.startDate,
        startTime: activities.startTime,
        publicLastUpdatedDateTime: activities.publicLastUpdatedDateTime,
        createdDateTime: activities.createdDateTime,
        lookAheadStatus: activities.lookAheadStatus,
        statusLabel: activityStatuses.displayName,
      })
      .from(activities);
    const query = needsStatusJoin
      ? base.innerJoin(
          activityStatuses,
          eq(activities.activityStatusId, activityStatuses.id)
        )
      : base.leftJoin(
          activityStatuses,
          eq(activities.activityStatusId, activityStatuses.id)
        );

    const rows = await query
      .where(where)
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset);
    return rows.map((r) => ({
      id: r.id,
      isLegacy: false,
      startDate: r.startDate ?? null,
      startTime: r.startTime ?? null,
      lastUpdated: r.publicLastUpdatedDateTime
        ? String(r.publicLastUpdatedDateTime)
        : null,
      created: r.createdDateTime ? String(r.createdDateTime) : null,
      lookAheadStatus: r.lookAheadStatus ?? null,
      statusLabel: r.statusLabel ?? null,
    }));
  }

  private async statusIdByName(name: ActivityStatusName) {
    const [row] = await this.databaseService.db
      .select({ id: activityStatuses.id })
      .from(activityStatuses)
      .where(eq(activityStatuses.name, name))
      .limit(1);
    return row;
  }
}
