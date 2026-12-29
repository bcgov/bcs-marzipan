import { and, eq, inArray, or, sql, type SQL } from 'drizzle-orm';

import { legacyActivities } from '@corpcal/database/schema';
import {
  parseActivityListSearchLookupIntent,
  type ActivityListSearchLookupIntent,
} from '@corpcal/shared';
import type { FilterActivitiesQueryParams } from '@corpcal/shared/schemas';
import { postgresIlikeContainsPattern } from '@corpcal/shared/utils';

export function buildLegacyListPredicates(
  query: FilterActivitiesQueryParams,
  search: string,
  lookupIntent: ActivityListSearchLookupIntent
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
    predicates.push(sql`${legacyActivities.startDate} <= ${query.startDateTo}`);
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
      const term = postgresIlikeContainsPattern(search);
      predicates.push(
        or(
          sql`lower(${legacyActivities.searchableText}) LIKE lower(${term}) ESCAPE '\\'`,
          sql`${legacyActivities.title} ILIKE ${term} ESCAPE '\\'`,
          sql`${legacyActivities.displayId} ILIKE ${term} ESCAPE '\\'`,
          sql`${legacyActivities.summary} ILIKE ${term} ESCAPE '\\'`
        )!
      );
    }
  }
  return predicates;
}

export function legacyListWhere(
  query: FilterActivitiesQueryParams,
  search: string,
  lookupIntent: ReturnType<typeof parseActivityListSearchLookupIntent>
): SQL | undefined {
  const predicates = buildLegacyListPredicates(query, search, lookupIntent);
  return predicates.length > 0 ? and(...predicates) : undefined;
}
