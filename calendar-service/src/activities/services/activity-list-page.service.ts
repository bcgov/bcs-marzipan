import { Injectable } from '@nestjs/common';
import { and, count, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';

import {
  activities,
  activityStatuses,
  legacyActivities,
} from '@corpcal/database/schema';
import {
  activityListQueryExcludesLegacyRows,
  HYDRATION_PROFILES,
  parseActivityListSearchLookupIntent,
  shouldRunActivityListDebouncedSearch,
  type ActivityStatusName,
} from '@corpcal/shared';
import type { ActivityListItem } from '@corpcal/shared/api/types';
import {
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
import { filterActivityResponsesBySearchKeyword } from '../../reports/report-activity-search';
import { ActivitiesService } from './activities.service';
import {
  buildActivityFindAllConditions,
  resolveAllowIncludeDeleted,
  resolveCanViewDeleted,
} from './activity-find-all-filters';
import { buildActivityListKeywordSqlConditions } from './activity-list-keyword-sql';
import { mapLegacyActivityToListItem } from './activity-list-legacy-mapper';
import {
  buildActivitiesListOrderBy,
  buildLegacyListOrderBy,
} from './activity-list-sort';

type ListPageEntry = {
  id: number;
  isLegacy: boolean;
  startDate: string | null;
  startTime: string | null;
  lastUpdated: string | null;
  created: string | null;
  statusLabel: string | null;
  lookAheadStatus: string | null;
};

const MERGE_CHUNK_SIZE = 150;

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

    if (searchActive) {
      activityConditions.push(
        ...buildActivityListKeywordSqlConditions(searchRaw, lookupIntent)
      );
    }

    const activityWhere =
      activityConditions.length > 0 ? and(...activityConditions) : undefined;

    const activityCount = await this.countActivities(activityWhere);
    const legacyCount = includeLegacy
      ? await this.countLegacy(
          query,
          searchActive ? searchRaw : '',
          lookupIntent
        )
      : 0;
    const totalItems = activityCount + legacyCount;

    const offset = (page - 1) * limit;
    const entries = includeLegacy
      ? await this.mergePageEntries(
          activityWhere,
          query,
          searchActive ? searchRaw : '',
          lookupIntent,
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

    let items: ActivityListItem[] = [];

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

    if (searchActive && lookupIntent.kind === 'none') {
      items = filterActivityResponsesBySearchKeyword(items, searchRaw);
    }

    return { items, totalItems, page, limit };
  }

  private async countActivities(where: SQL | undefined): Promise<number> {
    const [row] = await this.databaseService.db
      .select({ value: count() })
      .from(activities)
      .where(where);
    return Number(row?.value ?? 0);
  }

  private buildLegacyPredicates(
    query: FilterActivitiesQueryParams,
    search: string,
    lookupIntent: ReturnType<typeof parseActivityListSearchLookupIntent>
  ): SQL[] {
    const predicates: SQL[] = [];

    if (query.startDateFrom) {
      predicates.push(
        or(
          sql`${legacyActivities.endDate} IS NULL`,
          sql`${legacyActivities.endDate} >= ${query.startDateFrom}`
        )!
      );
    }
    if (query.startDateTo) {
      predicates.push(
        sql`${legacyActivities.startDate} <= ${query.startDateTo}`
      );
    }
    if (query.activityStatusIds != null && query.activityStatusIds.length > 0) {
      predicates.push(
        inArray(legacyActivities.activityStatusId, query.activityStatusIds)
      );
    }
    if (search !== '') {
      if (lookupIntent.kind === 'numericId') {
        predicates.push(eq(legacyActivities.id, lookupIntent.activityId));
      } else if (lookupIntent.kind === 'displayId') {
        predicates.push(
          sql`lower(trim(${legacyActivities.displayId})) = lower(${lookupIntent.displayId})`
        );
      } else {
        const term = `%${search}%`;
        predicates.push(
          or(
            ilike(legacyActivities.title, term),
            ilike(legacyActivities.displayId, term),
            ilike(legacyActivities.summary, term)
          )!
        );
      }
    }
    return predicates;
  }

  private async countLegacy(
    query: FilterActivitiesQueryParams,
    search: string,
    lookupIntent: ReturnType<typeof parseActivityListSearchLookupIntent>
  ): Promise<number> {
    const predicates = this.buildLegacyPredicates(query, search, lookupIntent);
    const where = predicates.length > 0 ? and(...predicates) : undefined;
    const [row] = await this.databaseService.db
      .select({ value: count() })
      .from(legacyActivities)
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
    return rows.map((r) => this.activityRowToEntry(r));
  }

  private activityRowToEntry(row: {
    id: number;
    startDate?: string | null;
    startTime?: string | null;
    publicLastUpdatedDateTime?: Date | string | null;
    createdDateTime?: Date | string | null;
    lookAheadStatus?: string | null;
    statusLabel?: string | null;
  }): ListPageEntry {
    return {
      id: row.id,
      isLegacy: false,
      startDate: row.startDate ?? null,
      startTime: row.startTime ?? null,
      lastUpdated: row.publicLastUpdatedDateTime
        ? String(row.publicLastUpdatedDateTime)
        : null,
      created: row.createdDateTime ? String(row.createdDateTime) : null,
      lookAheadStatus: row.lookAheadStatus ?? null,
      statusLabel: row.statusLabel ?? null,
    };
  }

  private legacyRowToEntry(row: {
    id: number;
    startDate: string | null;
    importedAt: string | null;
    createdDateTime: string | null;
    lookAheadStatus: string | null;
    activityStatus: string;
  }): ListPageEntry {
    return {
      id: row.id,
      isLegacy: true,
      startDate: row.startDate,
      startTime: null,
      lastUpdated: row.importedAt,
      created: row.createdDateTime,
      lookAheadStatus: row.lookAheadStatus,
      statusLabel: row.activityStatus,
    };
  }

  private async legacyPageChunk(
    query: FilterActivitiesQueryParams,
    search: string,
    lookupIntent: ReturnType<typeof parseActivityListSearchLookupIntent>,
    sortKey: ActivityListSortKey,
    sortDirection: 'asc' | 'desc',
    chunkOffset: number,
    chunkSize: number
  ): Promise<ListPageEntry[]> {
    const predicates = this.buildLegacyPredicates(query, search, lookupIntent);
    const where = predicates.length > 0 ? and(...predicates) : undefined;
    const orderBy = buildLegacyListOrderBy(sortKey, sortDirection);
    const rows = await this.databaseService.db
      .select({
        id: legacyActivities.id,
        startDate: legacyActivities.startDate,
        importedAt: legacyActivities.importedAt,
        createdDateTime: legacyActivities.createdDateTime,
        lookAheadStatus: legacyActivities.lookAheadStatus,
        activityStatus: activityStatuses.displayName,
      })
      .from(legacyActivities)
      .innerJoin(
        activityStatuses,
        eq(legacyActivities.activityStatusId, activityStatuses.id)
      )
      .where(where)
      .orderBy(...orderBy)
      .limit(chunkSize)
      .offset(chunkOffset);
    return rows.map((r) =>
      this.legacyRowToEntry({
        id: r.id,
        startDate: r.startDate,
        importedAt: toIsoOrNull(r.importedAt),
        createdDateTime: toIsoOrNull(r.createdDateTime),
        lookAheadStatus: r.lookAheadStatus,
        activityStatus: r.activityStatus,
      })
    );
  }

  private async activityPageChunk(
    where: SQL | undefined,
    sortKey: ActivityListSortKey,
    sortDirection: 'asc' | 'desc',
    chunkOffset: number,
    chunkSize: number
  ): Promise<ListPageEntry[]> {
    const needsStatusJoin = sortKey === 'activityStatus';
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
    const q = needsStatusJoin
      ? base.innerJoin(
          activityStatuses,
          eq(activities.activityStatusId, activityStatuses.id)
        )
      : base.leftJoin(
          activityStatuses,
          eq(activities.activityStatusId, activityStatuses.id)
        );
    const rows = await q
      .where(where)
      .orderBy(...orderBy)
      .limit(chunkSize)
      .offset(chunkOffset);
    return rows.map((r) => this.activityRowToEntry(r));
  }

  private async mergePageEntries(
    activityWhere: SQL | undefined,
    query: FilterActivitiesQueryParams,
    search: string,
    lookupIntent: ReturnType<typeof parseActivityListSearchLookupIntent>,
    sortKey: ActivityListSortKey,
    sortDirection: 'asc' | 'desc',
    offset: number,
    limit: number
  ): Promise<ListPageEntry[]> {
    let actOffset = 0;
    let legOffset = 0;
    let actBuf: ListPageEntry[] = [];
    let legBuf: ListPageEntry[] = [];
    let actIdx = 0;
    let legIdx = 0;
    const merged: ListPageEntry[] = [];
    let skipped = 0;

    const loadAct = async () => {
      actBuf = await this.activityPageChunk(
        activityWhere,
        sortKey,
        sortDirection,
        actOffset,
        MERGE_CHUNK_SIZE
      );
      actOffset += MERGE_CHUNK_SIZE;
      actIdx = 0;
    };
    const loadLeg = async () => {
      legBuf = await this.legacyPageChunk(
        query,
        search,
        lookupIntent,
        sortKey,
        sortDirection,
        legOffset,
        MERGE_CHUNK_SIZE
      );
      legOffset += MERGE_CHUNK_SIZE;
      legIdx = 0;
    };

    if (actBuf.length === 0) await loadAct();
    if (legBuf.length === 0) await loadLeg();

    while (merged.length < limit) {
      const act = actIdx < actBuf.length ? actBuf[actIdx] : null;
      const leg = legIdx < legBuf.length ? legBuf[legIdx] : null;
      if (!act && !leg) {
        if (
          actBuf.length === MERGE_CHUNK_SIZE ||
          legBuf.length === MERGE_CHUNK_SIZE
        ) {
          if (!act && actBuf.length === MERGE_CHUNK_SIZE) await loadAct();
          if (!leg && legBuf.length === MERGE_CHUNK_SIZE) await loadLeg();
          if (actIdx < actBuf.length || legIdx < legBuf.length) continue;
        }
        break;
      }

      let pick: ListPageEntry;
      if (!act) {
        pick = leg!;
        legIdx++;
      } else if (!leg) {
        pick = act;
        actIdx++;
      } else {
        const cmp = this.compareEntries(act, leg, sortKey, sortDirection);
        if (cmp <= 0) {
          pick = act;
          actIdx++;
        } else {
          pick = leg;
          legIdx++;
        }
      }

      if (actIdx >= actBuf.length && actBuf.length === MERGE_CHUNK_SIZE) {
        await loadAct();
      }
      if (legIdx >= legBuf.length && legBuf.length === MERGE_CHUNK_SIZE) {
        await loadLeg();
      }

      if (skipped < offset) {
        skipped++;
        continue;
      }
      merged.push(pick);
    }

    return merged;
  }

  private compareEntries(
    a: ListPageEntry,
    b: ListPageEntry,
    sortKey: ActivityListSortKey,
    sortDirection: 'asc' | 'desc'
  ): number {
    const mult = sortDirection === 'asc' ? 1 : -1;
    const cmpStr = (x: string | null, y: string | null): number => {
      if (x == null && y == null) return 0;
      if (x == null) return sortDirection === 'asc' ? 1 : -1;
      if (y == null) return sortDirection === 'asc' ? -1 : 1;
      return x.localeCompare(y);
    };

    let primary = 0;
    switch (sortKey) {
      case 'activityId':
        primary = a.id - b.id;
        break;
      case 'activityStatus':
        primary = cmpStr(a.statusLabel, b.statusLabel);
        break;
      case 'lookAheadStatus':
        primary = cmpStr(a.lookAheadStatus, b.lookAheadStatus);
        break;
      case 'lastUpdated':
        primary = cmpStr(a.lastUpdated, b.lastUpdated);
        break;
      case 'createdDateTime':
        primary = cmpStr(a.created, b.created);
        break;
      case 'startDate':
      default:
        primary = cmpStr(a.startDate, b.startDate);
        if (primary === 0) {
          primary = cmpStr(a.startTime, b.startTime);
        }
        break;
    }
    if (primary !== 0) return mult * primary;
    if (a.isLegacy !== b.isLegacy) {
      return a.isLegacy ? 1 : -1;
    }
    return a.id - b.id;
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

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  return value;
}
