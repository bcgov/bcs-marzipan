import { and, eq, gte, inArray, lte, ne, or, sql, type SQL } from 'drizzle-orm';

import { legacyActivities } from '@corpcal/database/schema';
import {
  parseActivityListSearchLookupIntent,
  type ActivityListSearchLookupIntent,
} from '@corpcal/shared';
import type { FilterActivitiesQueryParams } from '@corpcal/shared/schemas';
import { postgresIlikeContainsPattern } from '@corpcal/shared/utils';

export type LegacyListPredicateOptions = {
  deletedStatusId: number | undefined;
  completedStatusId: number | undefined;
  archivedStatusId: number | undefined;
  canViewDeleted: boolean;
  allowIncludeDeleted: boolean;
};

function applyLegacyStatusPredicates(
  query: FilterActivitiesQueryParams,
  options: LegacyListPredicateOptions
): SQL[] {
  const predicates: SQL[] = [];
  const {
    deletedStatusId,
    completedStatusId,
    archivedStatusId,
    canViewDeleted,
    allowIncludeDeleted,
  } = options;

  if (query.activityStatusIds != null && query.activityStatusIds.length > 0) {
    let statusIds = query.activityStatusIds;
    if (!canViewDeleted && deletedStatusId !== undefined) {
      statusIds = statusIds.filter((id) => id !== deletedStatusId);
    }
    if (statusIds.length === 0) {
      predicates.push(sql`1 = 0`);
    } else {
      predicates.push(inArray(legacyActivities.activityStatusId, statusIds));
    }
  } else {
    if (!allowIncludeDeleted && deletedStatusId !== undefined) {
      predicates.push(ne(legacyActivities.activityStatusId, deletedStatusId));
    }
    if (query.includeCompleted !== true) {
      if (completedStatusId !== undefined) {
        predicates.push(
          ne(legacyActivities.activityStatusId, completedStatusId)
        );
      }
      if (archivedStatusId !== undefined) {
        predicates.push(
          ne(legacyActivities.activityStatusId, archivedStatusId)
        );
      }
    }
  }

  return predicates;
}

function buildLegacyScheduledOverlapPredicates(
  query: FilterActivitiesQueryParams
): SQL[] {
  const predicates: SQL[] = [];
  const hasLower = query.startDateFrom != null && query.startDateFrom !== '';
  const hasUpper = query.startDateTo != null && query.startDateTo !== '';
  const requireFullSpan = query.scheduledDateRangeOverlaps === true;

  if (!hasLower && !hasUpper) {
    if (requireFullSpan) {
      predicates.push(sql`${legacyActivities.startDate} IS NOT NULL`);
      predicates.push(sql`${legacyActivities.endDate} IS NOT NULL`);
    }
    return predicates;
  }

  predicates.push(sql`${legacyActivities.startDate} IS NOT NULL`);

  if (requireFullSpan) {
    predicates.push(sql`${legacyActivities.endDate} IS NOT NULL`);
  }

  if (hasLower) {
    if (requireFullSpan) {
      predicates.push(gte(legacyActivities.endDate, query.startDateFrom!));
    } else {
      predicates.push(
        gte(
          sql`COALESCE(${legacyActivities.endDate}, ${legacyActivities.startDate})`,
          query.startDateFrom!
        )
      );
    }
  }

  if (hasUpper) {
    predicates.push(lte(legacyActivities.startDate, query.startDateTo!));
  }

  return predicates;
}

function legacyRawRecordTextSearch(term: string): SQL {
  return or(
    sql`${legacyActivities.rawRecord}::text ILIKE ${term} ESCAPE '\\'`,
    sql`EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(
        CASE
          WHEN jsonb_typeof(${legacyActivities.rawRecord} -> 'categories') = 'array'
          THEN ${legacyActivities.rawRecord} -> 'categories'
          WHEN jsonb_typeof(${legacyActivities.rawRecord} -> 'category') = 'array'
          THEN ${legacyActivities.rawRecord} -> 'category'
          ELSE '[]'::jsonb
        END
      ) AS cat(val)
      WHERE cat.val ILIKE ${term} ESCAPE '\\'
    )`,
    sql`EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(
        COALESCE(${legacyActivities.rawRecord} -> 'tags', '[]'::jsonb)
      ) AS tag(val)
      WHERE tag.val ILIKE ${term} ESCAPE '\\'
    )`
  )!;
}

export function buildLegacyListPredicates(
  query: FilterActivitiesQueryParams,
  search: string,
  lookupIntent: ActivityListSearchLookupIntent,
  options: LegacyListPredicateOptions
): SQL[] {
  const predicates: SQL[] = [];

  if (query.title) {
    predicates.push(eq(legacyActivities.title, query.title));
  }

  predicates.push(...buildLegacyScheduledOverlapPredicates(query));

  if (query.endDateFrom) {
    predicates.push(gte(legacyActivities.endDate, query.endDateFrom));
  }
  if (query.endDateTo) {
    predicates.push(lte(legacyActivities.endDate, query.endDateTo));
  }

  predicates.push(...applyLegacyStatusPredicates(query, options));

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
          sql`${legacyActivities.summary} ILIKE ${term} ESCAPE '\\'`,
          legacyRawRecordTextSearch(term)
        )!
      );
    }
  }
  return predicates;
}

export function legacyListWhere(
  query: FilterActivitiesQueryParams,
  search: string,
  lookupIntent: ReturnType<typeof parseActivityListSearchLookupIntent>,
  options: LegacyListPredicateOptions
): SQL | undefined {
  const predicates = buildLegacyListPredicates(
    query,
    search,
    lookupIntent,
    options
  );
  return predicates.length > 0 ? and(...predicates) : undefined;
}
