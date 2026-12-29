import { asc, desc, sql, type SQL } from 'drizzle-orm';

import {
  activities,
  activityStatuses,
  legacyActivities,
} from '@corpcal/database/schema';
import type { ActivityListSortKey } from '@corpcal/shared/schemas';

import {
  activityStatusNameSortOrderSql,
  lookAheadStatusSortOrderSql,
} from './activity-list-sort-order-sql';

export type ListSortDirection = 'asc' | 'desc';

function dirFn(direction: ListSortDirection) {
  return direction === 'asc' ? asc : desc;
}

/** Drizzle order-by for current activities list page queries. */
export function buildActivitiesListOrderBy(
  sortKey: ActivityListSortKey,
  sortDirection: ListSortDirection
): SQL[] {
  const d = dirFn(sortDirection);
  const tieStart = asc(activities.startDate);
  const tieTime = asc(activities.startTime);
  const tieId = asc(activities.id);

  switch (sortKey) {
    case 'activityId':
      return [d(activities.id)];
    case 'activityStatus':
      return sortDirection === 'asc'
        ? [
            sql`${activityStatusNameSortOrderSql(activityStatuses.name)} ASC`,
            tieStart,
            tieTime,
            tieId,
          ]
        : [
            sql`${activityStatusNameSortOrderSql(activityStatuses.name)} DESC`,
            sql`${activities.startDate} DESC NULLS LAST`,
            sql`${activities.startTime} DESC NULLS LAST`,
            desc(activities.id),
          ];
    case 'lookAheadStatus':
      return sortDirection === 'asc'
        ? [
            sql`${lookAheadStatusSortOrderSql(activities.lookAheadStatus)} ASC`,
            tieStart,
            tieTime,
            tieId,
          ]
        : [
            sql`${lookAheadStatusSortOrderSql(activities.lookAheadStatus)} DESC`,
            sql`${activities.startDate} DESC NULLS LAST`,
            sql`${activities.startTime} DESC NULLS LAST`,
            desc(activities.id),
          ];
    case 'lastUpdated':
      return [d(activities.publicLastUpdatedDateTime), tieId];
    case 'createdDateTime':
      return [d(activities.createdDateTime), tieId];
    case 'startDate':
    default:
      if (sortDirection === 'asc') {
        return [sql`${activities.startDate} ASC NULLS LAST`, tieTime, tieId];
      }
      return [
        sql`${activities.startDate} DESC NULLS LAST`,
        sql`${activities.startTime} DESC NULLS LAST`,
        desc(activities.id),
      ];
  }
}

/** Drizzle order-by for legacy activities list page queries (mirrors table sort keys). */
export function buildLegacyListOrderBy(
  sortKey: ActivityListSortKey,
  sortDirection: ListSortDirection
): SQL[] {
  const d = dirFn(sortDirection);
  const tieStart = asc(legacyActivities.startDate);
  const tieId = asc(legacyActivities.id);

  switch (sortKey) {
    case 'activityId':
      return [d(legacyActivities.id)];
    case 'activityStatus':
      return sortDirection === 'asc'
        ? [
            sql`${activityStatusNameSortOrderSql(activityStatuses.name)} ASC`,
            tieStart,
            tieId,
          ]
        : [
            sql`${activityStatusNameSortOrderSql(activityStatuses.name)} DESC`,
            sql`${legacyActivities.startDate} DESC NULLS LAST`,
            desc(legacyActivities.id),
          ];
    case 'lookAheadStatus':
      return sortDirection === 'asc'
        ? [
            sql`${lookAheadStatusSortOrderSql(legacyActivities.lookAheadStatus)} ASC`,
            tieStart,
            tieId,
          ]
        : [
            sql`${lookAheadStatusSortOrderSql(legacyActivities.lookAheadStatus)} DESC`,
            sql`${legacyActivities.startDate} DESC NULLS LAST`,
            desc(legacyActivities.id),
          ];
    case 'lastUpdated':
      return [d(legacyActivities.importedAt), tieId];
    case 'createdDateTime':
      return [d(legacyActivities.createdDateTime), tieId];
    case 'startDate':
    default:
      if (sortDirection === 'asc') {
        return [sql`${legacyActivities.startDate} ASC NULLS LAST`, tieId];
      }
      return [
        sql`${legacyActivities.startDate} DESC NULLS LAST`,
        desc(legacyActivities.id),
      ];
  }
}
