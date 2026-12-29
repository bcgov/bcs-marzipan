import { asc, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';

import {
  activities,
  activityStatuses,
  legacyActivities,
} from '@corpcal/database/schema';
import type { ActivityListSortKey } from '@corpcal/shared/schemas';

import type { Database } from '../../database/database.provider';
import type { ListPageEntry } from './activity-list-entry-compare';
import {
  activityStatusNameSortOrderSql,
  lookAheadStatusSortOrderSql,
} from './activity-list-sort-order-sql';

type UnifiedRow = {
  id: number;
  is_legacy: boolean;
  start_date: string | null;
  start_time: string | null;
  last_updated: string | null;
  created: string | null;
  status_label: string | null;
  status_name: string | null;
  look_ahead_status: string | null;
};

function buildActivitiesUnifiedSelect(
  db: Database,
  activityWhere: SQL | undefined
) {
  const base = db
    .select({
      id: activities.id,
      is_legacy: sql<boolean>`false`.as('is_legacy'),
      start_date: activities.startDate,
      start_time: activities.startTime,
      last_updated: sql<
        string | null
      >`to_char(${activities.publicLastUpdatedDateTime} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`.as(
        'last_updated'
      ),
      created: sql<
        string | null
      >`to_char(${activities.createdDateTime} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`.as(
        'created'
      ),
      status_label: activityStatuses.displayName,
      status_name: activityStatuses.name,
      look_ahead_status: activities.lookAheadStatus,
    })
    .from(activities)
    .leftJoin(
      activityStatuses,
      eq(activities.activityStatusId, activityStatuses.id)
    );
  return activityWhere ? base.where(activityWhere) : base;
}

function buildLegacyUnifiedSelect(db: Database, legacyWhere: SQL | undefined) {
  const base = db
    .select({
      id: legacyActivities.id,
      is_legacy: sql<boolean>`true`.as('is_legacy'),
      start_date: legacyActivities.startDate,
      start_time: sql<string | null>`null::text`.as('start_time'),
      last_updated: sql<
        string | null
      >`to_char(${legacyActivities.importedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`.as(
        'last_updated'
      ),
      created: sql<
        string | null
      >`to_char(${legacyActivities.createdDateTime} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`.as(
        'created'
      ),
      status_label: activityStatuses.displayName,
      status_name: activityStatuses.name,
      look_ahead_status: legacyActivities.lookAheadStatus,
    })
    .from(legacyActivities)
    .innerJoin(
      activityStatuses,
      eq(legacyActivities.activityStatusId, activityStatuses.id)
    );
  return legacyWhere ? base.where(legacyWhere) : base;
}

function buildUnifiedUnion(
  db: Database,
  activityWhere: SQL | undefined,
  legacyWhere: SQL | undefined
) {
  const act = buildActivitiesUnifiedSelect(db, activityWhere);
  const leg = buildLegacyUnifiedSelect(db, legacyWhere);
  return unionAll(act, leg).as('unified_list');
}

function buildUnifiedOrderBy(
  unified: ReturnType<typeof buildUnifiedUnion>,
  sortKey: ActivityListSortKey,
  sortDirection: 'asc' | 'desc'
): SQL[] {
  const u = unified;
  const tieLegacy = asc(u.is_legacy);
  const tieId = asc(u.id);

  switch (sortKey) {
    case 'activityId':
      return sortDirection === 'asc' ? [asc(u.id)] : [desc(u.id)];
    case 'activityStatus':
      return sortDirection === 'asc'
        ? [
            sql`${activityStatusNameSortOrderSql(u.status_name)} ASC`,
            sql`${u.start_date} ASC NULLS LAST`,
            sql`${u.start_time} ASC NULLS LAST`,
            tieId,
          ]
        : [
            sql`${activityStatusNameSortOrderSql(u.status_name)} DESC`,
            sql`${u.start_date} DESC NULLS LAST`,
            sql`${u.start_time} DESC NULLS LAST`,
            desc(u.id),
          ];
    case 'lookAheadStatus':
      return sortDirection === 'asc'
        ? [
            sql`${lookAheadStatusSortOrderSql(u.look_ahead_status)} ASC`,
            sql`${u.start_date} ASC NULLS LAST`,
            sql`${u.start_time} ASC NULLS LAST`,
            tieId,
          ]
        : [
            sql`${lookAheadStatusSortOrderSql(u.look_ahead_status)} DESC`,
            sql`${u.start_date} DESC NULLS LAST`,
            sql`${u.start_time} DESC NULLS LAST`,
            desc(u.id),
          ];
    case 'lastUpdated':
      return sortDirection === 'asc'
        ? [asc(u.last_updated), tieId]
        : [desc(u.last_updated), desc(u.id)];
    case 'createdDateTime':
      return sortDirection === 'asc'
        ? [asc(u.created), tieId]
        : [desc(u.created), desc(u.id)];
    case 'startDate':
    default:
      if (sortDirection === 'asc') {
        return [
          sql`${u.start_date} ASC NULLS LAST`,
          sql`${u.start_time} ASC NULLS LAST`,
          tieLegacy,
          tieId,
        ];
      }
      return [
        sql`${u.start_date} DESC NULLS LAST`,
        sql`${u.start_time} DESC NULLS LAST`,
        desc(u.is_legacy),
        desc(u.id),
      ];
  }
}

function rowToEntry(row: UnifiedRow): ListPageEntry {
  return {
    id: row.id,
    isLegacy: row.is_legacy,
    startDate: row.start_date,
    startTime: row.start_time,
    lastUpdated: row.last_updated,
    created: row.created,
    statusLabel: row.status_label,
    lookAheadStatus: row.look_ahead_status,
  };
}

export async function countUnifiedListPage(
  db: Database,
  activityWhere: SQL | undefined,
  legacyWhere: SQL | undefined
): Promise<number> {
  const unified = buildUnifiedUnion(db, activityWhere, legacyWhere);
  const [row] = await db.select({ value: count() }).from(unified);
  return Number(row?.value ?? 0);
}

export async function fetchUnifiedListPageEntries(
  db: Database,
  activityWhere: SQL | undefined,
  legacyWhere: SQL | undefined,
  sortKey: ActivityListSortKey,
  sortDirection: 'asc' | 'desc',
  offset: number,
  limit: number
): Promise<ListPageEntry[]> {
  const unified = buildUnifiedUnion(db, activityWhere, legacyWhere);
  const orderBy = buildUnifiedOrderBy(unified, sortKey, sortDirection);
  const rows = (await db
    .select({
      id: unified.id,
      is_legacy: unified.is_legacy,
      start_date: unified.start_date,
      start_time: unified.start_time,
      last_updated: unified.last_updated,
      created: unified.created,
      status_label: unified.status_label,
      status_name: unified.status_name,
      look_ahead_status: unified.look_ahead_status,
    })
    .from(unified)
    .orderBy(...orderBy)
    .limit(limit)
    .offset(offset)) as UnifiedRow[];
  return rows.map(rowToEntry);
}
