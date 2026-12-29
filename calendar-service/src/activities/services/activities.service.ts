import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';

import {
  activities,
  activityCategories,
  activityCommsContacts,
  activityCommsMaterials,
  activityEventPlanners,
  activityHistory,
  activityOrganizations,
  activityRepresentatives,
  activitySectors,
  activitySharedWithTeams,
  activityStatuses,
  activitySubscriptions,
  activityTags,
  activityThemes,
  activityTranslationsRequired,
  categories,
  commsMaterials,
  dateStatuses,
  deletionAudit,
  editLocks,
  releaseTypes,
  teams,
  timeStatuses,
  translatedLanguages,
  translationRequiredStatuses,
  venueAddresses,
} from '@corpcal/database/schema';
import type { Activity } from '@corpcal/database/types';
import {
  ACTIVITY_CATEGORY_IDS_MESSAGE,
  buildEffectiveReviewExemptKeys,
  DEFAULT_CONFIGURABLE_REVIEW_EXEMPT_FIELD_KEYS,
  hasAllPermissions,
  HYDRATION_PROFILES,
  isManualCompleteEligible,
  normalizeActivityStatusLabel,
  pacificCalendarDateFromInstant,
  PERMISSIONS,
  profileIncludesRelation,
  requiredPermissionsForBulkUpdateOperation,
  REVIEW_SNAPSHOT_VERSION,
  SYSTEM_ROLES,
  TBD_LOOKUP_NAME,
  TRANSLATION_NO_TRANSLATIONS_LOOKUP_NAME,
  TRANSLATION_REQUIRED_LOOKUP_NAME,
  type ActivityHydrationProfile,
  type ActivityListItem,
  type ActivityStatusName,
  type EventPlannerDetail,
  type PermissionKey,
  type TimestampWriteContext,
} from '@corpcal/shared';
import type { ActivityFlagResponse } from '@corpcal/shared/api/types';
import {
  activityListItemSchema,
  CLONE_ADVANCED_FIELD_PATHS,
  CLONE_ALLOWED_INCLUDE_PATHS,
  CLONE_MODAL_SCHEDULE_FIELD_KEYS,
  CLONE_NEVER_COPIED_FIELD_KEYS,
  CLONE_ORGANIZATION_FIELD_PATHS,
  CLONE_SYSTEM_FIELD_KEYS,
  type ActivityFormData,
  type ActivityHistoryEntry,
  type ActivityResponse,
  type BulkUnshareActivitiesResult,
  type CloneActivityRequest,
  type CreateActivityRequest,
  type FilterActivitiesQueryParams,
  type GlobalActivityHistoryEntry,
  type HistoryChange,
  type UpdateActivityRequest,
  type VenueAddressBase,
} from '@corpcal/shared/schemas';
import {
  activityTranslationWorkflowActive,
  applyFieldLevelWritePolicy,
  applyUpdateActivityRequestToFormData,
  buildReviewDiffLookups,
  buildReviewSnapshot,
  canonicalizeTranslationFields,
  deriveActivityPlainTextFields,
  diffReviewFields,
  getEmptyReviewBaseline,
  isDeepEqual,
  mapResponseToFormData,
  normalizeReleaseSchedulingPersistence,
  normalizeVenueAddressForForm,
  parseReleaseSchedulingMode,
  plainTextFromActivityRichField,
  stripCommsDependentFields,
  tipTapDocJsonFromPlainText,
  type CommsMaterialReleaseFlags,
  type CommsMaterialReleaseFlagsById,
  type FieldScopeUser,
  type MapResponseToFormDataLookups,
  type TranslationStatusLookupIds,
} from '@corpcal/shared/utils';
import {
  collectActivitySchedulingValidationErrors,
  type ActivitySchedulingFields,
  type ActivitySchedulingLookupResolvers,
} from '@corpcal/shared/validation';

import type { DrizzleDbExecutor } from '../../database/database.provider';
import { DatabaseService } from '../../database/database.service';
import { ApplicationSettingsService } from '../../locks/application-settings.service';
import { LocksService } from '../../locks/locks.service';
import { RecurringLockoutService } from '../../locks/recurring-lockout.service';
import { LookAheadPolicyService } from '../../look-ahead/look-ahead-policy.service';
import { applyLookAheadSectionAutomation } from '../../look-ahead/look-ahead-section-automation';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  resolveDataScope,
  type RequestContext as RequestContextType,
} from '../../policy/dto/user-context.dto';
import {
  getCategoryScopeById,
  getCommsMaterialScopeById,
  getTagScopeById,
} from '../../policy/lookup-scope.helper';
import { PolicyService } from '../../policy/policy.service';
import { TeamsService } from '../../teams/teams.service';
import { ActivitiesGateway } from '../activities.gateway';
import {
  ActivityTimestampPolicyError,
  getActivityTimestampUpdateForWrite,
} from '../utils/activity-timestamp-write';
import { ActivityDataFetcherService } from './activity-data-fetcher.service';
import {
  buildActivityFindAllConditions,
  buildActivityVisibilityCondition,
  resolveAllowIncludeDeleted,
  resolveCanViewDeleted,
} from './activity-find-all-filters';
import { ActivityFlagsService } from './activity-flags.service';
import { ActivityHistoryService } from './activity-history.service';
import { ActivityJunctionService } from './activity-junction.service';
import {
  ActivityMapperService,
  type ActivityMapperRelatedData,
} from './activity-mapper.service';
import { ActivityUtilsService } from './activity-utils.service';

@Injectable()
export class ActivitiesService {
  private readonly logger = new Logger(ActivitiesService.name);
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly activitiesGateway: ActivitiesGateway,
    private readonly activityHistoryService: ActivityHistoryService,
    private readonly junctionService: ActivityJunctionService,
    private readonly dataFetcherService: ActivityDataFetcherService,
    private readonly mapperService: ActivityMapperService,
    private readonly utilsService: ActivityUtilsService,
    private readonly locksService: LocksService,
    private readonly applicationSettings: ApplicationSettingsService,
    private readonly policyService: PolicyService,
    private readonly notificationsService: NotificationsService,
    private readonly teamsService: TeamsService,
    private readonly flagsService: ActivityFlagsService,
    private readonly lookAheadPolicy: LookAheadPolicyService,
    private readonly recurringLockoutService: RecurringLockoutService
  ) {}

  private async getEffectiveReviewExemptFieldKeys(
    executor?: DrizzleDbExecutor
  ): Promise<ReadonlySet<string>> {
    const fromDb =
      await this.applicationSettings.getReviewExemptFieldKeys(executor);
    return buildEffectiveReviewExemptKeys(fromDb);
  }

  private toReviewExemptComparableField(field: string): string {
    if (field === 'sharedWith') {
      return 'sharedWithTeamIds';
    }

    return field;
  }

  private resolveNotificationChangedFields(
    changes: Array<{ field: string; oldValue: unknown; newValue: unknown }>,
    reviewExemptFieldKeys: ReadonlySet<string>
  ): string[] {
    const ignoredFields = new Set<string>([
      'activityStatusId',
      'lastUpdatedBy',
      'lastUpdatedDateTime',
      'timestamp',
    ]);

    return [...new Set(changes.map((change) => change.field))]
      .map((field) => this.toReviewExemptComparableField(field))
      .filter(
        (field) =>
          !ignoredFields.has(field) && !reviewExemptFieldKeys.has(field)
      );
  }

  private async assertCanEditDuringLockout(
    userId: number,
    permissions?: string[]
  ): Promise<void> {
    await this.recurringLockoutService.assertUserCanEditDuringLockout(
      userId,
      permissions
    );
  }

  /**
   * Normalize venue address data by trimming whitespace and converting empty strings to null.
   * This prevents false change detection due to whitespace differences.
   *
   * @param venue - Venue address data to normalize
   * @returns Normalized venue address with trimmed strings and empty strings as null
   */
  private normalizeVenueAddress(
    venue: VenueAddressBase | null | undefined
  ): VenueAddressBase | null {
    if (!venue) {
      return null;
    }

    return {
      venueName:
        typeof venue.venueName === 'string'
          ? venue.venueName.trim() || null
          : (venue.venueName ?? null),
      addressLine1:
        typeof venue.addressLine1 === 'string'
          ? venue.addressLine1.trim() || null
          : (venue.addressLine1 ?? null),
      addressLine2:
        typeof venue.addressLine2 === 'string'
          ? venue.addressLine2.trim() || null
          : (venue.addressLine2 ?? null),
      city:
        typeof venue.city === 'string'
          ? venue.city.trim() || null
          : (venue.city ?? null),
      provinceOrState:
        typeof venue.provinceOrState === 'string'
          ? venue.provinceOrState.trim() || null
          : (venue.provinceOrState ?? null),
      country:
        typeof venue.country === 'string'
          ? venue.country.trim() || null
          : (venue.country ?? null),
    };
  }

  private getForbiddenLookupIds(
    submittedIds: number[],
    existingIds: number[] | undefined,
    userTeamIds: number[] | undefined,
    lookupsById: ReadonlyMap<number, { visibility: string; teamIds?: number[] }>
  ): number[] {
    const existingSet = new Set(existingIds ?? []);
    const userTeamSet = new Set(userTeamIds ?? []);

    const isSelectable = (id: number): boolean => {
      if (existingSet.has(id)) {
        return true;
      }

      const lookup = lookupsById.get(id);
      if (!lookup) {
        return false;
      }

      if (lookup.visibility !== 'team') {
        return true;
      }

      const allowedTeamIds = lookup.teamIds ?? [];
      if (allowedTeamIds.length === 0 || userTeamSet.size === 0) {
        return false;
      }

      return allowedTeamIds.some((teamId) => userTeamSet.has(teamId));
    };

    return submittedIds.filter((id) => !isSelectable(id));
  }

  /**
   * Validates submitted tag IDs are selectable for the user's teams, allowing
   * grandfathered tags already on the activity on update.
   */
  private async validateTagIds(
    tagIds: number[],
    teamIds: number[] | undefined,
    permissions: string[] | undefined,
    existingTagIds?: number[]
  ): Promise<void> {
    if (!tagIds.length) return;
    const canUseAny =
      permissions?.includes(PERMISSIONS.ACTIVITIES.CREATE_ANY) ?? false;
    if (canUseAny) return;

    const scopeById = await getTagScopeById(this.databaseService.db, [
      ...new Set([...tagIds, ...(existingTagIds ?? [])]),
    ]);
    const forbidden = this.getForbiddenLookupIds(
      tagIds,
      existingTagIds,
      teamIds,
      scopeById
    );
    if (forbidden.length > 0) {
      throw new BadRequestException(
        `Tag IDs not available to your teams: ${forbidden.join(', ')}`
      );
    }
  }

  /**
   * Validates submitted category IDs are selectable for the user's teams,
   * allowing grandfathered categories already on the activity on update.
   */
  private async validateCategoryIdsForUser(
    categoryIds: number[],
    teamIds: number[] | undefined,
    permissions: string[] | undefined,
    existingCategoryIds?: number[]
  ): Promise<void> {
    if (!categoryIds.length) return;
    const canUseAny =
      permissions?.includes(PERMISSIONS.ACTIVITIES.CREATE_ANY) ?? false;
    if (canUseAny) return;

    const scopeById = await getCategoryScopeById(this.databaseService.db, [
      ...new Set([...categoryIds, ...(existingCategoryIds ?? [])]),
    ]);
    const forbidden = this.getForbiddenLookupIds(
      categoryIds,
      existingCategoryIds,
      teamIds,
      scopeById
    );
    if (forbidden.length > 0) {
      throw new BadRequestException(
        `Category IDs not available to your teams: ${forbidden.join(', ')}`
      );
    }
  }

  private async validateCommsMaterialIdsForUser(
    commsMaterialIds: number[],
    teamIds: number[] | undefined,
    permissions: string[] | undefined,
    existingCommsMaterialIds?: number[]
  ): Promise<void> {
    if (!commsMaterialIds.length) return;
    const canUseAny =
      permissions?.includes(PERMISSIONS.ACTIVITIES.CREATE_ANY) ?? false;
    if (canUseAny) return;

    const scopeById = await getCommsMaterialScopeById(this.databaseService.db, [
      ...new Set([...commsMaterialIds, ...(existingCommsMaterialIds ?? [])]),
    ]);
    const forbidden = this.getForbiddenLookupIds(
      commsMaterialIds,
      existingCommsMaterialIds,
      teamIds,
      scopeById
    );
    if (forbidden.length > 0) {
      throw new BadRequestException(
        `Comms material IDs not available to your teams: ${forbidden.join(', ')}`
      );
    }
  }

  private async loadCommsMaterialReleaseFlagsById(
    commsMaterialIds: number[]
  ): Promise<CommsMaterialReleaseFlagsById> {
    const uniqueIds = [...new Set(commsMaterialIds)];
    if (uniqueIds.length === 0) {
      return new Map();
    }
    const rows = await this.databaseService.db
      .select({
        id: commsMaterials.id,
        audience: releaseTypes.audience,
        allowsTranslation: releaseTypes.allowsTranslation,
      })
      .from(commsMaterials)
      .leftJoin(releaseTypes, eq(commsMaterials.releaseTypeId, releaseTypes.id))
      .where(inArray(commsMaterials.id, uniqueIds));

    const map = new Map<number, CommsMaterialReleaseFlags>();
    for (const row of rows) {
      if (row.audience == null) {
        continue;
      }
      map.set(row.id, {
        audience: row.audience as 'media' | 'public',
        allowsTranslation: row.allowsTranslation ?? false,
        isReleaseType: true,
      });
    }
    return map;
  }

  private async resolveReleaseTimePersistence(row: {
    releaseSchedulingMode?: string | null;
    releaseTimeOffsetMinutes?: number | null;
    startDate?: string | null;
    startTime?: string | null;
    isAllDay?: boolean | null;
    dateStatusId?: number | null;
    timeStatusId?: number | null;
  }): Promise<{
    releaseSchedulingMode: ReturnType<typeof parseReleaseSchedulingMode>;
    releaseTimeOffsetMinutes: number | null;
    releaseTime: Date | null;
  }> {
    const resolvers = await this.getSchedulingLookupResolvers();
    const dateStatusName =
      row.dateStatusId != null && resolvers.dateStatusNameForId != null
        ? resolvers.dateStatusNameForId(row.dateStatusId)
        : undefined;
    const timeStatusName =
      row.timeStatusId != null && resolvers.timeStatusNameForId != null
        ? resolvers.timeStatusNameForId(row.timeStatusId)
        : undefined;
    const normalized = normalizeReleaseSchedulingPersistence({
      releaseSchedulingMode: parseReleaseSchedulingMode(
        row.releaseSchedulingMode
      ),
      releaseTimeOffsetMinutes: row.releaseTimeOffsetMinutes ?? null,
      startDate: row.startDate,
      startTime: row.startTime,
      isAllDay: row.isAllDay ?? false,
      dateStatusName,
      timeStatusName,
    });
    return {
      releaseSchedulingMode: normalized.releaseSchedulingMode,
      releaseTimeOffsetMinutes: normalized.releaseTimeOffsetMinutes,
      releaseTime: normalized.releaseTime
        ? new Date(normalized.releaseTime)
        : null,
    };
  }

  private async applyCommsDependentFieldCleanup(
    commsMaterialIds: number[] | undefined,
    fields: Pick<
      ActivityFormData,
      | 'newsReleaseOriginId'
      | 'newsReleaseDistributionId'
      | 'translationsRequiredStatusId'
      | 'translationLanguageIds'
      | 'releaseSchedulingMode'
      | 'releaseTimeOffsetMinutes'
    >
  ): Promise<
    Pick<
      ActivityFormData,
      | 'newsReleaseOriginId'
      | 'newsReleaseDistributionId'
      | 'translationsRequiredStatusId'
      | 'translationLanguageIds'
      | 'releaseSchedulingMode'
      | 'releaseTimeOffsetMinutes'
    >
  > {
    const flagsById = await this.loadCommsMaterialReleaseFlagsById(
      commsMaterialIds ?? []
    );
    const cleaned = stripCommsDependentFields(
      {
        ...fields,
        commsMaterialIds: commsMaterialIds ?? [],
      } as ActivityFormData,
      flagsById
    );
    return {
      newsReleaseOriginId: cleaned.newsReleaseOriginId ?? null,
      newsReleaseDistributionId: cleaned.newsReleaseDistributionId ?? null,
      translationsRequiredStatusId:
        cleaned.translationsRequiredStatusId ?? null,
      translationLanguageIds: cleaned.translationLanguageIds ?? [],
      releaseSchedulingMode: cleaned.releaseSchedulingMode ?? null,
      releaseTimeOffsetMinutes: cleaned.releaseTimeOffsetMinutes ?? null,
    };
  }

  /**
   * Load all active lookup rows needed to resolve response display-name arrays
   * (categories, comms materials, translation languages, teams) to form-data
   * ID arrays. Uses unscoped queries so review diffs resolve correctly even
   * when the reviewer's team scoping would hide a category in the picker.
   */
  private async getReviewDiffLookups(): Promise<MapResponseToFormDataLookups> {
    const [categoryRows, commsMaterialRows, translationLanguageRows, teamRows] =
      await Promise.all([
        this.databaseService.db
          .select({
            id: categories.id,
            name: categories.name,
            displayName: categories.displayName,
          })
          .from(categories)
          .where(eq(categories.isActive, true)),
        this.databaseService.db
          .select({
            id: commsMaterials.id,
            name: commsMaterials.name,
            displayName: commsMaterials.displayName,
          })
          .from(commsMaterials)
          .where(eq(commsMaterials.isActive, true)),
        this.databaseService.db
          .select({
            id: translatedLanguages.id,
            name: translatedLanguages.name,
            displayName: translatedLanguages.displayName,
            shortcode: translatedLanguages.shortcode,
          })
          .from(translatedLanguages)
          .where(eq(translatedLanguages.isActive, true)),
        this.databaseService.db
          .select({
            id: teams.id,
            name: teams.name,
            displayName: teams.displayName,
          })
          .from(teams)
          .where(eq(teams.isActive, true)),
      ]);
    return buildReviewDiffLookups({
      categories: categoryRows,
      commsMaterials: commsMaterialRows,
      translationLanguages: translationLanguageRows,
      sharedWithTeams: teamRows,
    });
  }

  /**
   * Build the canonical review snapshot from a fully-hydrated ActivityResponse.
   * Maps the response back to form-data shape (ID-based), then canonicalizes
   * so comparison uses the same normalisation as dirty-field detection.
   */
  private buildSnapshotFromResponse(
    response: ActivityResponse,
    lookups?: MapResponseToFormDataLookups
  ): unknown {
    const formData = mapResponseToFormData(response, lookups);
    return buildReviewSnapshot(formData);
  }

  /**
   * Persist the review snapshot for an activity.
   * Called inside a transaction when status transitions to 'reviewed'.
   */
  private async persistReviewSnapshot(
    db: DrizzleDbExecutor,
    activityId: number,
    response: ActivityResponse,
    lookups?: MapResponseToFormDataLookups
  ): Promise<void> {
    const snapshot = this.buildSnapshotFromResponse(response, lookups);
    await db
      .update(activities)
      .set({
        reviewedFieldSnapshot: snapshot,
        reviewedFieldSnapshotVersion: REVIEW_SNAPSHOT_VERSION,
      })
      .where(eq(activities.id, activityId));
  }

  /**
   * Clear the review snapshot (e.g. on soft delete).
   */
  private async clearReviewSnapshot(
    db: DrizzleDbExecutor,
    activityId: number
  ): Promise<void> {
    await db
      .update(activities)
      .set({
        reviewedFieldSnapshot: null,
        reviewedFieldSnapshotVersion: REVIEW_SNAPSHOT_VERSION,
      })
      .where(eq(activities.id, activityId));
  }

  /**
   * Compute changedFieldsSinceReview from the stored snapshot vs current response.
   * Returns undefined when snapshot version mismatches; [] when status is New (not yet reviewed)
   * or Deleted (soft-deleted activities have no meaningful field diff); otherwise the diff paths
   * vs last Reviewed snapshot (empty baseline when snapshot is null).
   */
  computeChangedFieldsSinceReview(
    response: ActivityResponse,
    snapshot: unknown,
    snapshotVersion: number,
    lookups?: MapResponseToFormDataLookups,
    exemptFieldKeys: ReadonlySet<string> = buildEffectiveReviewExemptKeys(
      DEFAULT_CONFIGURABLE_REVIEW_EXEMPT_FIELD_KEYS
    )
  ): string[] | undefined {
    if (snapshotVersion !== REVIEW_SNAPSHOT_VERSION) {
      return undefined;
    }
    const normalizedStatus = normalizeActivityStatusLabel(
      response.activityStatus
    );
    if (normalizedStatus === 'new' || normalizedStatus === 'deleted') {
      return [];
    }
    const currentFormData = mapResponseToFormData(response, lookups);
    const baseline = snapshot
      ? (snapshot as ReturnType<typeof buildReviewSnapshot>)
      : getEmptyReviewBaseline();
    return diffReviewFields(currentFormData, baseline, { exemptFieldKeys });
  }

  /**
   * Decide whether an update to a currently-Reviewed activity should keep the
   * status as Reviewed rather than transitioning it to Changed.
   *
   * Builds the "before" form representation from the current persisted row,
   * merges the partial DTO on top to get the "after" shape, and runs the
   * review-diff comparison. Code- and admin-configured review-exempt top-level
   * fields are ignored by {@link diffReviewFields}, so updates that touch only
   * those fields preserve Reviewed.
   */
  private async shouldPreserveReviewedStatus(
    activityId: number,
    oldActivity: Activity,
    dto: UpdateActivityRequest
  ): Promise<boolean> {
    const [lookups, exemptFieldKeys] = await Promise.all([
      this.getReviewDiffLookups(),
      this.getEffectiveReviewExemptFieldKeys(),
    ]);
    const related = await this.fetchRelatedForActivityIds(
      [activityId],
      [oldActivity]
    );
    const beforeResponse = this.mapFetchedActivityToResponseDto(
      oldActivity,
      related
    );
    const beforeForm = mapResponseToFormData(beforeResponse, lookups);
    const afterForm = applyUpdateActivityRequestToFormData(beforeForm, dto);
    return (
      diffReviewFields(afterForm, beforeForm, { exemptFieldKeys }).length === 0
    );
  }

  /**
   * One-time deploy backfill: set `reviewed_field_snapshot` to the canonical
   * current form state for **Reviewed** activities that still have a NULL
   * snapshot (e.g. after shipping the review-diff feature).
   */
  async backfillReviewedFieldSnapshotsWhereNull(): Promise<number> {
    const reviewedId = await this.getActivityStatusIdByName('reviewed');
    const targets = await this.databaseService.db
      .select({ id: activities.id })
      .from(activities)
      .where(
        and(
          eq(activities.activityStatusId, reviewedId),
          isNull(activities.reviewedFieldSnapshot)
        )
      );

    const lookups = await this.getReviewDiffLookups();
    let updated = 0;
    for (const { id } of targets) {
      const [row] = await this.databaseService.db
        .select()
        .from(activities)
        .where(eq(activities.id, id))
        .limit(1);
      if (!row) continue;
      const related = await this.fetchRelatedForActivityIds([id], [row]);
      const response = this.mapFetchedActivityToResponseDto(row, related);
      const snapshot = this.buildSnapshotFromResponse(response, lookups);
      await this.databaseService.db
        .update(activities)
        .set({
          reviewedFieldSnapshot: snapshot,
          reviewedFieldSnapshotVersion: REVIEW_SNAPSHOT_VERSION,
        })
        .where(eq(activities.id, id));
      updated++;
    }
    return updated;
  }

  /**
   * Recompute `reviewed_field_snapshot` for all **Reviewed** activities
   * that already have a non-null snapshot. Used after changing the name-to-ID
   * lookup resolution so existing baselines align with the new mapping.
   */
  async recomputeAllReviewedSnapshots(): Promise<number> {
    const reviewedId = await this.getActivityStatusIdByName('reviewed');
    const targets = await this.databaseService.db
      .select({ id: activities.id })
      .from(activities)
      .where(eq(activities.activityStatusId, reviewedId));

    const lookups = await this.getReviewDiffLookups();
    let updated = 0;
    for (const { id } of targets) {
      const [row] = await this.databaseService.db
        .select()
        .from(activities)
        .where(eq(activities.id, id))
        .limit(1);
      if (!row) continue;
      const related = await this.fetchRelatedForActivityIds([id], [row]);
      const response = this.mapFetchedActivityToResponseDto(row, related);
      const snapshot = this.buildSnapshotFromResponse(response, lookups);
      await this.databaseService.db
        .update(activities)
        .set({
          reviewedFieldSnapshot: snapshot,
          reviewedFieldSnapshotVersion: REVIEW_SNAPSHOT_VERSION,
        })
        .where(eq(activities.id, id));
      updated++;
    }
    return updated;
  }

  /**
   * Mock / local DB: for **Changed** activities, persist a synthetic
   * prior-reviewed snapshot so `changedFieldsSinceReview` is non-empty for
   * reviewers (deterministic 1–6 field deltas, weighted toward summary,
   * schedule, and venue).
   */
  async seedMockReviewSnapshotsForChangedActivities(): Promise<number> {
    const changedId = await this.getActivityStatusIdByName('changed');
    const targets = await this.databaseService.db
      .select()
      .from(activities)
      .where(eq(activities.activityStatusId, changedId));

    const [lookups, reviewExemptFieldKeys] = await Promise.all([
      this.getReviewDiffLookups(),
      this.getEffectiveReviewExemptFieldKeys(),
    ]);
    let updated = 0;
    for (const row of targets) {
      const related = await this.fetchRelatedForActivityIds([row.id], [row]);
      const response = this.mapFetchedActivityToResponseDto(row, related);
      const currentForm = mapResponseToFormData(response, lookups);
      const priorForm = this.buildMockPriorReviewForm(
        currentForm,
        row.id,
        reviewExemptFieldKeys
      );
      const snapshot = buildReviewSnapshot(priorForm);
      const diff = diffReviewFields(currentForm, snapshot, {
        exemptFieldKeys: reviewExemptFieldKeys,
      });
      if (diff.length === 0) {
        continue;
      }
      await this.databaseService.db
        .update(activities)
        .set({
          reviewedFieldSnapshot: snapshot,
          reviewedFieldSnapshotVersion: REVIEW_SNAPSHOT_VERSION,
        })
        .where(eq(activities.id, row.id));
      updated++;
    }
    return updated;
  }

  private shiftIsoDateString(
    isoDate: string | undefined,
    deltaDays: number
  ): string | undefined {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return undefined;
    }
    const d = new Date(`${isoDate}T12:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.toISOString().slice(0, 10);
  }

  private tweakClockTime(
    clock: string | undefined,
    deltaMinutes: number
  ): string | undefined {
    if (!clock || !/^\d{2}:\d{2}$/.test(clock)) {
      return undefined;
    }
    const [h, m] = clock.split(':').map((x) => parseInt(x, 10));
    let total = h * 60 + m + deltaMinutes;
    total = ((total % 1440) + 1440) % 1440;
    const nh = Math.floor(total / 60);
    const nm = total % 60;
    return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
  }

  /**
   * Builds a fake "last reviewed" form state that differs from `current` in
   * 1–6 fields (deterministic per activity id).
   */
  private buildMockPriorReviewForm(
    current: ActivityFormData,
    activityId: number,
    exemptFieldKeys: ReadonlySet<string>
  ): ActivityFormData {
    const prior = structuredClone(current);
    const targetCount = 1 + (activityId % 6);
    const pool = [
      'summary',
      'summary',
      'summary',
      'startDate',
      'startDate',
      'endDate',
      'startTime',
      'endTime',
      'venueAddress.venueName',
      'venueAddress.city',
      'venueAddress.addressLine1',
      'venueAddress.addressLine2',
      'title',
    ] as const;

    const selected = new Set<string>();
    let h = activityId * 0x9e3779b9;
    while (selected.size < targetCount) {
      h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
      h ^= h >>> 15;
      selected.add(pool[Math.abs(h) % pool.length]);
    }

    for (const key of selected) {
      if (key.startsWith('venueAddress.')) {
        const sub = key.slice('venueAddress.'.length) as
          | 'venueName'
          | 'addressLine1'
          | 'addressLine2'
          | 'city'
          | 'provinceOrState'
          | 'country';
        prior.venueAddress =
          prior.venueAddress ?? normalizeVenueAddressForForm(null);
        const curVal = prior.venueAddress[sub];
        const base =
          curVal != null && String(curVal).trim() !== ''
            ? String(curVal).trim()
            : 'Venue (prior)';
        (prior.venueAddress as Record<string, string | null>)[sub] =
          base.includes('(prior review)') ? base : `${base} (prior review)`;
        continue;
      }
      if (key === 'summary') {
        const plain = plainTextFromActivityRichField(current.summary);
        const shortened =
          plain.length > 48
            ? plain.slice(0, plain.length - 24).trimEnd()
            : `[Prior reviewed text] ${plain}`;
        prior.summary = tipTapDocJsonFromPlainText(shortened);
        continue;
      }
      if (key === 'title') {
        const t = current.title;
        prior.title = t.endsWith('(prior title)')
          ? t
          : `${t.slice(0, Math.min(120, t.length))} (prior title)`;
        continue;
      }
      if (key === 'startDate') {
        const next = this.shiftIsoDateString(
          current.startDate ?? undefined,
          -7
        );
        if (next) prior.startDate = next;
        continue;
      }
      if (key === 'endDate') {
        const next = this.shiftIsoDateString(current.endDate ?? undefined, -4);
        if (next) prior.endDate = next;
        continue;
      }
      if (key === 'startTime') {
        const next = this.tweakClockTime(current.startTime ?? undefined, -45);
        if (next) prior.startTime = next;
        continue;
      }
      if (key === 'endTime') {
        const next = this.tweakClockTime(current.endTime ?? undefined, -30);
        if (next) prior.endTime = next;
        continue;
      }
    }

    const snap = buildReviewSnapshot(prior);
    const diff = diffReviewFields(current, snap, { exemptFieldKeys });
    if (diff.length === 0) {
      const t = current.title;
      prior.title = t.endsWith('(prior title)')
        ? t
        : `${t.slice(0, Math.min(120, t.length))} (prior title)`;
    }

    return prior;
  }

  /** Operational audit on mutation responses (authorized callers; independent of `canEdit`). */
  private mutationResponseAuditFields(): Pick<
    ActivityMapperRelatedData,
    'includeOperationalLastUpdated'
  > {
    return { includeOperationalLastUpdated: true };
  }

  /**
   * Map a row plus bulk-fetched relations to an {@link ActivityResponse}
   * (no permission-derived flags except optional `canEdit`).
   */
  private mapFetchedActivityToResponseDto(
    activity: Activity,
    related: Awaited<
      ReturnType<ActivitiesService['fetchRelatedForActivityIds']>
    >,
    opts?: {
      canEdit?: boolean;
      flags?: ActivityFlagResponse[];
      includeMutationAudit?: boolean;
    }
  ): ActivityResponse {
    const id = activity.id;
    const { namesMap: categoriesList, idsMap: categoryIdsList } =
      related.categoriesResult;
    const commsContacts = related.commsContactsMap.get(id) ?? [];
    return this.mapperService.mapToResponseDto(activity, {
      categories: categoriesList.get(id) ?? [],
      categoryIds: categoryIdsList.get(id) ?? [],
      tags: related.tagsMap.get(id) ?? [],
      activityStatus: related.activityStatusesMap.get(id),
      dateStatus: related.dateStatusesMap.get(id),
      timeStatus: related.timeStatusesMap.get(id),
      venueStatus: related.venueStatusesMap.get(id),
      venueAddress: related.venueAddressesMap.get(id) ?? null,
      commsMaterials: related.commsMaterialsMap.get(id) ?? [],
      commsMaterialReleases: related.commsMaterialReleasesMap.get(id) ?? [],
      translationsRequired: related.translationsRequiredMap.get(id) ?? [],
      representativesAttending:
        related.representativesAttendingMap.get(id) ?? [],
      sharedWith: related.sharedWithResult.namesMap.get(id) ?? [],
      sharedWithTeamIds: related.sharedWithResult.idsMap.get(id) ?? [],
      commsContacts,
      eventPlannerDetails: related.eventPlannerDetailsMap.get(id) ?? [],
      eventPlanners: related.eventPlannersMap.get(id) ?? [],
      eventPlannerLeadIds: related.eventPlannerIdsMap.get(id) ?? [],
      organizationDetails: related.organizationDetailsMap.get(id) ?? [],
      newsReleaseOrigin: related.newsReleaseOriginsMap.get(id) ?? null,
      newsReleaseDistribution:
        related.newsReleaseDistributionsMap.get(id) ?? null,
      premierRequested: related.premierRequestedMap.get(id) ?? null,
      translationsRequiredStatus:
        related.translationsRequiredStatusMap.get(id) ?? null,
      leadMinistry: related.leadMinistryNamesMap.get(id) ?? null,
      leadMinistryAbbreviation:
        related.leadMinistryAbbreviationsMap.get(id) ?? null,
      leadTeamDisplayName: related.leadTeamDisplayMap.get(id) ?? null,
      ...(opts?.canEdit !== undefined ? { canEdit: opts.canEdit } : {}),
      ...(opts?.includeMutationAudit ? this.mutationResponseAuditFields() : {}),
      flags: opts?.flags ?? [],
    });
  }

  /**
   * Validate that every comms contact userId is an active member of the lead
   * team and has a role that grants activities.edit.
   */
  private async validateCommsContactsForTeam(
    commsContacts: Array<{ userId: number; isLead: boolean }> | undefined,
    leadTeamId: number
  ): Promise<void> {
    if (!commsContacts || commsContacts.length === 0) return;
    const eligible =
      await this.teamsService.getEligibleCommsUserIds(leadTeamId);
    const invalid = commsContacts.filter((c) => !eligible.has(c.userId));
    if (invalid.length > 0) {
      const ids = invalid.map((c) => c.userId).join(', ');
      throw new BadRequestException(
        `Comms contact(s) [${ids}] are not eligible for lead team ${leadTeamId}. ` +
          'Contacts must be active members of the lead team with activities.edit permission.'
      );
    }
  }

  /**
   * Fetch related data for the given activity IDs, scoped by hydration profile.
   */
  private emptyCategoriesResult(): {
    namesMap: Map<number, string[]>;
    idsMap: Map<number, number[]>;
  } {
    return { namesMap: new Map(), idsMap: new Map() };
  }

  /** Empty shape for the shared-with fetcher (names for display, IDs for membership checks). */
  private emptySharedWithResult(): {
    namesMap: Map<number, string[]>;
    idsMap: Map<number, number[]>;
  } {
    return { namesMap: new Map(), idsMap: new Map() };
  }

  private async fetchRelatedForActivityIds(
    activityIds: number[],
    activityRows: Activity[],
    profile: ActivityHydrationProfile = HYDRATION_PROFILES.detail
  ) {
    if (activityIds.length === 0) {
      return {
        categoriesResult: this.emptyCategoriesResult(),
        tagsMap: new Map(),
        activityStatusesMap: new Map(),
        dateStatusesMap: new Map(),
        timeStatusesMap: new Map(),
        venueStatusesMap: new Map(),
        venueAddressesMap: new Map(),
        commsMaterialsMap: new Map(),
        commsMaterialReleasesMap: new Map(),
        translationsRequiredMap: new Map(),
        representativesAttendingMap: new Map(),
        sharedWithResult: this.emptySharedWithResult(),
        commsContactsMap: new Map(),
        organizationDetailsMap: new Map(),
        eventPlannerDetailsMap: new Map(),
        eventPlannersMap: new Map(),
        eventPlannerIdsMap: new Map(),
        newsReleaseOriginsMap: new Map(),
        newsReleaseDistributionsMap: new Map(),
        premierRequestedMap: new Map(),
        translationsRequiredStatusMap: new Map(),
        leadMinistryNamesMap: new Map(),
        leadMinistryAbbreviationsMap: new Map(),
        leadTeamDisplayMap: new Map(),
      };
    }

    const needs = (key: Parameters<typeof profileIncludesRelation>[1]) =>
      profileIncludesRelation(profile, key);

    const [
      categoriesResult,
      tagsMap,
      activityStatusesMap,
      dateStatusesMap,
      timeStatusesMap,
      venueStatusesMap,
      venueAddressesMap,
      commsMaterialsMap,
      commsMaterialReleasesMap,
      translationsRequiredMap,
      representativesAttendingMap,
      sharedWithResult,
      commsContactsMap,
      organizationDetailsMap,
      eventPlannerDetailsMap,
      newsReleaseOriginsMap,
      newsReleaseDistributionsMap,
      premierRequestedMap,
      translationsRequiredStatusMap,
      leadMinistryNamesMap,
      leadMinistryAbbreviationsMap,
      leadTeamDisplayMap,
    ] = await Promise.all([
      needs('categories')
        ? this.dataFetcherService.fetchCategoriesForActivities(activityIds)
        : Promise.resolve(this.emptyCategoriesResult()),
      needs('tags')
        ? this.dataFetcherService.fetchTagsForActivities(activityIds)
        : Promise.resolve(new Map()),
      needs('activityStatus')
        ? this.dataFetcherService.fetchActivityStatusesForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('dateStatus')
        ? this.dataFetcherService.fetchDateStatusesForActivities(activityIds)
        : Promise.resolve(new Map()),
      needs('timeStatus')
        ? this.dataFetcherService.fetchTimeStatusesForActivities(activityIds)
        : Promise.resolve(new Map()),
      needs('venueStatus')
        ? this.dataFetcherService.fetchVenueStatusesForActivities(activityIds)
        : Promise.resolve(new Map()),
      needs('venueAddress')
        ? this.dataFetcherService.fetchVenueAddressesForActivities(activityIds)
        : Promise.resolve(new Map()),
      needs('commsMaterials')
        ? this.dataFetcherService.fetchCommsMaterialsForActivities(activityIds)
        : Promise.resolve(new Map()),
      needs('commsMaterialReleases')
        ? this.dataFetcherService.fetchCommsMaterialReleasesForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('translationsRequired')
        ? this.dataFetcherService.fetchTranslationsRequiredForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('representativesAttending')
        ? this.dataFetcherService.fetchRepresentativesAttendingForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('sharedWith')
        ? this.dataFetcherService.fetchSharedWithTeamsForActivities(activityIds)
        : Promise.resolve(this.emptySharedWithResult()),
      needs('commsContacts')
        ? this.dataFetcherService.fetchCommsContactsForActivities(activityIds)
        : Promise.resolve(
            new Map<
              number,
              Array<{ userId: number; name: string; isLead: boolean }>
            >()
          ),
      needs('organizationDetails')
        ? this.dataFetcherService.fetchOrganizationDetailsForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('eventPlannerDetails')
        ? this.dataFetcherService.fetchEventPlannerDetailsForActivities(
            activityIds
          )
        : Promise.resolve(new Map<number, EventPlannerDetail[]>()),
      needs('newsReleaseOrigin')
        ? this.dataFetcherService.fetchNewsReleaseOriginsForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('newsReleaseDistribution')
        ? this.dataFetcherService.fetchNewsReleaseDistributionsForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('premierRequested')
        ? this.dataFetcherService.fetchPremierRequestedForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('translationsRequiredStatus')
        ? this.dataFetcherService.fetchTranslationsRequiredStatusForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('leadMinistry')
        ? this.dataFetcherService.fetchLeadMinistryNamesForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('leadMinistryAbbreviation')
        ? this.dataFetcherService.fetchLeadMinistryAbbreviationsForActivities(
            activityIds
          )
        : Promise.resolve(new Map()),
      needs('leadTeamDisplay')
        ? this.dataFetcherService.fetchLeadTeamDisplayForActivities(
            activityRows.map((a) => ({ id: a.id, leadTeamId: a.leadTeamId }))
          )
        : Promise.resolve(new Map()),
    ]);
    // Derive eventPlannersMap and eventPlannerIdsMap from details for backward compatibility
    const eventPlannersMap = new Map<number, string[]>();
    const eventPlannerIdsMap = new Map<number, number[]>();
    for (const [activityId, details] of eventPlannerDetailsMap) {
      eventPlannersMap.set(
        activityId,
        details.map((d) => d.name)
      );
      eventPlannerIdsMap.set(
        activityId,
        details
          .filter((d) => d.eventPlannerId != null)
          .map((d) => d.eventPlannerId as number)
      );
    }
    return {
      categoriesResult,
      tagsMap,
      activityStatusesMap,
      dateStatusesMap,
      timeStatusesMap,
      venueStatusesMap,
      venueAddressesMap,
      commsMaterialsMap,
      commsMaterialReleasesMap,
      translationsRequiredMap,
      representativesAttendingMap,
      sharedWithResult,
      commsContactsMap,
      organizationDetailsMap,
      eventPlannerDetailsMap,
      eventPlannersMap,
      eventPlannerIdsMap,
      newsReleaseOriginsMap,
      newsReleaseDistributionsMap,
      premierRequestedMap,
      translationsRequiredStatusMap,
      leadMinistryNamesMap,
      leadMinistryAbbreviationsMap,
      leadTeamDisplayMap,
    };
  }

  /**
   * Normalize representatives array by filtering valid entries and sorting consistently.
   * For comparison purposes, we normalize based on the unique identifier:
   * - If representativeId is present, we use that (ignore representativeName for lookup entries)
   * - If only representativeName is present, we use that (freeform entry)
   * This prevents false change detection from representativeName lookups.
   *
   * @param reps - Array of representatives to normalize
   * @returns Normalized array with sorted, canonical representatives for comparison
   */
  private normalizeRepresentatives(
    reps:
      | Array<{
          representativeId?: number | null;
          representativeName?: string | null;
        }>
      | undefined
  ): Array<{
    representativeId: number | null;
    representativeName: string | null;
  }> | null {
    if (!reps || !Array.isArray(reps) || reps.length === 0) {
      return null;
    }

    // Filter to only valid entries (must have at least one identifier)
    const validReps = reps
      .filter(
        (r) =>
          (typeof r.representativeId === 'number' && r.representativeId > 0) ||
          (typeof r.representativeName === 'string' &&
            r.representativeName.trim().length > 0)
      )
      .map((r) => {
        const repId =
          typeof r.representativeId === 'number' && r.representativeId > 0
            ? r.representativeId
            : null;
        const repName =
          typeof r.representativeName === 'string'
            ? r.representativeName.trim() || null
            : null;

        // For comparison: if we have a representativeId (lookup table entry),
        // set representativeName to null so that looked-up names don't cause false change detection.
        // Only keep representativeName for freeform entries (where representativeId is null).
        return {
          representativeId: repId,
          representativeName: repId ? null : repName,
        };
      });

    if (validReps.length === 0) {
      return null;
    }

    // Sort for consistent comparison: by representativeId first, then by name
    validReps.sort((a, b) => {
      if (a.representativeId && b.representativeId) {
        return a.representativeId - b.representativeId;
      }
      if (a.representativeId) return -1;
      if (b.representativeId) return 1;
      return (a.representativeName || '').localeCompare(
        b.representativeName || ''
      );
    });

    return validReps;
  }

  /**
   * Resolve activity status ID by status name (e.g. 'new', 'reviewed', 'changed').
   */
  private async getActivityStatusIdByName(
    name: ActivityStatusName
  ): Promise<number> {
    const [row] = await this.databaseService.db
      .select({ id: activityStatuses.id })
      .from(activityStatuses)
      .where(eq(activityStatuses.name, name))
      .limit(1);
    if (!row) {
      throw new BadRequestException(
        `Activity status '${name}' not found in database`
      );
    }
    return row.id;
  }

  /**
   * Resolve activity status name by ID (for checking delete_requested/deleted).
   */
  private async getActivityStatusNameById(id: number): Promise<string | null> {
    const [row] = await this.databaseService.db
      .select({ name: activityStatuses.name })
      .from(activityStatuses)
      .where(eq(activityStatuses.id, id))
      .limit(1);
    return row?.name ?? null;
  }

  private async getDateStatusNameById(id: number): Promise<string> {
    const [row] = await this.databaseService.db
      .select({ name: dateStatuses.name })
      .from(dateStatuses)
      .where(eq(dateStatuses.id, id))
      .limit(1);
    return row?.name ?? 'unknown';
  }

  private async getTimeStatusNameById(id: number): Promise<string> {
    const [row] = await this.databaseService.db
      .select({ name: timeStatuses.name })
      .from(timeStatuses)
      .where(eq(timeStatuses.id, id))
      .limit(1);
    return row?.name ?? 'unknown';
  }

  private async resolveTranslationStatusLookupIds(): Promise<TranslationStatusLookupIds> {
    const rows = await this.databaseService.db
      .select({
        id: translationRequiredStatuses.id,
        name: translationRequiredStatuses.name,
      })
      .from(translationRequiredStatuses);

    const byName = new Map(rows.map((row) => [row.name, row.id]));
    const tbdId = byName.get(TBD_LOOKUP_NAME);
    const requiredId = byName.get(TRANSLATION_REQUIRED_LOOKUP_NAME);
    const noTranslationsId =
      byName.get(TRANSLATION_NO_TRANSLATIONS_LOOKUP_NAME) ??
      byName.get('not_required');

    if (tbdId == null || requiredId == null || noTranslationsId == null) {
      throw new InternalServerErrorException(
        'Translation required statuses are not fully configured in lookups.'
      );
    }

    return { tbdId, requiredId, noTranslationsId };
  }

  private async applyTranslationFieldCanonicalization(
    commsMaterialIds: number[],
    fields: Pick<
      ActivityFormData,
      'translationsRequiredStatusId' | 'translationLanguageIds'
    >
  ): Promise<
    Pick<
      ActivityFormData,
      'translationsRequiredStatusId' | 'translationLanguageIds'
    >
  > {
    const flagsById =
      await this.loadCommsMaterialReleaseFlagsById(commsMaterialIds);
    const cleaned = stripCommsDependentFields(
      {
        commsMaterialIds,
        translationsRequiredStatusId:
          fields.translationsRequiredStatusId ?? null,
        translationLanguageIds: fields.translationLanguageIds ?? [],
      } as ActivityFormData,
      flagsById
    );
    const lookupIds = await this.resolveTranslationStatusLookupIds();
    const workflowActive = activityTranslationWorkflowActive(
      commsMaterialIds,
      flagsById
    );
    return canonicalizeTranslationFields(
      {
        translationsRequiredStatusId:
          cleaned.translationsRequiredStatusId ?? null,
        translationLanguageIds: cleaned.translationLanguageIds ?? [],
      },
      lookupIds,
      { translationWorkflowActive: workflowActive }
    );
  }

  private async getSchedulingLookupResolvers(): Promise<ActivitySchedulingLookupResolvers> {
    const [dateRows, timeRows] = await Promise.all([
      this.databaseService.db
        .select({ id: dateStatuses.id, name: dateStatuses.name })
        .from(dateStatuses),
      this.databaseService.db
        .select({ id: timeStatuses.id, name: timeStatuses.name })
        .from(timeStatuses),
    ]);
    const dateMap = new Map(dateRows.map((r) => [r.id, r.name]));
    const timeMap = new Map(timeRows.map((r) => [r.id, r.name]));
    return {
      dateStatusNameForId: (id) => dateMap.get(id),
      timeStatusNameForId: (id) => timeMap.get(id),
    };
  }

  private async assertActivitySchedulingRules(
    data: ActivitySchedulingFields,
    mode: 'create' | 'update' | 'clone'
  ): Promise<void> {
    const resolvers = await this.getSchedulingLookupResolvers();
    const errors = collectActivitySchedulingValidationErrors(
      data,
      mode,
      resolvers
    );
    if (errors.length > 0) {
      throw new BadRequestException(errors[0]?.message ?? 'Invalid scheduling');
    }
  }

  /**
   * Resolve the first (lowest sort_order) date and time status IDs for use as
   * server-side defaults when the create request omits them.
   */
  private async resolveDefaultDateTimeStatusIds(): Promise<{
    dateStatusId: number;
    timeStatusId: number;
  }> {
    const [dateRow] = await this.databaseService.db
      .select({ id: dateStatuses.id })
      .from(dateStatuses)
      .orderBy(dateStatuses.sortOrder)
      .limit(1);
    const [timeRow] = await this.databaseService.db
      .select({ id: timeStatuses.id })
      .from(timeStatuses)
      .orderBy(timeStatuses.sortOrder)
      .limit(1);
    if (dateRow?.id == null) {
      throw new InternalServerErrorException(
        'No date statuses configured in lookups.'
      );
    }
    if (timeRow?.id == null) {
      throw new InternalServerErrorException(
        'No time statuses configured in lookups.'
      );
    }
    return {
      dateStatusId: dateRow.id,
      timeStatusId: timeRow.id,
    };
  }

  /**
   * Create a new activity with related junction table records.
   * Initial activityStatusId is set by backend: 'reviewed' if user has activities.review and markAsReviewed, else 'new'.
   * Client activityStatusId is ignored.
   * When context.permissions does not include activities.create.any, lead team must be in context.teamIds.
   */
  async create(
    dto: CreateActivityRequest,
    userId: number,
    context?: {
      roleName?: string;
      permissions?: string[];
      teamIds?: number[];
    },
    options?: {
      /**
       * Additional structured `HistoryChange` entries appended to the
       * auto-recorded `created` history row. Used by the clone flow to record
       * provenance (source activity id / displayId) on the new activity.
       */
      extraCreateChanges?: HistoryChange[];
    }
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId, context?.permissions);

    applyFieldLevelWritePolicy(dto as Record<string, unknown>, {
      permissions: context?.permissions ?? [],
      roleName: context?.roleName ?? '',
    });

    // Extract junction table IDs, venue address, and status/options from the DTO
    // activityStatusId is ignored (backend sets from markAsReviewed + activities.review permission)
    const {
      categoryIds,
      tagIds,
      commsMaterialIds,
      translationLanguageIds,
      sharedWithTeamIds,
      commsContacts: commsContactsArray,
      eventPlanners: eventPlannersArray,
      organizations: organizationsArray,
      representatives,
      venueAddress,
      activityHistoryNotes,
      activityStatusId: _activityStatusIdIgnored,
      markAsReviewed,
      commsContactLeadId: _commsContactLeadIdCreateIgnored,
      ...activityData
    } = dto;

    const canReview =
      context?.permissions?.includes(PERMISSIONS.ACTIVITIES.REVIEW) ?? false;
    const initialStatusName: ActivityStatusName =
      canReview && markAsReviewed === true ? 'reviewed' : 'new';
    const initialStatusId =
      await this.getActivityStatusIdByName(initialStatusName);

    // leadTeamId is required
    if (
      activityData.leadTeamId == null ||
      typeof activityData.leadTeamId !== 'number'
    ) {
      throw new BadRequestException('leadTeamId is required');
    }

    const [leadTeam] = await this.databaseService.db
      .select({
        id: teams.id,
        name: teams.name,
        abbreviation: teams.abbreviation,
        primaryOrganizationId: teams.primaryOrganizationId,
      })
      .from(teams)
      .where(eq(teams.id, activityData.leadTeamId))
      .limit(1);
    if (!leadTeam) {
      throw new BadRequestException(
        `Team with ID ${activityData.leadTeamId} not found`
      );
    }

    // Data scope: without activities.create.any, user may only create for teams they belong to.
    // Guards enforce permission; service enforces scope.
    const canCreateAny =
      context?.permissions?.includes(PERMISSIONS.ACTIVITIES.CREATE_ANY) ??
      false;
    if (!canCreateAny) {
      const teamIds = context?.teamIds;
      if (!Array.isArray(teamIds) || teamIds.length === 0) {
        throw new ForbiddenException(
          'You may only create activities for teams you belong to.'
        );
      }
      if (!teamIds.includes(activityData.leadTeamId)) {
        throw new ForbiddenException(
          'You may only create activities for teams you belong to.'
        );
      }
    }

    if (!categoryIds?.length) {
      throw new BadRequestException(ACTIVITY_CATEGORY_IDS_MESSAGE);
    }
    await this.utilsService.validateCategoryIds(categoryIds);
    await this.validateCategoryIdsForUser(
      categoryIds,
      context?.teamIds,
      context?.permissions
    );
    if (tagIds?.length) {
      await this.validateTagIds(tagIds, context?.teamIds, context?.permissions);
    }
    if (commsMaterialIds?.length) {
      await this.validateCommsMaterialIdsForUser(
        commsMaterialIds,
        context?.teamIds,
        context?.permissions
      );
    }
    const commsCleaned = await this.applyCommsDependentFieldCleanup(
      commsMaterialIds,
      {
        newsReleaseOriginId: activityData.newsReleaseOriginId ?? null,
        newsReleaseDistributionId:
          activityData.newsReleaseDistributionId ?? null,
        translationsRequiredStatusId:
          activityData.translationsRequiredStatusId ?? null,
        translationLanguageIds: translationLanguageIds ?? [],
        releaseSchedulingMode: activityData.releaseSchedulingMode ?? null,
        releaseTimeOffsetMinutes: activityData.releaseTimeOffsetMinutes ?? null,
      }
    );
    Object.assign(activityData, commsCleaned);
    const translatedFields = await this.applyTranslationFieldCanonicalization(
      commsMaterialIds ?? [],
      {
        translationsRequiredStatusId:
          commsCleaned.translationsRequiredStatusId ?? null,
        translationLanguageIds: commsCleaned.translationLanguageIds ?? [],
      }
    );
    Object.assign(activityData, translatedFields);
    const translationLanguageIdsForInsert =
      translatedFields.translationLanguageIds ?? [];
    const defaultDateTimeStatusesForAutomation =
      await this.resolveDefaultDateTimeStatusIds();
    const automatedLookAhead = await applyLookAheadSectionAutomation({
      db: this.databaseService.db,
      isConfidential: activityData.isConfidential ?? false,
      isIssue: activityData.isIssue ?? false,
      dateStatusId:
        activityData.dateStatusId ??
        defaultDateTimeStatusesForAutomation.dateStatusId,
      categoryId: categoryIds[0],
      existingSection: null,
      existingIsManual: false,
      dtoSection: activityData.lookAheadSection,
      dtoIsManual: activityData.lookAheadSectionIsManual,
      hasDtoSection: Object.prototype.hasOwnProperty.call(
        activityData,
        'lookAheadSection'
      ),
      hasDtoIsManual: Object.prototype.hasOwnProperty.call(
        activityData,
        'lookAheadSectionIsManual'
      ),
    });
    activityData.lookAheadSection = automatedLookAhead.lookAheadSection;
    activityData.lookAheadSectionIsManual =
      automatedLookAhead.lookAheadSectionIsManual;
    if (activityData.isLongTermOutlook === undefined) {
      activityData.isLongTermOutlook = false;
    }
    await this.lookAheadPolicy.assertAllowedLookAheadSection(
      activityData.lookAheadSection
    );
    const {
      translationsRequiredStatusId: dtoTranslationStatus,
      dateStatusId: dtoDateStatus,
      timeStatusId: dtoTimeStatus,
      significance: dtoSignificance,
      ...activityRowWithoutDefaults
    } = activityData;

    const defaultDateTimeStatuses =
      await this.resolveDefaultDateTimeStatusIds();

    const activityRowForInsert = {
      ...activityRowWithoutDefaults,
      significance: dtoSignificance ?? null,
      dateStatusId: dtoDateStatus ?? defaultDateTimeStatuses.dateStatusId,
      timeStatusId: dtoTimeStatus ?? defaultDateTimeStatuses.timeStatusId,
      translationsRequiredStatusId: dtoTranslationStatus ?? null,
      ...deriveActivityPlainTextFields({
        summary: activityRowWithoutDefaults.summary,
        executiveSummary: activityRowWithoutDefaults.executiveSummary,
      }),
    };

    await this.assertActivitySchedulingRules(
      {
        startDate: activityRowForInsert.startDate,
        endDate: activityRowForInsert.endDate,
        startTime: activityRowForInsert.startTime,
        endTime: activityRowForInsert.endTime,
        isAllDay: activityRowForInsert.isAllDay,
        dateStatusId: activityRowForInsert.dateStatusId,
        timeStatusId: activityRowForInsert.timeStatusId,
      },
      'create'
    );

    const releaseTimePersistence =
      await this.resolveReleaseTimePersistence(activityRowForInsert);
    Object.assign(activityRowForInsert, releaseTimePersistence);

    await this.validateCommsContactsForTeam(
      commsContactsArray,
      activityData.leadTeamId
    );

    const now = new Date();

    // Use transaction to ensure atomicity of activity and junction table inserts
    const result = await this.databaseService.db.transaction(async (tx) => {
      // Insert activity with displayId: null (will be updated after getting activity ID)
      // activityData contains only core activity fields (junction table fields were destructured out)
      // activityStatusId is set by backend from initialStatusId (client value ignored)
      const newActivity: Omit<
        typeof activities.$inferInsert,
        | 'id'
        | 'displayId'
        | 'createdBy'
        | 'lastUpdatedBy'
        | 'createdDateTime'
        | 'lastUpdatedDateTime'
        | 'publicLastUpdatedBy'
        | 'publicLastUpdatedDateTime'
        | 'rowVersion'
      > & {
        displayId: null;
        createdBy: number;
        createdDateTime: Date;
        lastUpdatedBy: number;
        lastUpdatedDateTime: Date;
        publicLastUpdatedBy: number;
        publicLastUpdatedDateTime: Date;
      } = {
        ...activityRowForInsert,
        activityStatusId: initialStatusId,
        displayId: null,
        createdBy: userId,
        createdDateTime: now,
        ...getActivityTimestampUpdateForWrite({
          context: 'create',
          userId,
          now,
        }),
      };

      // Insert the activity
      const [created] = await tx
        .insert(activities)
        .values(newActivity)
        .returning();

      const activityId = created.id;

      // Insert venue address if provided
      if (venueAddress) {
        const normalizedVenue = this.normalizeVenueAddress(venueAddress);
        if (normalizedVenue) {
          await this.junctionService.insertVenueAddress(
            tx,
            activityId,
            normalizedVenue
          );
        }
      }

      // Insert junction table records in parallel
      await Promise.all([
        // Categories
        this.junctionService.insertJunctionRecords(
          tx,
          activityCategories,
          activityId,
          categoryIds,
          (id: number) => ({ categoryId: id }),
          userId,
          now
        ),
        // Tags
        this.junctionService.insertJunctionRecords(
          tx,
          activityTags,
          activityId,
          tagIds,
          (id: number) => ({ tagId: id }),
          userId,
          now
        ),
        // Comms Materials
        this.junctionService.insertJunctionRecords(
          tx,
          activityCommsMaterials,
          activityId,
          commsMaterialIds,
          (id: number) => ({ commsMaterialId: id }),
          userId,
          now
        ),
        // Translation Languages
        this.junctionService.insertJunctionRecords(
          tx,
          activityTranslationsRequired,
          activityId,
          translationLanguageIdsForInsert,
          (id: number) => ({ languageId: id }),
          userId,
          now
        ),
        // Shared With Teams
        this.junctionService.insertJunctionRecords(
          tx,
          activitySharedWithTeams,
          activityId,
          sharedWithTeamIds,
          (id: number) => ({ teamId: id }),
          userId,
          now
        ),
        // Comms Contacts (with isLead flag)
        this.junctionService.insertCommsContacts(
          tx,
          activityId,
          commsContactsArray,
          now
        ),
        // Event planners
        this.junctionService.insertEventPlanners(
          tx,
          activityId,
          eventPlannersArray,
          now
        ),
        this.junctionService.insertOrganizations(
          tx,
          activityId,
          organizationsArray,
          now
        ),
        // Representatives with attending status
        this.junctionService.insertRepresentatives(
          tx,
          activityId,
          representatives,
          now
        ),
      ]);

      const displayId = this.utilsService.computeDisplayIdFromLeadContext({
        activityId,
        teamAbbreviation: leadTeam.abbreviation,
      });
      await tx
        .update(activities)
        .set({ displayId })
        .where(eq(activities.id, activityId));

      return { ...created, displayId };
    });

    // Fetch the created activity with all related data (bypass visibility — creator just inserted it)
    const createdActivity = await this.findOne(result.id, {
      dataScope: { bypass: true, teamIds: [] },
    });

    // Record activity creation in history (include initial status)
    const createdChanges: HistoryChange[] = [
      {
        field: 'activityStatusId',
        oldValue: null,
        newValue: initialStatusId,
      },
    ];
    if (options?.extraCreateChanges?.length) {
      createdChanges.push(...options.extraCreateChanges);
    }
    await this.activityHistoryService.recordChange(
      result.id,
      userId,
      'created',
      createdChanges,
      activityHistoryNotes?.trim() || undefined
    );

    // When created as Reviewed, persist the review snapshot so the diff starts empty.
    if (initialStatusName === 'reviewed' && createdActivity) {
      const lookups = await this.getReviewDiffLookups();
      await this.persistReviewSnapshot(
        this.databaseService.db,
        result.id,
        createdActivity,
        lookups
      );
    }

    // Broadcast to all clients that a new activity was created
    // Only broadcast if the activity was successfully fetched
    if (createdActivity) {
      this.activitiesGateway.broadcastActivityCreated(createdActivity.id);
    }

    await this.notificationsService.notifyActivityCreateOrStatusChange({
      activityId: result.id,
      actorUserId: userId,
      changeType: 'create',
    });

    return createdActivity;
  }

  /**
   * Get activity IDs visible to the given teams by visibility rules:
   * - Global: all activities with visibility = 'global' (visible to everyone).
   * - Team: when teamIds.length > 0, activities with visibility = 'team' where
   *   leadTeamId is in teamIds OR activity is in activity_shared_with_teams for one of teamIds.
   * When teamIds.length === 0, only global visibility activities are returned.
   */
  private async getVisibleActivityIdsForTeams(
    teamIds: number[]
  ): Promise<Set<number>> {
    const globalIds = await this.databaseService.db
      .select({ id: activities.id })
      .from(activities)
      .where(eq(activities.visibility, 'global'))
      .then((rows) => new Set(rows.map((r) => r.id)));

    if (teamIds.length === 0) {
      return globalIds;
    }

    const [teamLeadIds, teamSharedIds] = await Promise.all([
      this.databaseService.db
        .select({ id: activities.id })
        .from(activities)
        .where(
          and(
            eq(activities.visibility, 'team'),
            inArray(activities.leadTeamId, teamIds)
          )
        )
        .then((rows) => new Set(rows.map((r) => r.id))),
      this.databaseService.db
        .selectDistinct({ activityId: activitySharedWithTeams.activityId })
        .from(activitySharedWithTeams)
        .where(
          and(
            inArray(activitySharedWithTeams.teamId, teamIds),
            eq(activitySharedWithTeams.isActive, true)
          )
        )
        .then(async (rows) => {
          const sharedIds = rows.map((r) => r.activityId);
          if (sharedIds.length === 0) return new Set<number>();
          return this.databaseService.db
            .select({ id: activities.id })
            .from(activities)
            .where(
              and(
                eq(activities.visibility, 'team'),
                inArray(activities.id, sharedIds)
              )
            )
            .then((activityRows) => new Set(activityRows.map((r) => r.id)));
        }),
    ]);

    return new Set<number>([...globalIds, ...teamLeadIds, ...teamSharedIds]);
  }

  /**
   * Activity ids the request may open on the detail page, or `null` when all ids
   * are openable (data-scope bypass).
   */
  async resolveOpenableActivityIdsForRequest(
    ctx?: RequestContextType
  ): Promise<Set<number> | null> {
    const dataScope = resolveDataScope(ctx?.dataScope);
    const canView =
      ctx?.user?.permissions?.includes(PERMISSIONS.ACTIVITIES.VIEW) ?? false;
    if (!canView) {
      return new Set();
    }
    if (dataScope.bypass) {
      return null;
    }
    return this.getVisibleActivityIdsForTeams(dataScope.teamIds);
  }

  /**
   * Openable ids among a report payload only (avoids loading the full visible-id corpus).
   */
  async resolveOpenableActivityIdsAmong(
    ctx: RequestContextType | undefined,
    activityIds: number[]
  ): Promise<Set<number> | null> {
    const uniqueIds = [...new Set(activityIds)];
    if (uniqueIds.length === 0) {
      return new Set();
    }

    const dataScope = resolveDataScope(ctx?.dataScope);
    const canView =
      ctx?.user?.permissions?.includes(PERMISSIONS.ACTIVITIES.VIEW) ?? false;
    if (!canView) {
      return new Set();
    }
    if (dataScope.bypass) {
      return null;
    }

    const rows = await this.databaseService.db
      .select({ id: activities.id })
      .from(activities)
      .where(
        and(
          inArray(activities.id, uniqueIds),
          buildActivityVisibilityCondition(
            this.databaseService.db,
            dataScope.teamIds
          )
        )
      );

    return new Set(rows.map((r) => r.id));
  }

  /**
   * Find all activities with optional filtering
   * @param filters - Optional query filters (title, dates, status, etc.)
   * @param ctx - Request context (user + dataScope). Enforces activity visibility by default;
   *   pass `{ dataScope: { bypass: true } }` only for intentional internal full-access callers.
   * @param options - Hydration profile controls which relations are batch-loaded.
   */
  async findAll(
    filters: FilterActivitiesQueryParams | undefined,
    ctx: RequestContextType | undefined,
    options: {
      profile?: ActivityHydrationProfile;
      outputShape: 'list';
      /** When true with list output, attaches active edit locks (activity list page only). */
      includeEditLocks?: boolean;
      /** Curated Look Ahead publication: skip team visibility on the query. */
      publicationScope?: boolean;
    }
  ): Promise<ActivityListItem[]>;
  async findAll(
    filters?: FilterActivitiesQueryParams,
    ctx?: RequestContextType,
    options?: {
      profile?: ActivityHydrationProfile;
      outputShape?: 'detail';
      includeEditLocks?: boolean;
      publicationScope?: boolean;
    }
  ): Promise<ActivityResponse[]>;
  async findAll(
    filters?: FilterActivitiesQueryParams,
    ctx?: RequestContextType,
    options?: {
      profile?: ActivityHydrationProfile;
      outputShape?: 'list' | 'detail';
      /** When true with list output, attaches active edit locks (activity list page only). */
      includeEditLocks?: boolean;
      publicationScope?: boolean;
    }
  ): Promise<ActivityListItem[] | ActivityResponse[]> {
    const profile = options?.profile ?? HYDRATION_PROFILES.detail;
    const outputShape = options?.outputShape ?? 'detail';
    const includeEditLocks =
      options?.includeEditLocks === true && outputShape === 'list';
    let activityResults: Activity[];

    // Resolve status IDs for default exclusions
    const [deletedStatus] = await this.databaseService.db
      .select({ id: activityStatuses.id })
      .from(activityStatuses)
      .where(eq(activityStatuses.name, 'deleted' satisfies ActivityStatusName))
      .limit(1);
    const [completedStatus] = await this.databaseService.db
      .select({ id: activityStatuses.id })
      .from(activityStatuses)
      .where(
        eq(activityStatuses.name, 'completed' satisfies ActivityStatusName)
      )
      .limit(1);
    const [archivedStatus] = await this.databaseService.db
      .select({ id: activityStatuses.id })
      .from(activityStatuses)
      .where(eq(activityStatuses.name, 'archived' satisfies ActivityStatusName))
      .limit(1);

    const deletedStatusId = deletedStatus?.id;
    const completedStatusId = completedStatus?.id;
    const archivedStatusId = archivedStatus?.id;

    const userPermissions = ctx?.user?.permissions;
    const canViewDeleted = resolveCanViewDeleted(userPermissions);
    const allowIncludeDeleted = resolveAllowIncludeDeleted(
      filters?.includeDeleted,
      userPermissions
    );

    const dataScope = resolveDataScope(ctx?.dataScope);

    if (filters) {
      const conditions = buildActivityFindAllConditions({
        filters,
        deletedStatusId,
        completedStatusId,
        archivedStatusId,
        allowIncludeDeleted,
        canViewDeleted,
        db: this.databaseService.db,
        dataScope,
        publicationScope: options?.publicationScope,
      });

      if (conditions.length > 0) {
        activityResults = await this.databaseService.db
          .select()
          .from(activities)
          .where(and(...conditions));
      } else {
        activityResults = await this.databaseService.db
          .select()
          .from(activities);
      }
    } else {
      // No filters: exclude deleted only (other callers e.g. calendar may want completed)
      const conditions: SQL[] = [];
      if (deletedStatusId !== undefined) {
        conditions.push(ne(activities.activityStatusId, deletedStatusId));
      }
      if (!dataScope.bypass) {
        conditions.push(
          buildActivityVisibilityCondition(
            this.databaseService.db,
            dataScope.teamIds
          )
        );
      }
      if (conditions.length > 0) {
        activityResults = await this.databaseService.db
          .select()
          .from(activities)
          .where(and(...conditions));
      } else {
        activityResults = await this.databaseService.db
          .select()
          .from(activities);
      }
    }

    const activityIds = activityResults.map((a) => a.id);
    const hasEditPermission =
      ctx?.user?.permissions?.includes(PERMISSIONS.ACTIVITIES.EDIT) ?? false;
    const isListOutput = outputShape === 'list';
    const hasReviewPermission =
      ctx?.user?.permissions?.includes(PERMISSIONS.ACTIVITIES.REVIEW) ?? false;
    const canReview = profile.includeReviewDiff === true && hasReviewPermission;
    const shouldFetchReviewExemptFieldKeys = canReview && !isListOutput;
    const userTeamIds = ctx?.user?.teamIds ?? [];
    const fetchFlags = profile.includeFlags === true && userTeamIds.length > 0;
    const [
      related,
      reviewLookups,
      reviewExemptFieldKeys,
      flagsMap,
      editLockMap,
    ] = await Promise.all([
      this.fetchRelatedForActivityIds(activityIds, activityResults, profile),
      canReview ? this.getReviewDiffLookups() : Promise.resolve(undefined),
      shouldFetchReviewExemptFieldKeys
        ? this.getEffectiveReviewExemptFieldKeys()
        : Promise.resolve(undefined),
      fetchFlags
        ? this.flagsService.fetchFlagsForActivities(activityIds, userTeamIds)
        : Promise.resolve(new Map<number, ActivityFlagResponse[]>()),
      includeEditLocks
        ? this.locksService.getActiveActivityLocksForIds(activityIds)
        : Promise.resolve(
            new Map<number, { userId: number; username: string }>()
          ),
    ]);
    const { namesMap: categoriesMap, idsMap: categoryIdsMap } =
      related.categoriesResult;

    if (isListOutput) {
      return activityResults.map((activity) => {
        const relatedData = this.buildMapperRelatedDataForActivity(activity, {
          related,
          categoriesMap,
          categoryIdsMap,
          flagsMap,
          profile,
          ctx,
          hasEditPermission,
          dataScope,
        });
        if (canReview && reviewLookups) {
          const responseForDiff: ActivityResponse =
            this.mapperService.buildResponseDto(activity, relatedData);
          // List-view reviewer highlighting should reflect all changed fields,
          // including review-exempt scheduling fields (date/time status).
          relatedData.changedFieldsSinceReview =
            this.computeChangedFieldsSinceReview(
              responseForDiff,
              activity.reviewedFieldSnapshot,
              activity.reviewedFieldSnapshotVersion,
              reviewLookups,
              new Set<string>()
            );
        }
        const item = this.mapperService.mapToListItemDto(activity, relatedData);
        if (!includeEditLocks) {
          return item;
        }
        return activityListItemSchema.parse({
          ...item,
          editLock: editLockMap.get(activity.id) ?? null,
        });
      });
    }

    return activityResults.map((activity) => {
      const relatedData = this.buildMapperRelatedDataForActivity(activity, {
        related,
        categoriesMap,
        categoryIdsMap,
        flagsMap,
        profile,
        ctx,
        hasEditPermission,
        dataScope,
      });
      const response = this.mapperService.mapToResponseDto(
        activity,
        relatedData
      );
      if (canReview) {
        response.changedFieldsSinceReview =
          this.computeChangedFieldsSinceReview(
            response,
            activity.reviewedFieldSnapshot,
            activity.reviewedFieldSnapshotVersion,
            reviewLookups,
            reviewExemptFieldKeys
          );
      }
      return response;
    });
  }

  private buildMapperRelatedDataForActivity(
    activity: Activity,
    ctx: {
      related: Awaited<
        ReturnType<ActivitiesService['fetchRelatedForActivityIds']>
      >;
      categoriesMap: Map<number, string[]>;
      categoryIdsMap: Map<number, number[]>;
      flagsMap: Map<number, ActivityFlagResponse[]>;
      profile: ActivityHydrationProfile;
      ctx?: RequestContextType;
      hasEditPermission: boolean;
      dataScope?: RequestContextType['dataScope'];
    }
  ): ActivityMapperRelatedData {
    const commsContacts: Array<{
      userId: number;
      name: string;
      isLead: boolean;
    }> = ctx.related.commsContactsMap.get(activity.id) ?? [];
    const canEdit =
      ctx.profile.includeCanEdit === true &&
      ctx.ctx?.user &&
      ctx.hasEditPermission &&
      this.computeCanEdit(
        activity.leadTeamId,
        commsContacts.map((c) => c.userId),
        ctx.ctx.user.id,
        ctx.ctx.user.teamIds,
        this.isEditBypassRole(ctx.ctx.user.roleName)
      );

    return {
      categories: ctx.categoriesMap.get(activity.id) ?? [],
      categoryIds: ctx.categoryIdsMap.get(activity.id) ?? [],
      tags: ctx.related.tagsMap.get(activity.id) ?? [],
      activityStatus: ctx.related.activityStatusesMap.get(activity.id),
      dateStatus: ctx.related.dateStatusesMap.get(activity.id),
      timeStatus: ctx.related.timeStatusesMap.get(activity.id),
      venueStatus: ctx.related.venueStatusesMap.get(activity.id),
      venueAddress: ctx.related.venueAddressesMap.get(activity.id) ?? null,
      commsMaterials: ctx.related.commsMaterialsMap.get(activity.id) ?? [],
      commsMaterialReleases:
        ctx.related.commsMaterialReleasesMap.get(activity.id) ?? [],
      translationsRequired:
        ctx.related.translationsRequiredMap.get(activity.id) ?? [],
      representativesAttending:
        ctx.related.representativesAttendingMap.get(activity.id) ?? [],
      sharedWith: ctx.related.sharedWithResult.namesMap.get(activity.id) ?? [],
      sharedWithTeamIds:
        ctx.related.sharedWithResult.idsMap.get(activity.id) ?? [],
      commsContacts,
      eventPlannerDetails:
        ctx.related.eventPlannerDetailsMap.get(activity.id) ?? [],
      eventPlanners: ctx.related.eventPlannersMap.get(activity.id) ?? [],
      eventPlannerLeadIds:
        ctx.related.eventPlannerIdsMap.get(activity.id) ?? [],
      organizationDetails:
        ctx.related.organizationDetailsMap.get(activity.id) ?? [],
      newsReleaseOrigin:
        ctx.related.newsReleaseOriginsMap.get(activity.id) ?? null,
      newsReleaseDistribution:
        ctx.related.newsReleaseDistributionsMap.get(activity.id) ?? null,
      premierRequested:
        ctx.related.premierRequestedMap.get(activity.id) ?? null,
      translationsRequiredStatus:
        ctx.related.translationsRequiredStatusMap.get(activity.id) ?? null,
      leadMinistry: ctx.related.leadMinistryNamesMap.get(activity.id) ?? null,
      leadMinistryAbbreviation:
        ctx.related.leadMinistryAbbreviationsMap.get(activity.id) ?? null,
      leadTeamDisplayName:
        ctx.related.leadTeamDisplayMap.get(activity.id) ?? null,
      canEdit: canEdit ?? undefined,
      flags: ctx.flagsMap.get(activity.id) ?? [],
    };
  }

  /**
   * Whether the current user can edit this activity (comms contact, lead-team member, or bypass).
   */
  private computeCanEdit(
    leadTeamId: number | null,
    commsContactUserIds: number[],
    userId: number | undefined,
    teamIds: number[] | undefined,
    bypass: boolean
  ): boolean {
    if (userId === undefined) return false;
    if (bypass) return true;
    if (commsContactUserIds.includes(userId)) return true;
    if (
      leadTeamId != null &&
      Array.isArray(teamIds) &&
      teamIds.includes(leadTeamId)
    ) {
      return true;
    }
    return false;
  }

  /**
   * Mirrors CanEditActivityGuard's bypass check (Admin/System Admin only).
   * Not the same as data-scope view bypass, which also covers Advanced
   * Viewer/Advanced Editor and would falsely report canEdit for them.
   */
  private isEditBypassRole(roleName: string | undefined): boolean {
    return (
      roleName === SYSTEM_ROLES.ADMIN || roleName === SYSTEM_ROLES.SYSTEM_ADMIN
    );
  }

  /**
   * Find one activity by ID. When dataScope is provided and bypass is false, returns 404 if the activity is not visible to the user's teams.
   */
  async findOne(
    id: number,
    ctx?: RequestContextType
  ): Promise<ActivityResponse> {
    const dataScope = resolveDataScope(ctx?.dataScope);
    const [activity] = await this.databaseService.db
      .select()
      .from(activities)
      .where(eq(activities.id, id))
      .limit(1);

    if (!activity) {
      throw new NotFoundException(`Activity #${id} not found`);
    }

    if (!dataScope.bypass) {
      const visibleIds = await this.getVisibleActivityIdsForTeams(
        dataScope.teamIds
      );
      if (!visibleIds.has(id)) {
        throw new NotFoundException(`Activity #${id} not found`);
      }
    }

    // Fetch related data
    const canReview =
      ctx?.user?.permissions?.includes(PERMISSIONS.ACTIVITIES.REVIEW) ?? false;
    const userTeamIds = ctx?.user?.teamIds ?? [];
    const [related, reviewLookups, reviewExemptFieldKeys, flags] =
      await Promise.all([
        this.fetchRelatedForActivityIds([id], [activity]),
        canReview ? this.getReviewDiffLookups() : Promise.resolve(undefined),
        canReview
          ? this.getEffectiveReviewExemptFieldKeys()
          : Promise.resolve(undefined),
        userTeamIds.length > 0
          ? this.flagsService.fetchFlagsForActivity(id, userTeamIds)
          : Promise.resolve([]),
      ]);
    const commsContacts: Array<{
      userId: number;
      name: string;
      isLead: boolean;
    }> = related.commsContactsMap.get(id) ?? [];
    const hasEditPermission =
      ctx?.user?.permissions?.includes(PERMISSIONS.ACTIVITIES.EDIT) ?? false;
    const canEdit =
      ctx?.user &&
      hasEditPermission &&
      this.computeCanEdit(
        activity.leadTeamId,
        commsContacts.map((c) => c.userId),
        ctx.user.id,
        ctx.user.teamIds,
        this.isEditBypassRole(ctx.user.roleName)
      );

    const response = this.mapFetchedActivityToResponseDto(activity, related, {
      canEdit: canEdit ?? undefined,
      flags,
    });

    if (canReview) {
      response.changedFieldsSinceReview = this.computeChangedFieldsSinceReview(
        response,
        activity.reviewedFieldSnapshot,
        activity.reviewedFieldSnapshotVersion,
        reviewLookups,
        reviewExemptFieldKeys
      );
    }

    const canComplete =
      ctx?.user?.permissions?.includes(PERMISSIONS.ACTIVITIES.COMPLETE) ??
      false;
    if (canComplete) {
      const statusName = related.activityStatusesMap.get(activity.id);
      const dateStatusName = related.dateStatusesMap?.get(activity.id);
      const timeStatusName = related.timeStatusesMap?.get(activity.id);
      const eligibility = isManualCompleteEligible(Date.now(), {
        activityStatusName: normalizeActivityStatusLabel(
          String(statusName ?? '')
        ),
        dateStatusName: normalizeActivityStatusLabel(
          String(dateStatusName ?? '')
        ),
        timeStatusName: normalizeActivityStatusLabel(
          String(timeStatusName ?? '')
        ),
        endDate: activity.endDate ? String(activity.endDate) : null,
        endTime: activity.endTime ?? null,
        isAllDay: activity.isAllDay,
      });
      response.markCompleteEligible = eligibility.eligible;
    }

    return response;
  }

  /**
   * Applies a permission-authorized list bulk action without taking or releasing
   * individual edit locks.
   */
  async bulkUpdate(
    dto: import('@corpcal/shared/schemas').BulkUpdateActivitiesRequest,
    userId: number,
    context: {
      roleName?: string;
      permissions?: string[];
      teamIds?: number[];
    }
  ): Promise<ActivityResponse[]> {
    const operation = dto.operation;
    let requiredKeys: readonly PermissionKey[];
    try {
      requiredKeys = requiredPermissionsForBulkUpdateOperation(operation);
    } catch {
      throw new BadRequestException(
        `Unsupported bulk activity operation: ${dto.operation}`
      );
    }
    if (!hasAllPermissions(context.permissions, requiredKeys)) {
      throw new ForbiddenException(
        `You do not have permission to perform this bulk activity operation.`
      );
    }

    if (
      dto.operation === 'flag' &&
      (dto.flagTeamId == null || !context.teamIds?.includes(dto.flagTeamId))
    ) {
      throw new ForbiddenException(
        'You are not a member of the specified flag team.'
      );
    }

    const results: ActivityResponse[] = [];
    for (const activityId of dto.activityIds) {
      if (
        dto.operation === 'review' ||
        dto.operation === 'issue' ||
        dto.operation === 'tags' ||
        dto.operation === 'sharedWith'
      ) {
        await this.assertCanBulkEditActivity(activityId, userId, context);
      }

      switch (dto.operation) {
        case 'review':
          results.push(
            await this.update(
              activityId,
              { markAsReviewed: true },
              userId,
              context,
              { bypassEditLock: true, timestampWriteContext: 'bulk' }
            )
          );
          break;
        case 'issue':
          results.push(
            await this.update(activityId, { isIssue: true }, userId, context, {
              bypassEditLock: true,
              timestampWriteContext: 'bulk',
            })
          );
          break;
        case 'tags': {
          const { tagIds } = dto;
          if (tagIds === undefined) {
            throw new BadRequestException(
              'tagIds is required for the tags operation.'
            );
          }
          results.push(
            await this.updateTags(activityId, tagIds, userId, {
              permissions: context.permissions,
              timestampWriteContext: 'bulk',
            })
          );
          break;
        }
        case 'sharedWith': {
          const { teamIds } = dto;
          if (teamIds === undefined) {
            throw new BadRequestException(
              'teamIds is required for the sharedWith operation.'
            );
          }
          // Bulk sharing adds teams rather than replacing the list, so one
          // activity's existing shares are not silently dropped.
          results.push(
            await this.addSharedWithTeams(activityId, teamIds, userId, {
              permissions: context.permissions,
              timestampWriteContext: 'bulk',
            })
          );
          break;
        }
        case 'flag': {
          const { flagTeamId, assigneeIds } = dto;
          if (flagTeamId === undefined || assigneeIds === undefined) {
            throw new BadRequestException(
              'flagTeamId and assigneeIds are required for the flag operation.'
            );
          }
          await this.flagsService.syncFlags(
            activityId,
            flagTeamId,
            assigneeIds,
            userId
          );
          this.activitiesGateway.broadcastActivityUpdated(activityId);
          results.push(await this.findOne(activityId));
          break;
        }
        case 'delete': {
          const { deleteReason } = dto;
          if (deleteReason === undefined) {
            throw new BadRequestException(
              'deleteReason is required for the delete operation.'
            );
          }
          results.push(
            await this.softDelete(activityId, deleteReason, userId, context)
          );
          break;
        }
      }
    }
    return results;
  }

  /**
   * Optimistic concurrency check. Rejects a save when the activity changed after the
   * timestamp the client loaded, so an editor cannot overwrite a concurrent change
   * (for example a team that unshared itself while the form was open).
   */
  private assertNotModifiedSince(
    activity: Pick<Activity, 'lastUpdatedDateTime'>,
    ifUnmodifiedSince: string | undefined
  ): void {
    if (!ifUnmodifiedSince) return;

    const expected = new Date(ifUnmodifiedSince).getTime();
    if (Number.isNaN(expected)) {
      throw new BadRequestException('ifUnmodifiedSince must be a valid date.');
    }

    const current = activity.lastUpdatedDateTime
      ? new Date(activity.lastUpdatedDateTime).getTime()
      : null;
    if (current === null || Number.isNaN(current)) return;

    // Timestamps round-trip through JSON at millisecond precision; allow equality.
    if (current > expected) {
      throw new ConflictException(
        'This activity was updated by someone else. Refresh to see the latest changes before saving.'
      );
    }
  }

  /** Matches CanEditActivityGuard for bulk operations that bypass its route guard. */
  private async assertCanBulkEditActivity(
    activityId: number,
    userId: number,
    context: {
      roleName?: string;
      teamIds?: number[];
    }
  ): Promise<void> {
    const isBypass =
      context.roleName === SYSTEM_ROLES.ADMIN ||
      context.roleName === SYSTEM_ROLES.SYSTEM_ADMIN;
    if (isBypass) return;

    const [isCommsContact, leadTeamId] = await Promise.all([
      this.policyService.isCommsContactForActivity(activityId, userId),
      this.policyService.getLeadTeamIdForActivity(activityId),
    ]);
    const isLeadTeamMember =
      leadTeamId != null && context.teamIds?.includes(leadTeamId) === true;
    if (isCommsContact || isLeadTeamMember) return;

    throw new ForbiddenException(
      'You may only edit activities where you are a comms contact or lead-team member. This activity is shared with your team for viewing only.'
    );
  }

  /**
   * Update an activity
   */
  async update(
    id: number,
    dto: UpdateActivityRequest,
    userId: number,
    context?: {
      roleName?: string;
      permissions?: string[];
      teamIds?: number[];
    },
    options?: {
      bypassEditLock?: boolean;
      timestampWriteContext?: TimestampWriteContext;
    }
  ): Promise<ActivityResponse> {
    // Resolve existence first so missing IDs return 404 instead of lock-required 423.
    const [oldActivity] = await this.databaseService.db
      .select()
      .from(activities)
      .where(eq(activities.id, id))
      .limit(1);

    if (!oldActivity) {
      throw new NotFoundException(`Activity with ID ${id} not found`);
    }

    const ifUnmodifiedSince = dto.ifUnmodifiedSince;
    this.assertNotModifiedSince(oldActivity, ifUnmodifiedSince);

    await this.assertCanEditDuringLockout(userId, context?.permissions);

    const existingLock = options?.bypassEditLock
      ? null
      : await this.locksService.getLockForEntity('activity', id);
    if (!options?.bypassEditLock) {
      if (!existingLock) {
        throw new HttpException(
          {
            statusCode: HttpStatus.LOCKED,
            message:
              'You must acquire an edit lock before updating this activity.',
            locked: true,
            lockRequired: true,
          },
          HttpStatus.LOCKED
        );
      }
      if (existingLock.userId !== userId) {
        throw new HttpException(
          {
            statusCode: HttpStatus.LOCKED,
            message: 'This activity is being edited by another user.',
            locked: true,
            lockedBy: {
              userId: existingLock.userId,
              username: existingLock.username,
              acquiredAt: existingLock.acquiredAt,
              expiresAt: existingLock.expiresAt,
              idleExpiresAt: existingLock.idleExpiresAt,
            },
          },
          HttpStatus.LOCKED
        );
      }
    }

    const currentStatusName = await this.getActivityStatusNameById(
      oldActivity.activityStatusId
    );
    const canEditWhenBlocked =
      context?.permissions?.includes(PERMISSIONS.ACTIVITIES.DELETE_ANY) ??
      false;

    // Reject update when activity is delete_requested or deleted unless caller
    // may edit blocked activities (mirrors UI canEditWhenBlocked / clone guard).
    if (
      (currentStatusName === 'delete_requested' ||
        currentStatusName === 'deleted') &&
      !canEditWhenBlocked
    ) {
      throw new ConflictException(
        `Activity cannot be updated when status is '${currentStatusName}'. Restore the activity first.`
      );
    }

    applyFieldLevelWritePolicy(dto as Record<string, unknown>, {
      permissions: context?.permissions ?? [],
      roleName: context?.roleName ?? '',
    });

    // Extract junction table IDs and venue address from DTO; omit activityStatusId, markAsReviewed, markAsCompleted (backend sets status)
    const {
      categoryIds,
      tagIds,
      commsMaterialIds,
      translationLanguageIds,
      sharedWithTeamIds,
      commsContacts: commsContactsArray,
      eventPlanners: eventPlannersArray,
      organizations: organizationsArray,
      representatives,
      venueAddress,
      activityHistoryNotes,
      activityStatusId: _activityStatusIdIgnored,
      markAsReviewed: _markAsReviewedIgnored,
      markAsCompleted: _markAsCompletedIgnored,
      commsContactLeadId: _commsContactLeadIdUiIgnored,
      ifUnmodifiedSince: _ifUnmodifiedSinceIgnored,
      renewPublicLastUpdated,
      ...activityUpdateData
    } = dto;

    const timestampWriteContext = options?.timestampWriteContext ?? 'userPatch';

    // Compute new status. Do not use DTO activityStatusId.
    const canReview =
      context?.permissions?.includes(PERMISSIONS.ACTIVITIES.REVIEW) ?? false;
    const canComplete =
      context?.permissions?.includes(PERMISSIONS.ACTIVITIES.COMPLETE) ?? false;

    let newStatusName: ActivityStatusName;

    if (currentStatusName === 'delete_requested' && canEditWhenBlocked) {
      newStatusName = 'delete_requested';
    } else if (currentStatusName === 'deleted' && canEditWhenBlocked) {
      newStatusName = 'deleted';
    } else if (dto.markAsCompleted === true) {
      if (!canComplete) {
        throw new ForbiddenException(
          'You do not have permission to complete activities.'
        );
      }

      // Validate eligibility for manual completion
      const eligibility = isManualCompleteEligible(Date.now(), {
        activityStatusName: currentStatusName ?? '',
        dateStatusName: await this.getDateStatusNameById(
          oldActivity.dateStatusId
        ),
        timeStatusName: await this.getTimeStatusNameById(
          oldActivity.timeStatusId
        ),
        endDate: oldActivity.endDate ? String(oldActivity.endDate) : null,
        endTime: oldActivity.endTime ?? null,
        isAllDay: oldActivity.isAllDay,
      });

      if (!eligibility.eligible) {
        throw new ConflictException(
          `Activity cannot be completed: ${eligibility.reason}`
        );
      }

      newStatusName = 'completed';
    } else if (canReview && dto.markAsReviewed === true) {
      newStatusName = 'reviewed';
    } else if (currentStatusName === 'new') {
      newStatusName = 'new';
    } else if (currentStatusName === 'completed' && canComplete) {
      newStatusName = 'completed';
    } else if (
      currentStatusName === 'reviewed' &&
      (await this.shouldPreserveReviewedStatus(id, oldActivity, dto))
    ) {
      // Updates that touch only review-exempt fields (e.g. sharing/visibility)
      // must not regress a Reviewed activity back to Changed.
      newStatusName = 'reviewed';
    } else {
      newStatusName = 'changed';
    }

    const computedStatusId =
      await this.getActivityStatusIdByName(newStatusName);

    // Normalize venue address to prevent false change detection from whitespace differences
    const normalizedVenueAddress =
      venueAddress !== undefined
        ? this.normalizeVenueAddress(venueAddress)
        : undefined;

    // Capture existing related data for history (before transaction)
    const venueRows = await this.databaseService.db
      .select()
      .from(venueAddresses)
      .where(eq(venueAddresses.activityId, id))
      .limit(1);
    const existingVenue = venueRows[0] ?? null;

    const existingComms = await this.databaseService.db
      .select({
        userId: activityCommsContacts.userId,
        isLead: activityCommsContacts.isLead,
      })
      .from(activityCommsContacts)
      .where(
        and(
          eq(activityCommsContacts.activityId, id),
          eq(activityCommsContacts.isActive, true)
        )
      );

    const existingSharedTeamIds =
      sharedWithTeamIds === undefined
        ? undefined
        : (
            await this.databaseService.db
              .select({ teamId: activitySharedWithTeams.teamId })
              .from(activitySharedWithTeams)
              .where(
                and(
                  eq(activitySharedWithTeams.activityId, id),
                  eq(activitySharedWithTeams.isActive, true)
                )
              )
          ).map((row) => row.teamId);

    // Validate comms contacts belong to the (possibly updated) lead team
    const effectiveLeadTeamId =
      (activityUpdateData as Partial<Activity>).leadTeamId ??
      oldActivity.leadTeamId;
    if (effectiveLeadTeamId != null) {
      await this.validateCommsContactsForTeam(
        commsContactsArray,
        effectiveLeadTeamId
      );
    }

    const existingRepresentatives = await this.databaseService.db
      .select({
        representativeId: activityRepresentatives.representativeId,
        representativeName: activityRepresentatives.representativeName,
      })
      .from(activityRepresentatives)
      .where(
        and(
          eq(activityRepresentatives.activityId, id),
          eq(activityRepresentatives.isActive, true)
        )
      );

    // Data scope: when changing leadTeamId, user without create.any may only set a team they belong to.
    if (
      dto.leadTeamId !== undefined &&
      context?.permissions &&
      !context.permissions.includes(PERMISSIONS.ACTIVITIES.CREATE_ANY)
    ) {
      const teamIds = context.teamIds;
      if (!Array.isArray(teamIds) || teamIds.length === 0) {
        throw new ForbiddenException(
          'You may only set lead team to a team you belong to.'
        );
      }
      if (!teamIds.includes(dto.leadTeamId)) {
        throw new ForbiddenException(
          'You may only set lead team to a team you belong to.'
        );
      }
    }

    // Validate categories outside the transaction so we do not hold a txn
    // connection while borrowing another from the pool (pool starvation under load).
    if (categoryIds !== undefined) {
      await this.utilsService.validateCategoryIds(categoryIds);
      const existingCategoryRows = await this.databaseService.db
        .select({ categoryId: activityCategories.categoryId })
        .from(activityCategories)
        .where(eq(activityCategories.activityId, id));
      const existingCategoryIds = existingCategoryRows.map((c) => c.categoryId);
      await this.validateCategoryIdsForUser(
        categoryIds,
        context?.teamIds,
        context?.permissions,
        existingCategoryIds
      );
    }
    if (tagIds !== undefined) {
      const existingTagRows = await this.databaseService.db
        .select({ tagId: activityTags.tagId })
        .from(activityTags)
        .where(eq(activityTags.activityId, id));
      const existingTagIds = existingTagRows.map((t) => t.tagId);
      if (tagIds.length > 0) {
        await this.validateTagIds(
          tagIds,
          context?.teamIds,
          context?.permissions,
          existingTagIds
        );
      }
    }
    if (commsMaterialIds !== undefined) {
      const existingCommsRows = await this.databaseService.db
        .select({ commsMaterialId: activityCommsMaterials.commsMaterialId })
        .from(activityCommsMaterials)
        .where(eq(activityCommsMaterials.activityId, id));
      const existingCommsMaterialIds = existingCommsRows.map(
        (r) => r.commsMaterialId
      );
      if (commsMaterialIds.length > 0) {
        await this.validateCommsMaterialIdsForUser(
          commsMaterialIds,
          context?.teamIds,
          context?.permissions,
          existingCommsMaterialIds
        );
      }
    }

    let effectiveTranslationLanguageIds: number[] | undefined =
      translationLanguageIds;

    if (commsMaterialIds !== undefined) {
      const existingLangRows = await this.databaseService.db
        .select({ languageId: activityTranslationsRequired.languageId })
        .from(activityTranslationsRequired)
        .where(
          and(
            eq(activityTranslationsRequired.activityId, id),
            eq(activityTranslationsRequired.isActive, true)
          )
        );
      const commsCleaned = await this.applyCommsDependentFieldCleanup(
        commsMaterialIds,
        {
          newsReleaseOriginId:
            dto.newsReleaseOriginId !== undefined
              ? dto.newsReleaseOriginId
              : oldActivity.newsReleaseOriginId,
          newsReleaseDistributionId:
            dto.newsReleaseDistributionId !== undefined
              ? dto.newsReleaseDistributionId
              : oldActivity.newsReleaseDistributionId,
          translationsRequiredStatusId:
            dto.translationsRequiredStatusId !== undefined
              ? dto.translationsRequiredStatusId
              : oldActivity.translationsRequiredStatusId,
          translationLanguageIds:
            translationLanguageIds !== undefined
              ? translationLanguageIds
              : existingLangRows.map((r) => r.languageId),
          releaseSchedulingMode:
            dto.releaseSchedulingMode !== undefined
              ? dto.releaseSchedulingMode
              : parseReleaseSchedulingMode(oldActivity.releaseSchedulingMode),
          releaseTimeOffsetMinutes:
            dto.releaseTimeOffsetMinutes !== undefined
              ? dto.releaseTimeOffsetMinutes
              : oldActivity.releaseTimeOffsetMinutes,
        }
      );
      const translatedFields = await this.applyTranslationFieldCanonicalization(
        commsMaterialIds,
        {
          translationsRequiredStatusId:
            commsCleaned.translationsRequiredStatusId ?? null,
          translationLanguageIds: commsCleaned.translationLanguageIds ?? [],
        }
      );
      Object.assign(activityUpdateData, {
        newsReleaseOriginId: commsCleaned.newsReleaseOriginId,
        newsReleaseDistributionId: commsCleaned.newsReleaseDistributionId,
        translationsRequiredStatusId:
          translatedFields.translationsRequiredStatusId,
        releaseSchedulingMode: commsCleaned.releaseSchedulingMode,
        releaseTimeOffsetMinutes: commsCleaned.releaseTimeOffsetMinutes,
      });
      effectiveTranslationLanguageIds = translatedFields.translationLanguageIds;
    } else if (
      translationLanguageIds !== undefined ||
      dto.translationsRequiredStatusId !== undefined
    ) {
      const existingCommsRows = await this.databaseService.db
        .select({ commsMaterialId: activityCommsMaterials.commsMaterialId })
        .from(activityCommsMaterials)
        .where(eq(activityCommsMaterials.activityId, id));
      const existingCommsMaterialIds = existingCommsRows.map(
        (r) => r.commsMaterialId
      );
      const existingLangRows = await this.databaseService.db
        .select({ languageId: activityTranslationsRequired.languageId })
        .from(activityTranslationsRequired)
        .where(
          and(
            eq(activityTranslationsRequired.activityId, id),
            eq(activityTranslationsRequired.isActive, true)
          )
        );
      const translatedFields = await this.applyTranslationFieldCanonicalization(
        existingCommsMaterialIds,
        {
          translationsRequiredStatusId:
            dto.translationsRequiredStatusId !== undefined
              ? dto.translationsRequiredStatusId
              : oldActivity.translationsRequiredStatusId,
          translationLanguageIds:
            translationLanguageIds !== undefined
              ? translationLanguageIds
              : existingLangRows.map((r) => r.languageId),
        }
      );
      (activityUpdateData as Partial<Activity>).translationsRequiredStatusId =
        translatedFields.translationsRequiredStatusId ?? null;
      effectiveTranslationLanguageIds = translatedFields.translationLanguageIds;
    }

    // Build update payload after comms cleanup so dependent fields persist correctly.
    const now = new Date();

    const updateData: Partial<Activity> = {
      ...(activityUpdateData as Partial<Activity>),
      activityStatusId: computedStatusId,
      ...this.getActivityTimestampUpdateForWriteOrThrow({
        context: timestampWriteContext,
        permissions: context?.permissions,
        renewPublicLastUpdated,
        userId,
        now,
      }),
    };

    if (
      updateData.summary !== undefined ||
      updateData.executiveSummary !== undefined
    ) {
      const plain = deriveActivityPlainTextFields({
        summary:
          updateData.summary !== undefined
            ? updateData.summary
            : oldActivity.summary,
        executiveSummary:
          updateData.executiveSummary !== undefined
            ? updateData.executiveSummary
            : oldActivity.executiveSummary,
      });
      if (updateData.summary !== undefined) {
        updateData.summaryPlainText = plain.summaryPlainText;
      }
      if (updateData.executiveSummary !== undefined) {
        updateData.executiveSummaryPlainText = plain.executiveSummaryPlainText;
      }
    }

    const effectiveReleaseRow = {
      releaseSchedulingMode:
        updateData.releaseSchedulingMode !== undefined
          ? parseReleaseSchedulingMode(updateData.releaseSchedulingMode)
          : parseReleaseSchedulingMode(oldActivity.releaseSchedulingMode),
      releaseTimeOffsetMinutes:
        updateData.releaseTimeOffsetMinutes !== undefined
          ? updateData.releaseTimeOffsetMinutes
          : oldActivity.releaseTimeOffsetMinutes,
      startDate:
        updateData.startDate !== undefined
          ? updateData.startDate
          : oldActivity.startDate,
      startTime:
        updateData.startTime !== undefined
          ? updateData.startTime
          : oldActivity.startTime,
      isAllDay:
        updateData.isAllDay !== undefined
          ? updateData.isAllDay
          : oldActivity.isAllDay,
      dateStatusId:
        updateData.dateStatusId !== undefined
          ? updateData.dateStatusId
          : oldActivity.dateStatusId,
      timeStatusId:
        updateData.timeStatusId !== undefined
          ? updateData.timeStatusId
          : oldActivity.timeStatusId,
    };
    const releaseTimePersistence =
      await this.resolveReleaseTimePersistence(effectiveReleaseRow);
    updateData.releaseSchedulingMode =
      releaseTimePersistence.releaseSchedulingMode;
    updateData.releaseTimeOffsetMinutes =
      releaseTimePersistence.releaseTimeOffsetMinutes;
    updateData.releaseTime = releaseTimePersistence.releaseTime;

    await this.assertActivitySchedulingRules(
      {
        startDate:
          updateData.startDate !== undefined
            ? updateData.startDate
            : oldActivity.startDate,
        endDate:
          updateData.endDate !== undefined
            ? updateData.endDate
            : oldActivity.endDate,
        startTime:
          updateData.startTime !== undefined
            ? updateData.startTime
            : oldActivity.startTime,
        endTime:
          updateData.endTime !== undefined
            ? updateData.endTime
            : oldActivity.endTime,
        isAllDay:
          updateData.isAllDay !== undefined
            ? updateData.isAllDay
            : oldActivity.isAllDay,
        dateStatusId:
          updateData.dateStatusId !== undefined
            ? updateData.dateStatusId
            : oldActivity.dateStatusId,
        timeStatusId:
          updateData.timeStatusId !== undefined
            ? updateData.timeStatusId
            : oldActivity.timeStatusId,
      },
      'update'
    );

    const effectiveCategoryId =
      categoryIds !== undefined
        ? categoryIds[0]
        : (
            await this.databaseService.db
              .select({ categoryId: activityCategories.categoryId })
              .from(activityCategories)
              .where(eq(activityCategories.activityId, id))
              .limit(1)
          )[0]?.categoryId;

    const automatedLookAheadOnUpdate = await applyLookAheadSectionAutomation({
      db: this.databaseService.db,
      isConfidential:
        activityUpdateData.isConfidential ?? oldActivity.isConfidential,
      isIssue: activityUpdateData.isIssue ?? oldActivity.isIssue,
      dateStatusId: activityUpdateData.dateStatusId ?? oldActivity.dateStatusId,
      categoryId: effectiveCategoryId,
      existingSection: oldActivity.lookAheadSection,
      existingIsManual: oldActivity.lookAheadSectionIsManual,
      dtoSection: dto.lookAheadSection,
      dtoIsManual: dto.lookAheadSectionIsManual,
      hasDtoSection: Object.prototype.hasOwnProperty.call(
        dto,
        'lookAheadSection'
      ),
      hasDtoIsManual: Object.prototype.hasOwnProperty.call(
        dto,
        'lookAheadSectionIsManual'
      ),
    });
    updateData.lookAheadSection = automatedLookAheadOnUpdate.lookAheadSection;
    updateData.lookAheadSectionIsManual =
      automatedLookAheadOnUpdate.lookAheadSectionIsManual;
    if (Object.prototype.hasOwnProperty.call(dto, 'isLongTermOutlook')) {
      updateData.isLongTermOutlook = dto.isLongTermOutlook;
    }

    if (Object.prototype.hasOwnProperty.call(dto, 'lookAheadSection')) {
      await this.lookAheadPolicy.assertAllowedLookAheadSection(
        updateData.lookAheadSection ?? null
      );
    }

    // Use transaction to ensure atomicity of activity and junction table updates
    const concurrencyToken =
      ifUnmodifiedSince &&
      oldActivity.lastUpdatedDateTime &&
      !Number.isNaN(new Date(ifUnmodifiedSince).getTime())
        ? new Date(ifUnmodifiedSince)
        : null;

    const updated = await this.databaseService.db.transaction(async (tx) => {
      const effectiveLeadTeamId =
        dto.leadTeamId !== undefined ? dto.leadTeamId : oldActivity.leadTeamId;
      const leadContextChanged =
        dto.leadTeamId !== undefined || organizationsArray !== undefined;
      if (leadContextChanged) {
        const effectiveTeamId =
          dto.leadTeamId !== undefined ? dto.leadTeamId : effectiveLeadTeamId;
        let teamAbbreviation: string | null = null;
        if (effectiveTeamId != null) {
          const [teamRow] = await tx
            .select({ abbreviation: teams.abbreviation })
            .from(teams)
            .where(eq(teams.id, effectiveTeamId))
            .limit(1);
          if (!teamRow && dto.leadTeamId !== undefined) {
            throw new BadRequestException(
              `Team with ID ${dto.leadTeamId} not found`
            );
          }
          teamAbbreviation = teamRow?.abbreviation ?? null;
        }

        updateData.displayId =
          this.utilsService.computeDisplayIdFromLeadContext({
            activityId: id,
            teamAbbreviation,
          });
      }

      const updateConditions = [eq(activities.id, id)];
      if (concurrencyToken) {
        // JSON round-trips lastUpdatedDateTime at millisecond precision; DB may store sub-ms (e.g. seed now()).
        updateConditions.push(
          sql`date_trunc('milliseconds', ${activities.lastUpdatedDateTime}) = date_trunc('milliseconds', ${ifUnmodifiedSince}::timestamptz)`
        );
      }

      const [updatedActivity] = await tx
        .update(activities)
        .set(updateData)
        .where(and(...updateConditions))
        .returning();

      if (!updatedActivity) {
        if (concurrencyToken) {
          throw new ConflictException(
            'This activity was updated by someone else. Refresh to see the latest changes before saving.'
          );
        }
        throw new NotFoundException(`Activity with ID ${id} not found`);
      }

      // Debug: log the DB row returned from update
      try {
        this.logger.debug(
          `update() id=${id} updatedActivity=${JSON.stringify(updatedActivity)}`
        );
      } catch {
        // ignore debug log failure
      }

      // Handle venue address update
      if (normalizedVenueAddress !== undefined) {
        await this.junctionService.upsertVenueAddress(
          tx,
          id,
          normalizedVenueAddress
        );
      }

      // Handle junction table updates if provided
      // Update categories
      if (categoryIds !== undefined) {
        await this.junctionService.updateJunctionRecords(
          tx,
          activityCategories,
          id,
          categoryIds,
          (id: number) => ({ categoryId: id }),
          'categoryId',
          userId,
          now
        );
      }

      // Update tags
      if (tagIds !== undefined) {
        await this.junctionService.updateJunctionRecords(
          tx,
          activityTags,
          id,
          tagIds,
          (id: number) => ({ tagId: id }),
          'tagId',
          userId,
          now
        );
      }

      // Update comms materials
      if (commsMaterialIds !== undefined) {
        await this.junctionService.updateJunctionRecords(
          tx,
          activityCommsMaterials,
          id,
          commsMaterialIds,
          (id: number) => ({ commsMaterialId: id }),
          'commsMaterialId',
          userId,
          now
        );
      }

      // Update translation languages
      if (effectiveTranslationLanguageIds !== undefined) {
        await this.junctionService.updateJunctionRecords(
          tx,
          activityTranslationsRequired,
          id,
          effectiveTranslationLanguageIds,
          (id: number) => ({ languageId: id }),
          'languageId',
          userId,
          now
        );
      }

      // Update shared with teams
      if (sharedWithTeamIds !== undefined) {
        await this.junctionService.updateJunctionRecords(
          tx,
          activitySharedWithTeams,
          id,
          sharedWithTeamIds,
          (id: number) => ({ teamId: id }),
          'teamId',
          userId,
          now
        );
      }

      // Update comms contacts
      if (commsContactsArray !== undefined) {
        await this.junctionService.updateCommsContacts(
          tx,
          id,
          commsContactsArray,
          now
        );
      }

      // Update representatives
      if (representatives !== undefined) {
        await this.junctionService.updateRepresentatives(
          tx,
          id,
          representatives,
          now
        );
      }

      // Update event planners
      if (eventPlannersArray !== undefined) {
        await this.junctionService.updateEventPlanners(
          tx,
          id,
          eventPlannersArray,
          now
        );
      }

      if (organizationsArray !== undefined) {
        await this.junctionService.updateOrganizations(
          tx,
          id,
          organizationsArray,
          now
        );
      }

      return updatedActivity;
    });

    if (existingLock && existingLock.userId === userId) {
      const releaseResult =
        await this.locksService.releaseLockOrFinalizePendingHandoff(
          existingLock.id,
          userId
        );
      // Broadcast explicit lock release so other viewers clear lock UI without reload.
      if (
        releaseResult?.kind === 'released' &&
        releaseResult.lock.entityType === 'activity'
      ) {
        this.activitiesGateway.notifyLockReleased(releaseResult.lock.entityId);
      }
    }

    const related = await this.fetchRelatedForActivityIds([id], [updated]);
    const result = this.mapFetchedActivityToResponseDto(updated, related, {
      includeMutationAudit: true,
    });

    // Generate change list for history tracking (main activity fields)
    // Convert Activity objects to generic records for comparison
    // Activity is a plain object that can be treated as Record<string, unknown>
    const entityResolutions =
      await this.activityHistoryService.buildEntityResolutionMaps(
        this.databaseService.db,
        oldActivity,
        updated
      );
    const mainChanges = this.activityHistoryService.generateChangeList(
      oldActivity,
      updated,
      entityResolutions
    );

    // Collect all changes from this update into a single array
    const allChanges: Array<{
      field: string;
      oldValue: unknown;
      newValue: unknown;
    }> = [...mainChanges];

    // Add junction table changes to the same history entry
    // Only add if the values have actually changed (using deep equality)
    // Normalize existing venue address for comparison
    const normalizedExistingVenue = this.normalizeVenueAddress(existingVenue);
    if (
      normalizedVenueAddress !== undefined &&
      !isDeepEqual(normalizedExistingVenue, normalizedVenueAddress)
    ) {
      allChanges.push({
        field: 'venueAddress',
        oldValue: normalizedExistingVenue ?? null,
        newValue: normalizedVenueAddress ?? null,
      });
    }

    if (
      commsContactsArray !== undefined &&
      !isDeepEqual(existingComms, commsContactsArray)
    ) {
      const [resolvedOld, resolvedNew] = await Promise.all([
        this.activityHistoryService.resolveCommsContacts(
          this.databaseService.db,
          existingComms
        ),
        this.activityHistoryService.resolveCommsContacts(
          this.databaseService.db,
          commsContactsArray
        ),
      ]);
      allChanges.push({
        field: 'commsContacts',
        oldValue: resolvedOld,
        newValue: resolvedNew,
      });
    }

    if (
      representatives !== undefined &&
      !isDeepEqual(
        this.normalizeRepresentatives(existingRepresentatives),
        this.normalizeRepresentatives(representatives)
      )
    ) {
      allChanges.push({
        field: 'representatives',
        oldValue: this.normalizeRepresentatives(existingRepresentatives),
        newValue: this.normalizeRepresentatives(representatives),
      });
    }

    const reviewExemptFieldKeys =
      await this.getEffectiveReviewExemptFieldKeys();
    const notificationChangedFields = this.resolveNotificationChangedFields(
      allChanges,
      reviewExemptFieldKeys
    );

    // Debug: log detected changes
    try {
      this.logger.debug(
        `update() id=${id} changes=${JSON.stringify(allChanges)}`
      );
    } catch {
      // ignore debug log failure
    }

    const completedByUser = dto.markAsCompleted === true && canComplete;
    const reviewedByUser = canReview && dto.markAsReviewed === true;
    const historyActionType = completedByUser
      ? 'completed'
      : reviewedByUser
        ? 'reviewed'
        : 'updated';

    // Record all activity changes in a single history entry
    await this.activityHistoryService.recordChange(
      id,
      userId,
      historyActionType,
      allChanges.length > 0 ? allChanges : undefined,
      activityHistoryNotes?.trim() || undefined
    );

    // When status becomes Reviewed, capture the current state as the review snapshot.
    if (newStatusName === 'reviewed') {
      const lookups = await this.getReviewDiffLookups();
      await this.persistReviewSnapshot(
        this.databaseService.db,
        id,
        result,
        lookups
      );
    }

    // Push Socket.IO work off the HTTP critical path so PATCH can respond even if
    // broadcast/serialization is slow (and to avoid stacking work behind prior requests).
    const gateway = this.activitiesGateway;
    const notifyActivityId = id;
    setImmediate(() => {
      try {
        gateway.notifyActivityUpdate(notifyActivityId);
      } catch (err: unknown) {
        this.logger.error(
          'notifyActivityUpdate failed (deferred)',
          err instanceof Error ? err.stack : String(err)
        );
      }
    });

    if (currentStatusName !== newStatusName) {
      if (newStatusName === 'changed') {
        await this.notificationsService.notifyActivityStatusChangedToChanged({
          activityId: id,
          actorUserId: userId,
        });
      } else if (newStatusName === 'reviewed') {
        await this.notificationsService.notifyActivityStatusChangedToAudience({
          activityId: id,
          actorUserId: userId,
          status: 'reviewed',
          includeWatchlisters: false,
        });
      }
    }

    const sharedWithChanged =
      sharedWithTeamIds !== undefined &&
      !isDeepEqual(existingSharedTeamIds ?? [], sharedWithTeamIds);

    if (sharedWithChanged) {
      await this.notificationsService.notifyActivitySharedWithTeamsChanged({
        activityId: id,
        actorUserId: userId,
        teamIds: sharedWithTeamIds,
      });
    }

    const isAdminIncognitoActor =
      context?.roleName === SYSTEM_ROLES.ADMIN ||
      context?.roleName === SYSTEM_ROLES.SYSTEM_ADMIN;

    if (!isAdminIncognitoActor && notificationChangedFields.length > 0) {
      await this.notificationsService.notifyActivityUpdated({
        activityId: id,
        actorUserId: userId,
        changedFields: notificationChangedFields,
      });
    }

    return result;
  }

  /**
   * Clone an existing activity into a new draft.
   *
   * The source activity's field values are mapped into a `CreateActivityRequest`
   * payload, then transformed per the clone rules:
   * - Schedule fields and title come from the request body (user re-enters them).
   * - Never-copied fields (translations) are reset to create-time defaults.
   *   Look Ahead fields copy when included in
   *   `includeFieldPaths` and the user has lookAhead.edit.
   * - Optional `includeFieldPaths` acts as an allow-list across the advanced
   *   field inventory; fields not in the list are dropped so `create` applies
   *   its default values.
   * - Field-level write scopes the user cannot edit are stripped.
   * - Initial activity status matches **create** rules: `new` or `reviewed` from
   *   `markAsReviewed` when the user has `activities.review` (see `create`).
   * A single history entry is recorded on the new activity (`created`) with
   * source provenance (`clonedFromActivityId` / `clonedFromDisplayId`) in
   * `changes`. No history record is written to the source activity.
   */
  async clone(
    sourceId: number,
    body: CloneActivityRequest,
    userId: number,
    context: {
      roleName?: string;
      permissions?: string[];
      teamIds?: number[];
    }
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId, context.permissions);

    const source = await this.findOne(sourceId);

    const lookups = await this.getReviewDiffLookups();
    const sourceFormData = mapResponseToFormData(source, lookups);

    const dto: ActivityFormData = { ...sourceFormData };

    for (const key of CLONE_NEVER_COPIED_FIELD_KEYS) {
      delete (dto as Record<string, unknown>)[key];
    }
    for (const key of CLONE_MODAL_SCHEDULE_FIELD_KEYS) {
      delete (dto as Record<string, unknown>)[key];
    }
    for (const key of CLONE_SYSTEM_FIELD_KEYS) {
      delete (dto as Record<string, unknown>)[key];
    }

    if (body.includeFieldPaths !== undefined) {
      const includedSet = new Set(
        body.includeFieldPaths.filter((path) =>
          CLONE_ALLOWED_INCLUDE_PATHS.has(path)
        )
      );
      for (const path of CLONE_ADVANCED_FIELD_PATHS) {
        if (!includedSet.has(path)) {
          delete (dto as Record<string, unknown>)[path];
        }
      }

      const includeLeadOrg = includedSet.has(CLONE_ORGANIZATION_FIELD_PATHS[0]);
      const includeJointOrgs = includedSet.has(
        CLONE_ORGANIZATION_FIELD_PATHS[1]
      );
      const dtoRecord = dto as Record<string, unknown>;
      if (!includeLeadOrg && !includeJointOrgs) {
        delete dtoRecord.organizations;
      } else if (Array.isArray(dto.organizations)) {
        const filtered = dto.organizations.filter((o) => {
          if (o.isLead === true) return includeLeadOrg;
          return includeJointOrgs;
        });
        if (filtered.length === 0) {
          delete dtoRecord.organizations;
        } else {
          dto.organizations = filtered;
        }
      }
    }

    applyFieldLevelWritePolicy(dto as Record<string, unknown>, {
      permissions: context.permissions ?? [],
      roleName: context.roleName ?? '',
    });

    dto.title = body.title;
    dto.startDate = body.startDate;
    dto.endDate = body.endDate;
    dto.startTime = body.startTime ?? null;
    dto.endTime = body.endTime ?? null;
    if (body.isAllDay !== undefined) {
      dto.isAllDay = body.isAllDay;
    }
    if (body.dateStatusId !== undefined) {
      dto.dateStatusId = body.dateStatusId;
    }
    if (body.timeStatusId !== undefined) {
      dto.timeStatusId = body.timeStatusId;
    }

    dto.markAsReviewed = body.markAsReviewed === true;
    dto.activityHistoryNotes = body.activityHistoryNotes;

    await this.assertActivitySchedulingRules(
      {
        startDate: dto.startDate,
        endDate: dto.endDate,
        startTime: dto.startTime,
        endTime: dto.endTime,
        isAllDay: dto.isAllDay,
        dateStatusId: dto.dateStatusId,
        timeStatusId: dto.timeStatusId,
      },
      'clone'
    );

    const sourceProvenance: HistoryChange[] = [
      {
        field: 'clonedFromActivityId',
        oldValue: null,
        newValue: source.id,
      },
      {
        field: 'clonedFromDisplayId',
        oldValue: null,
        newValue: source.displayId ?? null,
      },
    ];

    const created = await this.create(dto, userId, context, {
      extraCreateChanges: sourceProvenance,
    });

    return created;
  }

  /**
   * Remove an activity (hard delete).
   * When context.permissions does not include activities.delete.any, user must be comms contact or lead-team member for the activity.
   * Writes to deletion_audit, deletes child rows and polymorphic edit locks,
   * then deletes the activity in a single transaction (see activity-hard-delete.coverage).
   */
  async remove(
    id: number,
    userId: number,
    context?: { permissions?: string[]; teamIds?: number[] },
    options?: { reason?: string }
  ): Promise<{ message: string }> {
    const canDeleteAny =
      context?.permissions?.includes(PERMISSIONS.ACTIVITIES.DELETE_ANY) ??
      false;
    if (!canDeleteAny) {
      const [isCommsContact, leadTeamId] = await Promise.all([
        this.policyService.isCommsContactForActivity(id, userId),
        this.policyService.getLeadTeamIdForActivity(id),
      ]);
      const isLeadTeamMember =
        leadTeamId != null &&
        Array.isArray(context?.teamIds) &&
        context.teamIds.includes(leadTeamId);
      if (!isCommsContact && !isLeadTeamMember) {
        throw new ForbiddenException(
          'You may only delete activities where you are a comms contact or lead-team member, or have activities.delete.any.'
        );
      }
    }

    // Verify activity exists so we return 404 for non-existent IDs (auth already enforced above)
    const existingActivity = await this.findOne(id, {
      dataScope: { bypass: true, teamIds: [] },
    });

    const hardDeleteRecipientUserIds =
      await this.notificationsService.getActivityAudienceForHardDelete(id);

    await this.assertCanEditDuringLockout(userId, context?.permissions);

    const reason = options?.reason ?? undefined;

    await this.databaseService.db.transaction(async (tx) => {
      // Audit trail for permanent deletion (no FK to activities so record survives)
      await tx.insert(deletionAudit).values({
        activityId: id,
        userId,
        reason: reason ?? null,
      });

      // Delete child rows that reference this activity (order does not matter for these tables).
      await tx
        .delete(activityHistory)
        .where(eq(activityHistory.activityId, id));
      await tx
        .delete(activityCategories)
        .where(eq(activityCategories.activityId, id));
      await tx
        .delete(activityCommsContacts)
        .where(eq(activityCommsContacts.activityId, id));
      await tx
        .delete(activityCommsMaterials)
        .where(eq(activityCommsMaterials.activityId, id));
      await tx
        .delete(activityEventPlanners)
        .where(eq(activityEventPlanners.activityId, id));
      await tx
        .delete(activityOrganizations)
        .where(eq(activityOrganizations.activityId, id));
      await tx
        .delete(activityRepresentatives)
        .where(eq(activityRepresentatives.activityId, id));
      await tx
        .delete(activitySharedWithTeams)
        .where(eq(activitySharedWithTeams.activityId, id));
      await tx
        .delete(activitySectors)
        .where(eq(activitySectors.activityId, id));
      await tx.delete(activityTags).where(eq(activityTags.activityId, id));
      await tx.delete(activityThemes).where(eq(activityThemes.activityId, id));
      await tx
        .delete(activityTranslationsRequired)
        .where(eq(activityTranslationsRequired.activityId, id));
      await tx
        .delete(activitySubscriptions)
        .where(eq(activitySubscriptions.activityId, id));
      await tx.delete(venueAddresses).where(eq(venueAddresses.activityId, id));

      // Polymorphic lock rows have no activities.id FK — must delete explicitly.
      await tx
        .delete(editLocks)
        .where(
          and(eq(editLocks.entityType, 'activity'), eq(editLocks.entityId, id))
        );

      await tx.delete(activities).where(eq(activities.id, id));
    });

    await this.notificationsService.notifyActivityHardDeleted({
      activityId: id,
      actorUserId: userId,
      displayId: existingActivity.displayId,
      title: existingActivity.title,
      recipientUserIds: hardDeleteRecipientUserIds,
    });

    this.activitiesGateway.broadcastActivityUpdated(id);

    return { message: `Activity #${id} deleted successfully` };
  }

  /**
   * Get activity history
   */
  private toHistoryViewer(
    ctx?: RequestContextType
  ): FieldScopeUser | undefined {
    if (!ctx?.user) return undefined;
    return {
      permissions: ctx.user.permissions,
      roleName: ctx.user.roleName,
    };
  }

  async getHistory(id: number, ctx?: RequestContextType) {
    // Verify activity exists and is visible to the caller
    await this.findOne(id, ctx);
    return this.activityHistoryService.getActivityHistory(
      id,
      this.toHistoryViewer(ctx)
    );
  }

  /**
   * Returns visible activity IDs based on the request context's data scope.
   * Returns null when all activities are visible (admin/bypass) to avoid fetching
   * all IDs and passing them as a large IN clause — the caller should omit the
   * activity-ID filter entirely in that case.
   */
  private async getVisibleActivityIds(
    ctx?: RequestContextType
  ): Promise<number[] | null> {
    const dataScope = resolveDataScope(ctx?.dataScope);
    if (!dataScope.bypass) {
      const visibleSet = await this.getVisibleActivityIdsForTeams(
        dataScope.teamIds
      );
      return Array.from(visibleSet);
    }
    // Admin / explicit bypass: all activities are visible — return null to skip IN filter
    return null;
  }

  /**
   * Enriches a page of history entries with activity metadata (title, displayId,
   * leadTeamId, categories). Only fetches data for activity IDs present on the
   * current page, keeping each paginated request lightweight.
   */
  private async enrichHistoryPage(
    historyItems: ActivityHistoryEntry[]
  ): Promise<GlobalActivityHistoryEntry[]> {
    const pageActivityIds = [...new Set(historyItems.map((e) => e.activityId))];
    if (pageActivityIds.length === 0) return [];

    const [pageActivityRows, { namesMap: categoriesMap }] = await Promise.all([
      this.databaseService.db
        .select({
          id: activities.id,
          displayId: activities.displayId,
          title: activities.title,
          leadTeamId: activities.leadTeamId,
        })
        .from(activities)
        .where(inArray(activities.id, pageActivityIds)),
      this.dataFetcherService.fetchCategoriesForActivities(pageActivityIds),
    ]);

    const activityMap = new Map(
      pageActivityRows.map((a) => [
        a.id,
        {
          id: a.id,
          displayId: a.displayId,
          title: a.title,
          leadTeamId: a.leadTeamId,
          categories: categoriesMap.get(a.id) ?? [],
        },
      ])
    );

    return historyItems.flatMap((entry) => {
      const activity = activityMap.get(entry.activityId);
      return activity ? [{ ...entry, activity }] : [];
    });
  }

  async getGlobalHistoryPaged(
    opts: {
      startDate?: string;
      endDate?: string;
      page?: number;
      pageSize?: number;
      query?: string;
      order?: 'asc' | 'desc';
      userId?: number;
      userIds?: number[];
      actionTypes?: string[];
      categoryNames?: string[];
      leadTeamIds?: number[];
    },
    ctx?: RequestContextType
  ): Promise<{
    items: GlobalActivityHistoryEntry[];
    page: number;
    pageSize: number;
    hasNext: boolean;
    totalItems: number;
  }> {
    const visibleActivityIds = await this.getVisibleActivityIds(ctx);
    // null = admin/bypass (all visible); empty array = no visible activities
    if (visibleActivityIds !== null && visibleActivityIds.length === 0) {
      return {
        items: [],
        page: opts.page ?? 1,
        pageSize: opts.pageSize ?? 50,
        hasNext: false,
        totalItems: 0,
      };
    }

    const page = Math.max(1, opts.page ?? 1);
    const pageSize = Math.max(1, opts.pageSize ?? 50);

    // Default to today (Pacific) when neither bound is provided to match global history UI
    // and prevent unbounded history scans.
    const todayPacific = pacificCalendarDateFromInstant(Date.now());
    const defaultDate =
      todayPacific ??
      `${new Date().getUTCFullYear()}-${String(new Date().getUTCMonth() + 1).padStart(2, '0')}-${String(new Date().getUTCDate()).padStart(2, '0')}`;

    const startDate =
      opts.startDate ?? (opts.endDate === undefined ? defaultDate : undefined);
    const endDate =
      opts.endDate ?? (opts.startDate === undefined ? defaultDate : undefined);

    const historyPage =
      await this.activityHistoryService.getActivityHistoryForActivityIdsPaged(
        visibleActivityIds,
        {
          startDate,
          endDate,
          page,
          pageSize,
          query: opts.query,
          order: opts.order,
          userId: opts.userId,
          userIds: opts.userIds,
          actionTypes: opts.actionTypes,
          categoryNames: opts.categoryNames,
          leadTeamIds: opts.leadTeamIds,
          viewer: this.toHistoryViewer(ctx),
        }
      );

    if (historyPage.items.length === 0) {
      return {
        items: [],
        page,
        pageSize,
        hasNext: historyPage.hasNext,
        totalItems: historyPage.totalItems ?? 0,
      };
    }

    const items = await this.enrichHistoryPage(historyPage.items);

    return {
      items,
      page,
      pageSize,
      hasNext: historyPage.hasNext,
      totalItems: historyPage.totalItems,
    };
  }

  async addHistoryNote(
    id: number,
    note: string,
    userId: number,
    ctx?: RequestContextType
  ) {
    await this.assertCanEditDuringLockout(userId);

    const trimmedNote = note.trim();
    if (trimmedNote.length === 0) {
      throw new BadRequestException('Note is required');
    }

    const [existing] = await this.databaseService.db
      .select({ id: activities.id })
      .from(activities)
      .where(eq(activities.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Activity with id ${id} not found`);
    }

    const now = new Date();

    await this.databaseService.db
      .update(activities)
      .set(
        this.getActivityTimestampUpdateForWriteOrThrow({
          context: 'historyNote',
          permissions: ctx?.user?.permissions,
          userId,
          now,
        })
      )
      .where(eq(activities.id, id));

    const createdEntry = await this.activityHistoryService.recordChange(
      id,
      userId,
      'note_added',
      undefined,
      trimmedNote
    );

    const hydratedEntry = await this.activityHistoryService.getHistoryEntryById(
      createdEntry.id,
      this.toHistoryViewer(ctx)
    );

    if (!hydratedEntry) {
      throw new NotFoundException(
        `History entry ${createdEntry.id} not found after creation`
      );
    }

    await this.notificationsService.notifyActivityHistoryNoteAdded({
      activityId: id,
      actorUserId: userId,
      note: trimmedNote,
    });

    return hydratedEntry;
  }

  /**
   * Soft delete (set activityStatusId to 'deleted').
   * When context.permissions does not include activities.delete.any, user must be comms contact or lead-team member for the activity.
   */
  async softDelete(
    id: number,
    reason: string,
    userId: number,
    context?: { permissions?: string[]; teamIds?: number[] }
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId, context?.permissions);

    // Validate reason is provided and not empty
    // Required for audit and admin review purposes
    if (!reason || reason.trim().length === 0) {
      throw new BadRequestException('A reason is required for soft deletion');
    }

    // Get the current activity state before update
    const [existing] = await this.databaseService.db
      .select()
      .from(activities)
      .where(eq(activities.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Activity with id ${id} not found`);
    }

    const canDeleteAny =
      context?.permissions?.includes(PERMISSIONS.ACTIVITIES.DELETE_ANY) ??
      false;
    if (!canDeleteAny) {
      const [isCommsContact, leadTeamId] = await Promise.all([
        this.policyService.isCommsContactForActivity(id, userId),
        this.policyService.getLeadTeamIdForActivity(id),
      ]);
      const isLeadTeamMember =
        leadTeamId != null &&
        Array.isArray(context?.teamIds) &&
        context.teamIds.includes(leadTeamId);
      if (!isCommsContact && !isLeadTeamMember) {
        throw new ForbiddenException(
          'You may only delete activities where you are a comms contact or lead-team member, or have activities.delete.any.'
        );
      }
    }

    // Get deleted status ID
    const [deletedStatus] = await this.databaseService.db
      .select({ id: activityStatuses.id })
      .from(activityStatuses)
      .where(eq(activityStatuses.name, 'deleted' satisfies ActivityStatusName))
      .limit(1);

    if (!deletedStatus) {
      throw new BadRequestException(
        'Deleted activity status not found in database'
      );
    }

    const updated = await this.databaseService.db.transaction(async (tx) => {
      // Clear snapshot before the status update so `.returning()` matches DB state.
      await this.clearReviewSnapshot(tx, id);

      const now = new Date();
      const [updatedActivity] = await tx
        .update(activities)
        .set({
          activityStatusId: deletedStatus.id,
          ...getActivityTimestampUpdateForWrite({
            context: 'softDelete',
            userId,
            now,
          }),
        })
        .where(eq(activities.id, id))
        .returning();

      await this.activityHistoryService.recordChange(
        id,
        userId,
        'soft_deleted',
        [
          {
            field: 'activityStatusId',
            oldValue: existing.activityStatusId,
            newValue: deletedStatus.id,
          },
        ],
        reason.trim(),
        tx
      );

      return updatedActivity;
    });

    if (!updated) {
      throw new NotFoundException(`Activity with id ${id} not found`);
    }

    // Fetch related data for the soft-deleted activity
    const related = await this.fetchRelatedForActivityIds([id], [updated]);
    const { namesMap: categoriesList, idsMap: categoryIdsList } =
      related.categoriesResult;

    const dto = this.mapperService.mapToResponseDto(updated, {
      categories: categoriesList.get(id) ?? [],
      categoryIds: categoryIdsList.get(id) ?? [],
      tags: related.tagsMap.get(id) ?? [],
      activityStatus: related.activityStatusesMap.get(id),
      dateStatus: related.dateStatusesMap.get(id),
      timeStatus: related.timeStatusesMap.get(id),
      venueStatus: related.venueStatusesMap.get(id),
      venueAddress: related.venueAddressesMap.get(id) ?? null,
      commsMaterials: related.commsMaterialsMap.get(id) ?? [],
      commsMaterialReleases: related.commsMaterialReleasesMap.get(id) ?? [],
      translationsRequired: related.translationsRequiredMap.get(id) ?? [],
      representativesAttending:
        related.representativesAttendingMap.get(id) ?? [],
      sharedWith: related.sharedWithResult.namesMap.get(id) ?? [],
      sharedWithTeamIds: related.sharedWithResult.idsMap.get(id) ?? [],
      commsContacts: related.commsContactsMap.get(id) ?? [],
      eventPlannerDetails: related.eventPlannerDetailsMap.get(id) ?? [],
      eventPlanners: related.eventPlannersMap.get(id) ?? [],
      eventPlannerLeadIds: related.eventPlannerIdsMap.get(id) ?? [],
      organizationDetails: related.organizationDetailsMap.get(id) ?? [],
      newsReleaseOrigin: related.newsReleaseOriginsMap.get(id) ?? null,
      newsReleaseDistribution:
        related.newsReleaseDistributionsMap.get(id) ?? null,
      premierRequested: related.premierRequestedMap.get(id) ?? null,
      translationsRequiredStatus:
        related.translationsRequiredStatusMap.get(id) ?? null,
      leadMinistry: related.leadMinistryNamesMap.get(id) ?? null,
      leadMinistryAbbreviation:
        related.leadMinistryAbbreviationsMap.get(id) ?? null,
      leadTeamDisplayName: related.leadTeamDisplayMap.get(id) ?? null,
      ...this.mutationResponseAuditFields(),
    });

    this.activitiesGateway.broadcastActivityUpdated(id);

    await this.notificationsService.notifyActivityStatusChangedToAudience({
      activityId: id,
      actorUserId: userId,
      status: 'deleted',
      includeWatchlisters: true,
    });

    return dto;
  }

  /**
   * Request delete (comms contacts only). Sets activity status to delete_requested.
   * Allowed only when current status is not already delete_requested or deleted.
   * Authorization (comms contact) is enforced by guard.
   */
  async requestDelete(
    id: number,
    reason: string,
    userId: number
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId);

    if (!reason || reason.trim().length === 0) {
      throw new BadRequestException(
        'A reason is required when requesting delete'
      );
    }

    const [existing] = await this.databaseService.db
      .select()
      .from(activities)
      .where(eq(activities.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Activity with id ${id} not found`);
    }

    const currentStatusName = await this.getActivityStatusNameById(
      existing.activityStatusId
    );
    if (
      currentStatusName === 'delete_requested' ||
      currentStatusName === 'deleted'
    ) {
      throw new ConflictException(
        `Activity cannot be set to delete requested when status is already '${currentStatusName}'.`
      );
    }

    const [deleteRequestedStatus] = await this.databaseService.db
      .select({ id: activityStatuses.id })
      .from(activityStatuses)
      .where(
        eq(
          activityStatuses.name,
          'delete_requested' satisfies ActivityStatusName
        )
      )
      .limit(1);

    if (!deleteRequestedStatus) {
      throw new BadRequestException(
        'Delete requested activity status not found in database'
      );
    }

    const updated = await this.databaseService.db.transaction(async (tx) => {
      const now = new Date();
      const [updatedActivity] = await tx
        .update(activities)
        .set({
          activityStatusId: deleteRequestedStatus.id,
          ...getActivityTimestampUpdateForWrite({
            context: 'deleteRequested',
            userId,
            now,
          }),
        })
        .where(eq(activities.id, id))
        .returning();

      await this.activityHistoryService.recordChange(
        id,
        userId,
        'delete_requested',
        [
          {
            field: 'activityStatusId',
            oldValue: existing.activityStatusId,
            newValue: deleteRequestedStatus.id,
          },
        ],
        reason.trim(),
        tx
      );

      return updatedActivity;
    });

    if (!updated) {
      throw new NotFoundException(`Activity with id ${id} not found`);
    }

    const related = await this.fetchRelatedForActivityIds([id], [updated]);
    const { namesMap: categoriesList, idsMap: categoryIdsList } =
      related.categoriesResult;

    const dto = this.mapperService.mapToResponseDto(updated, {
      categories: categoriesList.get(id) ?? [],
      categoryIds: categoryIdsList.get(id) ?? [],
      tags: related.tagsMap.get(id) ?? [],
      activityStatus: related.activityStatusesMap.get(id),
      dateStatus: related.dateStatusesMap.get(id),
      timeStatus: related.timeStatusesMap.get(id),
      venueStatus: related.venueStatusesMap.get(id),
      venueAddress: related.venueAddressesMap.get(id) ?? null,
      commsMaterials: related.commsMaterialsMap.get(id) ?? [],
      commsMaterialReleases: related.commsMaterialReleasesMap.get(id) ?? [],
      translationsRequired: related.translationsRequiredMap.get(id) ?? [],
      representativesAttending:
        related.representativesAttendingMap.get(id) ?? [],
      sharedWith: related.sharedWithResult.namesMap.get(id) ?? [],
      sharedWithTeamIds: related.sharedWithResult.idsMap.get(id) ?? [],
      commsContacts: related.commsContactsMap.get(id) ?? [],
      eventPlannerDetails: related.eventPlannerDetailsMap.get(id) ?? [],
      eventPlanners: related.eventPlannersMap.get(id) ?? [],
      eventPlannerLeadIds: related.eventPlannerIdsMap.get(id) ?? [],
      organizationDetails: related.organizationDetailsMap.get(id) ?? [],
      newsReleaseOrigin: related.newsReleaseOriginsMap.get(id) ?? null,
      newsReleaseDistribution:
        related.newsReleaseDistributionsMap.get(id) ?? null,
      premierRequested: related.premierRequestedMap.get(id) ?? null,
      translationsRequiredStatus:
        related.translationsRequiredStatusMap.get(id) ?? null,
      leadMinistry: related.leadMinistryNamesMap.get(id) ?? null,
      leadMinistryAbbreviation:
        related.leadMinistryAbbreviationsMap.get(id) ?? null,
      leadTeamDisplayName: related.leadTeamDisplayMap.get(id) ?? null,
      ...this.mutationResponseAuditFields(),
    });

    this.activitiesGateway.broadcastActivityUpdated(id);

    await this.notificationsService.notifyActivityStatusChangedToAudience({
      activityId: id,
      actorUserId: userId,
      status: 'delete_requested',
      includeWatchlisters: false,
    });

    return dto;
  }

  /**
   * Restore activity from delete_requested or deleted to the previous status.
   * Allowed only when current status is delete_requested or deleted.
   * Authorization (comms contact or admin/sysAdmin) is enforced by guard.
   */
  async restore(
    id: number,
    userId: number,
    note: string | undefined,
    _context?: { roleName: string }
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId);

    const [existing] = await this.databaseService.db
      .select()
      .from(activities)
      .where(eq(activities.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException(`Activity with id ${id} not found`);
    }

    const currentStatusName = await this.getActivityStatusNameById(
      existing.activityStatusId
    );
    this.logger.debug(
      `Restore activity ${id}: current status="${currentStatusName ?? 'null'}"`
    );
    if (
      currentStatusName !== 'delete_requested' &&
      currentStatusName !== 'deleted'
    ) {
      throw new BadRequestException(
        `Activity can only be restored when status is delete_requested or deleted (current: ${currentStatusName}).`
      );
    }

    const previousStatusId =
      (await this.activityHistoryService.getPreviousStatusIdBeforeDelete(id)) ??
      (await this.getActivityStatusIdByName('changed'));

    const updated = await this.databaseService.db.transaction(async (tx) => {
      const now = new Date();
      const [updatedActivity] = await tx
        .update(activities)
        .set({
          activityStatusId: previousStatusId,
          ...getActivityTimestampUpdateForWrite({
            context: 'restore',
            userId,
            now,
          }),
        })
        .where(eq(activities.id, id))
        .returning();

      await this.activityHistoryService.recordChange(
        id,
        userId,
        'restored',
        [
          {
            field: 'activityStatusId',
            oldValue: existing.activityStatusId,
            newValue: previousStatusId,
          },
        ],
        note?.trim() || 'Activity restored',
        tx
      );

      return updatedActivity;
    });

    if (!updated) {
      throw new NotFoundException(`Activity with id ${id} not found`);
    }

    const newStatusName = await this.getActivityStatusNameById(
      updated.activityStatusId
    );
    this.logger.log(
      `Activity ${id} restore committed: status "${currentStatusName}" -> "${newStatusName ?? 'unknown'}"`
    );

    const related = await this.fetchRelatedForActivityIds([id], [updated]);
    const { namesMap: categoriesList, idsMap: categoryIdsList } =
      related.categoriesResult;

    const dto = this.mapperService.mapToResponseDto(updated, {
      categories: categoriesList.get(id) ?? [],
      categoryIds: categoryIdsList.get(id) ?? [],
      tags: related.tagsMap.get(id) ?? [],
      activityStatus: related.activityStatusesMap.get(id),
      dateStatus: related.dateStatusesMap.get(id),
      timeStatus: related.timeStatusesMap.get(id),
      venueStatus: related.venueStatusesMap.get(id),
      venueAddress: related.venueAddressesMap.get(id) ?? null,
      commsMaterials: related.commsMaterialsMap.get(id) ?? [],
      commsMaterialReleases: related.commsMaterialReleasesMap.get(id) ?? [],
      translationsRequired: related.translationsRequiredMap.get(id) ?? [],
      representativesAttending:
        related.representativesAttendingMap.get(id) ?? [],
      sharedWith: related.sharedWithResult.namesMap.get(id) ?? [],
      sharedWithTeamIds: related.sharedWithResult.idsMap.get(id) ?? [],
      commsContacts: related.commsContactsMap.get(id) ?? [],
      eventPlannerDetails: related.eventPlannerDetailsMap.get(id) ?? [],
      eventPlanners: related.eventPlannersMap.get(id) ?? [],
      eventPlannerLeadIds: related.eventPlannerIdsMap.get(id) ?? [],
      organizationDetails: related.organizationDetailsMap.get(id) ?? [],
      newsReleaseOrigin: related.newsReleaseOriginsMap.get(id) ?? null,
      newsReleaseDistribution:
        related.newsReleaseDistributionsMap.get(id) ?? null,
      premierRequested: related.premierRequestedMap.get(id) ?? null,
      translationsRequiredStatus:
        related.translationsRequiredStatusMap.get(id) ?? null,
      leadMinistry: related.leadMinistryNamesMap.get(id) ?? null,
      leadMinistryAbbreviation:
        related.leadMinistryAbbreviationsMap.get(id) ?? null,
      leadTeamDisplayName: related.leadTeamDisplayMap.get(id) ?? null,
      ...this.mutationResponseAuditFields(),
    });

    this.activitiesGateway.broadcastActivityUpdated(id);

    return dto;
  }

  /**
   * Update activity categories
   */
  async updateCategories(
    id: number,
    categoryIds: number[],
    userId: number,
    options?: {
      permissions?: string[];
      timestampWriteContext?: TimestampWriteContext;
    }
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId);

    // Verify activity exists
    await this.findOne(id);

    if (categoryIds.length === 0) {
      throw new BadRequestException(ACTIVITY_CATEGORY_IDS_MESSAGE);
    }
    await this.utilsService.validateCategoryIds(categoryIds);

    const now = new Date();

    // Get existing category IDs for history
    const existingCategories = await this.databaseService.db
      .select({ categoryId: activityCategories.categoryId })
      .from(activityCategories)
      .where(eq(activityCategories.activityId, id));
    const existingCategoryIds = existingCategories.map((c) => c.categoryId);

    const timestampContext = options?.timestampWriteContext ?? 'junction';

    await this.databaseService.db.transaction(async (tx) => {
      await this.junctionService.updateJunctionRecords(
        tx,
        activityCategories,
        id,
        categoryIds,
        (id: number) => ({ categoryId: id }),
        'categoryId',
        userId,
        now
      );
      await this.applyActivityTimestampInTransaction(
        tx,
        id,
        userId,
        timestampContext,
        options?.permissions,
        now
      );
    });

    // Record change in history only if categories actually changed
    if (!isDeepEqual(existingCategoryIds, categoryIds)) {
      await this.activityHistoryService.recordChange(
        id,
        userId,
        'updated',
        [
          {
            field: 'categories',
            oldValue: existingCategoryIds,
            newValue: categoryIds,
          },
        ],
        'Activity categories updated'
      );
    }

    // Return updated activity
    return this.findOne(id);
  }

  /**
   * Update activity themes
   */
  async updateThemes(
    id: number,
    themeIds: number[],
    userId: number,
    options?: {
      permissions?: string[];
      timestampWriteContext?: TimestampWriteContext;
    }
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId);

    // Verify activity exists
    await this.findOne(id);

    const now = new Date();

    // Capture existing themes for history
    const existingThemes = await this.databaseService.db
      .select({ themeId: activityThemes.themeId })
      .from(activityThemes)
      .where(eq(activityThemes.activityId, id));
    const existingThemeIds = existingThemes.map((t) => t.themeId);

    const timestampContext = options?.timestampWriteContext ?? 'junction';

    await this.databaseService.db.transaction(async (tx) => {
      await this.junctionService.updateJunctionRecords(
        tx,
        activityThemes,
        id,
        themeIds,
        (id: number) => ({ themeId: id }),
        'themeId',
        userId,
        now
      );
      await this.applyActivityTimestampInTransaction(
        tx,
        id,
        userId,
        timestampContext,
        options?.permissions,
        now
      );
    });

    // Record change in history only if themes actually changed
    if (!isDeepEqual(existingThemeIds, themeIds)) {
      await this.activityHistoryService.recordChange(
        id,
        userId,
        'updated',
        [{ field: 'themes', oldValue: existingThemeIds, newValue: themeIds }],
        'Activity themes updated'
      );
    }

    // Return updated activity
    return this.findOne(id);
  }

  /**
   * Update activity tags
   * Tags now use string IDs (converted from integer IDs)
   */
  async updateTags(
    id: number,
    tagIds: number[],
    userId: number,
    options?: {
      permissions?: string[];
      timestampWriteContext?: TimestampWriteContext;
    }
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId);

    // Verify activity exists
    await this.findOne(id);

    const now = new Date();

    // Capture existing tags for history
    const existingTags = await this.databaseService.db
      .select({ tagId: activityTags.tagId })
      .from(activityTags)
      .where(eq(activityTags.activityId, id));
    const existingTagIds = existingTags.map((t) => t.tagId);

    const timestampContext = options?.timestampWriteContext ?? 'junction';

    await this.databaseService.db.transaction(async (tx) => {
      await this.junctionService.updateJunctionRecords(
        tx,
        activityTags,
        id,
        tagIds,
        (id: number) => ({ tagId: id }),
        'tagId',
        userId,
        now
      );
      await this.applyActivityTimestampInTransaction(
        tx,
        id,
        userId,
        timestampContext,
        options?.permissions,
        now
      );
    });

    // Record change in history only if tags actually changed
    if (!isDeepEqual(existingTagIds, tagIds)) {
      await this.activityHistoryService.recordChange(
        id,
        userId,
        'updated',
        [{ field: 'tags', oldValue: existingTagIds, newValue: tagIds }],
        'Activity tags updated'
      );
    }

    // Return updated activity
    return this.findOne(id);
  }

  /**
   * Update activity shared with teams
   */
  async updateSharedWith(
    id: number,
    teamIds: number[],
    userId: number,
    options?: {
      permissions?: string[];
      timestampWriteContext?: TimestampWriteContext;
    }
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId);

    // Verify activity exists
    await this.findOne(id);

    const now = new Date();

    // Capture existing shared-with teams for history
    const existingShared = await this.databaseService.db
      .select({ teamId: activitySharedWithTeams.teamId })
      .from(activitySharedWithTeams)
      .where(eq(activitySharedWithTeams.activityId, id));
    const existingTeamIds = existingShared.map((s) => s.teamId);
    const timestampContext = options?.timestampWriteContext ?? 'junction';

    await this.databaseService.db.transaction(async (tx) => {
      await this.junctionService.updateJunctionRecords(
        tx,
        activitySharedWithTeams,
        id,
        teamIds,
        (id: number) => ({ teamId: id }),
        'teamId',
        userId,
        now
      );
      await this.applyActivityTimestampInTransaction(
        tx,
        id,
        userId,
        timestampContext,
        options?.permissions,
        now
      );
    });

    // Record change in history only if shared-with teams actually changed
    if (!isDeepEqual(existingTeamIds, teamIds)) {
      await this.activityHistoryService.recordChange(
        id,
        userId,
        'updated',
        [{ field: 'sharedWith', oldValue: existingTeamIds, newValue: teamIds }],
        'Activity shared with teams updated'
      );

      await this.notificationsService.notifyActivitySharedWithTeamsChanged({
        activityId: id,
        actorUserId: userId,
        teamIds,
      });
    }

    // Return updated activity
    return this.findOne(id);
  }

  /**
   * Add teams to an activity's Shared With list, keeping the teams already there.
   * Used by the bulk share action, where replacing the list would drop shares the
   * selected activities each had for other teams.
   */
  async addSharedWithTeams(
    id: number,
    teamIds: number[],
    userId: number,
    options?: {
      permissions?: string[];
      timestampWriteContext?: TimestampWriteContext;
    }
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId);

    // Verify activity exists
    await this.findOne(id);

    const existingShared = await this.databaseService.db
      .select({ teamId: activitySharedWithTeams.teamId })
      .from(activitySharedWithTeams)
      .where(
        and(
          eq(activitySharedWithTeams.activityId, id),
          eq(activitySharedWithTeams.isActive, true)
        )
      );
    const existingTeamIds = existingShared.map((s) => s.teamId);
    const mergedTeamIds = [...new Set([...existingTeamIds, ...teamIds])];

    if (mergedTeamIds.length === existingTeamIds.length) {
      return this.findOne(id);
    }

    const now = new Date();
    const timestampContext = options?.timestampWriteContext ?? 'junction';
    await this.databaseService.db.transaction(async (tx) => {
      await this.junctionService.updateJunctionRecords(
        tx,
        activitySharedWithTeams,
        id,
        mergedTeamIds,
        (teamId: number) => ({ teamId }),
        'teamId',
        userId,
        now
      );
      await this.applyActivityTimestampInTransaction(
        tx,
        id,
        userId,
        timestampContext,
        options?.permissions,
        now
      );
    });

    await this.activityHistoryService.recordChange(
      id,
      userId,
      'updated',
      [
        {
          field: 'sharedWith',
          oldValue: existingTeamIds,
          newValue: mergedTeamIds,
        },
      ],
      'Activity shared with additional teams'
    );

    this.activitiesGateway.notifyActivityUpdate(id);

    return this.findOne(id);
  }

  /**
   * Remove a single team from an activity's Shared With list.
   * Used by the activities.unshare action, which lets a team member remove their own
   * team's share without granting broader edit access to the activity.
   */
  async unshareTeam(
    id: number,
    teamId: number,
    userId: number,
    ctx?: RequestContextType
  ): Promise<ActivityResponse> {
    await this.assertCanEditDuringLockout(userId);
    await this.removeSharedWithTeam(id, teamId, userId);

    // Keep the caller's user context (for canEdit/reviewer fields) but force
    // bypass: the caller may only be a shared-with team member, which
    // findOne's default visibility scoping would otherwise hide.
    return this.findOne(id, {
      ...ctx,
      dataScope: { bypass: true, teamIds: ctx?.dataScope?.teamIds ?? [] },
    });
  }

  /**
   * Remove one team from several activities' Shared With lists.
   * Per-activity failures are reported rather than aborting the batch, so a
   * selection containing activities that are locked or not shared with the team
   * still unshares the rest. Caller authorization for `teamId` is enforced by the
   * controller guard; the recurring lockout is checked once for the whole batch.
   */
  async bulkUnshareTeam(
    activityIds: number[],
    teamId: number,
    userId: number
  ): Promise<BulkUnshareActivitiesResult> {
    await this.assertCanEditDuringLockout(userId);

    const results: BulkUnshareActivitiesResult['results'] = [];

    for (const activityId of activityIds) {
      try {
        await this.removeSharedWithTeam(activityId, teamId, userId);
        results.push({ activityId, status: 'updated' });
      } catch (err: unknown) {
        // Expected per-activity outcomes (not shared with the team, missing,
        // locked by another user) are reported as skipped so the rest proceed.
        const isExpected =
          err instanceof BadRequestException ||
          err instanceof NotFoundException ||
          (err instanceof HttpException && err.getStatus() === 423);
        if (!isExpected) throw err;

        results.push({
          activityId,
          status: 'skipped',
          reason:
            err instanceof HttpException
              ? this.extractHttpExceptionMessage(err)
              : 'Could not be unshared.',
        });
      }
    }

    return {
      results,
      summary: {
        updated: results.filter((r) => r.status === 'updated').length,
        skipped: results.filter((r) => r.status === 'skipped').length,
      },
    };
  }

  /** Human-readable message from a Nest exception response (string or object body). */
  private extractHttpExceptionMessage(err: HttpException): string {
    const response = err.getResponse();
    if (typeof response === 'string') return response;
    const message = (response as { message?: unknown }).message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join(', ');
    return err.message;
  }

  /**
   * Shared write path for single and bulk unshare: validates the activity exists,
   * is shared with the team, and is not being edited by someone else, then removes
   * the junction row, records history, and notifies clients.
   */
  private async removeSharedWithTeam(
    id: number,
    teamId: number,
    userId: number
  ): Promise<void> {
    // Plain existence check (not scoped via findOne's data-scope visibility rules):
    // the caller may only be a shared-with team member, not visible under default scoping.
    const [existingActivity] = await this.databaseService.db
      .select({ id: activities.id })
      .from(activities)
      .where(eq(activities.id, id))
      .limit(1);
    if (!existingActivity) {
      throw new NotFoundException(`Activity #${id} not found`);
    }

    // Unshare writes the same junction table an in-progress editor saves, so a
    // lock held by another user would let their stale form re-add the team.
    const existingLock = await this.locksService.getLockForEntity(
      'activity',
      id
    );
    if (existingLock && existingLock.userId !== userId) {
      throw new HttpException(
        {
          statusCode: HttpStatus.LOCKED,
          message: 'Cannot unshare while activity is being edited.',
          locked: true,
          lockedBy: {
            userId: existingLock.userId,
            username: existingLock.username,
          },
        },
        HttpStatus.LOCKED
      );
    }

    const existingShared = await this.databaseService.db
      .select({ teamId: activitySharedWithTeams.teamId })
      .from(activitySharedWithTeams)
      .where(
        and(
          eq(activitySharedWithTeams.activityId, id),
          eq(activitySharedWithTeams.isActive, true)
        )
      );
    const existingTeamIds = existingShared.map((s) => s.teamId);

    if (!existingTeamIds.includes(teamId)) {
      throw new BadRequestException(
        'This activity is not currently shared with that team.'
      );
    }

    const newTeamIds = existingTeamIds.filter((t) => t !== teamId);
    const now = new Date();

    await this.databaseService.db.transaction(async (tx) => {
      await this.junctionService.updateJunctionRecords(
        tx,
        activitySharedWithTeams,
        id,
        newTeamIds,
        (teamId: number) => ({ teamId }),
        'teamId',
        userId,
        now
      );

      await tx
        .update(activities)
        .set(
          getActivityTimestampUpdateForWrite({
            context: 'sharedWithDelete',
            userId,
            now,
          })
        )
        .where(eq(activities.id, id));
    });

    await this.activityHistoryService.recordChange(
      id,
      userId,
      'updated',
      [
        {
          field: 'sharedWith',
          oldValue: existingTeamIds,
          newValue: newTeamIds,
        },
      ],
      'Activity unshared from team'
    );

    // Notify detail viewers as well as the activity list: an editor viewing this
    // activity must see the new shared-with set rather than saving a stale one.
    this.activitiesGateway.notifyActivityUpdate(id);
  }

  private getActivityTimestampUpdateForWriteOrThrow(
    input: Omit<
      Parameters<typeof getActivityTimestampUpdateForWrite>[0],
      'now'
    > & { now?: Date }
  ): ReturnType<typeof getActivityTimestampUpdateForWrite> {
    try {
      return getActivityTimestampUpdateForWrite({
        ...input,
        now: input.now ?? new Date(),
      });
    } catch (error) {
      if (error instanceof ActivityTimestampPolicyError) {
        if (error.code === 'bad_request') {
          throw new BadRequestException(error.message);
        }
        throw new ForbiddenException(error.message);
      }
      throw error;
    }
  }

  private async applyActivityTimestampInTransaction(
    tx: DrizzleDbExecutor,
    activityId: number,
    userId: number,
    context: TimestampWriteContext,
    permissions: string[] | undefined,
    now: Date = new Date()
  ): Promise<void> {
    await tx
      .update(activities)
      .set(
        this.getActivityTimestampUpdateForWriteOrThrow({
          context,
          permissions,
          userId,
          now,
        })
      )
      .where(eq(activities.id, activityId));
  }
}
