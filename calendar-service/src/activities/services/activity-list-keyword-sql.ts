import { eq, or, sql, type SQL } from 'drizzle-orm';

import { activities } from '@corpcal/database/schema';
import type { ActivityListSearchLookupIntent } from '@corpcal/shared';
import { postgresIlikeContainsPattern } from '@corpcal/shared/utils';

/**
 * SQL conditions for activity list keyword prefilter (title / displayId / narrative text / id lookup).
 * Rich-text JSON in summary columns is matched literally; hydrated rows are refined in-memory
 * via the shared matcher on fields SQL cannot see (tags, venue, etc.).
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
  const term = postgresIlikeContainsPattern(search);
  return [
    or(
      sql`${activities.title} ILIKE ${term} ESCAPE '\\'`,
      sql`${activities.displayId} ILIKE ${term} ESCAPE '\\'`,
      sql`${activities.summary} ILIKE ${term} ESCAPE '\\'`,
      sql`${activities.executiveSummary} ILIKE ${term} ESCAPE '\\'`
    )!,
  ];
}
