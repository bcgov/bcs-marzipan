import { eq, ilike, or, sql, type SQL } from 'drizzle-orm';

import { activities } from '@corpcal/database/schema';
import type { ActivityListSearchLookupIntent } from '@corpcal/shared';

/**
 * SQL conditions for activity list keyword prefilter (title / displayId / id lookup).
 * Full field search runs in-memory via shared matcher on hydrated rows.
 */
export function buildActivityListKeywordSqlConditions(
  search: string,
  lookupIntent: ActivityListSearchLookupIntent
): SQL[] {
  if (lookupIntent.kind === 'numericId') {
    return [eq(activities.id, lookupIntent.activityId)];
  }
  if (lookupIntent.kind === 'displayId') {
    return [
      sql`lower(trim(${activities.displayId})) = lower(${lookupIntent.displayId})`,
    ];
  }
  const term = `%${search}%`;
  return [
    or(ilike(activities.title, term), ilike(activities.displayId, term))!,
  ];
}
