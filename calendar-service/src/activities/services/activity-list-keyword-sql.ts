import { eq, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';

import { activities } from '@corpcal/database/schema';
import type { ActivityListSearchLookupIntent } from '@corpcal/shared';
import { canViewActivityFieldScope } from '@corpcal/shared/auth';
import { postgresIlikeContainsPattern } from '@corpcal/shared/utils';

/** Permissions used to omit field-scoped keyword predicates (matches response redaction). */
export type ActivityListKeywordScopeUser = {
  permissions: string[];
  roleName: string;
};

function columnIlike(column: AnyColumn, term: string): SQL {
  return sql`${column} ILIKE ${term} ESCAPE '\\'`;
}

function userDisplayNameMatchSql(term: string): SQL {
  return or(
    sql`u.display_name ILIKE ${term} ESCAPE '\\'`,
    sql`u.ad_display_name ILIKE ${term} ESCAPE '\\'`,
    sql`u.ad_username ILIKE ${term} ESCAPE '\\'`,
    sql`u.ad_email ILIKE ${term} ESCAPE '\\'`
  )!;
}

function activeActivityTagMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM activity_tags at
    INNER JOIN tags t ON t.id = at.tag_id
    WHERE at.activity_id = ${activities.id}
      AND at.is_active = true
      AND t.is_active = true
      AND (t.display_name ILIKE ${term} ESCAPE '\\' OR t.name ILIKE ${term} ESCAPE '\\')
  )`;
}

function activeCategoryMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM activity_categories ac
    INNER JOIN categories c ON c.id = ac.category_id
    WHERE ac.activity_id = ${activities.id}
      AND ac.is_active = true
      AND c.is_active = true
      AND (c.display_name ILIKE ${term} ESCAPE '\\' OR c.name ILIKE ${term} ESCAPE '\\')
  )`;
}

function venueSearchMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM venue_addresses va
    WHERE va.activity_id = ${activities.id}
      AND (
        va.venue_name ILIKE ${term} ESCAPE '\\'
        OR va.address_line1 ILIKE ${term} ESCAPE '\\'
        OR va.address_line2 ILIKE ${term} ESCAPE '\\'
        OR va.city ILIKE ${term} ESCAPE '\\'
        OR va.province_or_state ILIKE ${term} ESCAPE '\\'
        OR (
          va.country IS NOT NULL
          AND lower(trim(va.country)) <> 'canada'
          AND va.country ILIKE ${term} ESCAPE '\\'
        )
      )
  )`;
}

function leadTeamMinistryMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM teams lt
    LEFT JOIN organizations lo ON lo.id = lt.primary_organization_id
    WHERE lt.id = ${activities.leadTeamId}
      AND (
        lt.abbreviation ILIKE ${term} ESCAPE '\\'
        OR lt.name ILIKE ${term} ESCAPE '\\'
        OR lt.display_name ILIKE ${term} ESCAPE '\\'
        OR lo.name ILIKE ${term} ESCAPE '\\'
        OR lo.display_name ILIKE ${term} ESCAPE '\\'
      )
  )`;
}

function leadOrganizationMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM activity_organizations ao
    LEFT JOIN organizations o ON o.id = ao.organization_id
    WHERE ao.activity_id = ${activities.id}
      AND ao.is_active = true
      AND (
        ao.organization_name ILIKE ${term} ESCAPE '\\'
        OR o.name ILIKE ${term} ESCAPE '\\'
        OR o.display_name ILIKE ${term} ESCAPE '\\'
        OR o.abbreviation ILIKE ${term} ESCAPE '\\'
      )
  )`;
}

function commsLeadMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM activity_comms_contacts cc
    INNER JOIN users u ON u.id = cc.user_id
    WHERE cc.activity_id = ${activities.id}
      AND cc.is_active = true
      AND cc.is_lead = true
      AND ${userDisplayNameMatchSql(term)}
  )`;
}

function eventPlannerMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM activity_event_planners ep
    LEFT JOIN users u ON u.id = ep.event_planner_id
    WHERE ep.activity_id = ${activities.id}
      AND ep.is_active = true
      AND (
        ep.event_planner_name ILIKE ${term} ESCAPE '\\'
        OR ${userDisplayNameMatchSql(term)}
      )
  )`;
}

function representativeMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM activity_representatives ar
    WHERE ar.activity_id = ${activities.id}
      AND ar.is_active = true
      AND ar.representative_name ILIKE ${term} ESCAPE '\\'
  )`;
}

function commsMaterialMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM activity_comms_materials acm
    INNER JOIN comms_materials cm ON cm.id = acm.comms_material_id
    WHERE acm.activity_id = ${activities.id}
      AND acm.is_active = true
      AND cm.is_active = true
      AND (cm.display_name ILIKE ${term} ESCAPE '\\' OR cm.name ILIKE ${term} ESCAPE '\\')
  )`;
}

function translationLanguageMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM activity_translation_languages atl
    INNER JOIN translated_languages tl ON tl.id = atl.language_id
    WHERE atl.activity_id = ${activities.id}
      AND atl.is_active = true
      AND tl.is_active = true
      AND (
        tl.display_name ILIKE ${term} ESCAPE '\\'
        OR tl.name ILIKE ${term} ESCAPE '\\'
        OR tl.shortcode ILIKE ${term} ESCAPE '\\'
      )
  )`;
}

function activityStatusLabelMatch(term: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM activity_statuses st
    WHERE st.id = ${activities.activityStatusId}
      AND (st.display_name ILIKE ${term} ESCAPE '\\' OR st.name ILIKE ${term} ESCAPE '\\')
  )`;
}

/**
 * SQL boolean for activity list keyword search parity with
 * `activityMatchesSearchKeyword` / Reports in-memory filter.
 */
export function buildActivityListKeywordMatchSql(
  search: string,
  user?: ActivityListKeywordScopeUser
): SQL {
  const term = postgresIlikeContainsPattern(search);
  const parts: SQL[] = [
    columnIlike(activities.title, term),
    columnIlike(activities.displayId, term),
  ];

  const canViewLookAhead =
    user == null || canViewActivityFieldScope(user, 'lookAhead');

  if (canViewLookAhead) {
    parts.push(columnIlike(activities.summaryPlainText, term));
    parts.push(
      sql`(${activities.summaryPlainText} IS NULL AND ${activities.summary} ILIKE ${term} ESCAPE '\\')`
    );
    parts.push(columnIlike(activities.executiveSummaryPlainText, term));
    parts.push(
      sql`(${activities.executiveSummaryPlainText} IS NULL AND ${activities.executiveSummary} ILIKE ${term} ESCAPE '\\')`
    );
    parts.push(columnIlike(activities.lookAheadStatus, term));
    parts.push(columnIlike(activities.lookAheadSection, term));
  }

  parts.push(
    activeActivityTagMatch(term),
    activeCategoryMatch(term),
    venueSearchMatch(term),
    leadTeamMinistryMatch(term),
    leadOrganizationMatch(term),
    commsLeadMatch(term),
    eventPlannerMatch(term),
    representativeMatch(term),
    commsMaterialMatch(term),
    translationLanguageMatch(term),
    activityStatusLabelMatch(term)
  );

  return or(...parts)!;
}

/**
 * SQL conditions for activity list keyword filter (id / displayId lookup or full match).
 */
export function buildActivityListKeywordSqlConditions(
  search: string,
  lookupIntent: ActivityListSearchLookupIntent,
  user?: ActivityListKeywordScopeUser
): SQL[] {
  if (lookupIntent.kind === 'numericId') {
    return [eq(activities.id, lookupIntent.activityId)];
  }
  if (lookupIntent.kind === 'displayId') {
    return [
      sql`lower(trim(${activities.displayId})) = lower(${lookupIntent.displayId})`,
    ];
  }
  return [buildActivityListKeywordMatchSql(search, user)];
}
