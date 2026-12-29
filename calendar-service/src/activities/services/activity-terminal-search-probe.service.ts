import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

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
  TERMINAL_PROBE_MATCH_LIMIT,
  type ActivityStatusName,
} from '@corpcal/shared';
import {
  reportDataQueryToActivityFindAllFilters,
  type ActivityTerminalSearchProbeQueryParams,
  type ActivityTerminalSearchProbeResponse,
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
import { buildActivityListKeywordSqlConditions } from './activity-list-keyword-sql';
import { legacyListWhere } from './activity-list-legacy-predicates';

@Injectable()
export class ActivityTerminalSearchProbeService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly activitiesService: ActivitiesService,
    private readonly legacyActivitiesService: LegacyActivitiesService
  ) {}

  async probe(
    query: ActivityTerminalSearchProbeQueryParams,
    ctx: RequestContextType,
    options: { includeLegacy: boolean }
  ): Promise<ActivityTerminalSearchProbeResponse> {
    const search = query.search.trim();
    if (!shouldRunActivityListDebouncedSearch(search)) {
      return {
        terminalMatchCount: 0,
        capped: false,
        matches: [],
        legacyMatches: [],
      };
    }

    const lookupIntent = parseActivityListSearchLookupIntent(search);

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
    const includeDeletedRows =
      query.includeDeleted === true &&
      resolveAllowIncludeDeleted(true, userPermissions);

    const terminalStatusIds = [completedStatusId, archivedStatusId].filter(
      (id): id is number => id != null
    );
    if (includeDeletedRows && deletedStatusId != null) {
      terminalStatusIds.push(deletedStatusId);
    }

    const panelFilters = reportDataQueryToActivityFindAllFilters(query);
    const { activityStatusIds: _panelStatus, ...panelWithoutStatus } =
      panelFilters;
    const probeFilters = {
      ...panelWithoutStatus,
      includeCompleted: true,
      includeDeleted: includeDeletedRows,
      activityStatusIds:
        terminalStatusIds.length > 0 ? terminalStatusIds : undefined,
    };

    const dataScope = resolveDataScope(ctx?.dataScope);
    const allowIncludeDeleted = resolveAllowIncludeDeleted(
      probeFilters.includeDeleted,
      userPermissions
    );

    const baseConditions = buildActivityFindAllConditions({
      filters: probeFilters,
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

    const searchConditions = buildActivityListKeywordSqlConditions(
      search,
      lookupIntent,
      keywordUser
    );
    const conditions = [...baseConditions, ...searchConditions];

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const idRows = await this.databaseService.db
      .select({ id: activities.id })
      .from(activities)
      .where(whereClause)
      .limit(TERMINAL_PROBE_MATCH_LIMIT + 1);

    const capped = idRows.length > TERMINAL_PROBE_MATCH_LIMIT;
    const candidateIds = idRows
      .slice(0, TERMINAL_PROBE_MATCH_LIMIT)
      .map((r) => r.id);

    let matches =
      candidateIds.length > 0
        ? await this.activitiesService.findAll(
            {
              ...probeFilters,
              activityIds: candidateIds,
              page: 1,
              limit: TERMINAL_PROBE_MATCH_LIMIT,
            },
            ctx,
            {
              profile: {
                ...HYDRATION_PROFILES.list,
                includeReviewDiff: true,
              },
              outputShape: 'list',
            }
          )
        : [];

    if (!includeDeletedRows && deletedStatusId != null) {
      matches = matches.filter((m) => m.activityStatusId !== deletedStatusId);
    }

    const legacyCompatible =
      options.includeLegacy && !activityListQueryExcludesLegacyRows(query);

    const legacyPredicateOptions = {
      deletedStatusId,
      completedStatusId,
      archivedStatusId,
      canViewDeleted,
      allowIncludeDeleted: includeDeletedRows,
    };

    const legacyProbeQuery = {
      ...query,
      page: 1,
      limit: 20,
      includeCompleted: true,
      includeDeleted: includeDeletedRows,
      activityStatusIds:
        terminalStatusIds.length > 0 ? terminalStatusIds : undefined,
    } satisfies FilterActivitiesQueryParams;

    let legacyMatches: ActivityTerminalSearchProbeResponse['legacyMatches'] =
      [];
    let legacyCapped = false;

    if (legacyCompatible) {
      const legacyWhere = legacyListWhere(
        legacyProbeQuery,
        search,
        lookupIntent,
        legacyPredicateOptions
      );
      const legacyIdRows = await this.databaseService.db
        .select({ id: legacyActivities.id })
        .from(legacyActivities)
        .where(legacyWhere)
        .limit(TERMINAL_PROBE_MATCH_LIMIT + 1);
      legacyCapped = legacyIdRows.length > TERMINAL_PROBE_MATCH_LIMIT;
      const legacyIds = legacyIdRows
        .slice(0, TERMINAL_PROBE_MATCH_LIMIT)
        .map((r) => r.id);
      if (legacyIds.length > 0) {
        const legacyRows =
          await this.legacyActivitiesService.listByIds(legacyIds);
        const byId = new Map(legacyRows.map((r) => [r.id, r]));
        legacyMatches = legacyIds
          .map((id) => byId.get(id))
          .filter((r) => r != null);
      }
    }

    const terminalMatchCount = matches.length + legacyMatches.length;
    const responseCapped = capped || legacyCapped;

    let deletedMatchCount: number | undefined;
    let deletedMatchCountCapped: boolean | undefined;
    if (canViewDeleted && !includeDeletedRows && deletedStatusId != null) {
      const deletedOnlyFilters = {
        ...panelWithoutStatus,
        includeCompleted: true,
        includeDeleted: true,
        activityStatusIds: [deletedStatusId],
      };
      const deletedConditions = [
        ...buildActivityFindAllConditions({
          filters: deletedOnlyFilters,
          deletedStatusId,
          completedStatusId,
          archivedStatusId,
          allowIncludeDeleted: true,
          canViewDeleted: true,
          db: this.databaseService.db,
          dataScope,
        }),
        ...searchConditions,
      ];
      const deletedWhere = and(...deletedConditions);
      const deletedIdRows = await this.databaseService.db
        .select({ id: activities.id })
        .from(activities)
        .where(deletedWhere)
        .limit(TERMINAL_PROBE_MATCH_LIMIT + 1);
      const deletedCapped = deletedIdRows.length > TERMINAL_PROBE_MATCH_LIMIT;
      deletedMatchCountCapped = deletedCapped;
      const raw = deletedIdRows.length;
      if (raw > 0) {
        deletedMatchCount = deletedCapped ? TERMINAL_PROBE_MATCH_LIMIT : raw;
      }
    }

    return {
      terminalMatchCount,
      capped: responseCapped,
      matches,
      legacyMatches,
      ...(deletedMatchCount != null && deletedMatchCount > 0
        ? {
            deletedMatchCount,
            ...(deletedMatchCountCapped ? { deletedMatchCountCapped } : {}),
          }
        : {}),
    };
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
