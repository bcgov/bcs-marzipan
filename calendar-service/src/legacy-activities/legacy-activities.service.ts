import { BadRequestException, Injectable } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from 'drizzle-orm';

import { schema } from '@corpcal/database';
import {
  CORP_PACIFIC_TIME_ZONE,
  isCalendarDateString,
  isCivilTimeString,
  pacificCalendarDateFromInstant,
} from '@corpcal/shared';
import type {
  LegacyActivity,
  LegacyActivityDetails as LegacyActivityDetailsContract,
} from '@corpcal/shared/api/types';
import { mapLegacyHqSection } from '@corpcal/shared/reports/look-ahead';

import { DatabaseService } from '../database/database.service';

const { legacyActivities, activityStatuses } = schema;

/**
 * Query params for `GET /legacy-activities`.
 * Sort order is always `id DESC`. Use `beforeId` for keyset pagination (`id < beforeId`);
 * when `beforeId` is set, `offset` is ignored.
 */
export type LegacyActivityListQuery = {
  search?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  limit?: number | string;
  offset?: number | string;
  /** Keyset cursor: return rows with primary key strictly less than this value. */
  beforeId?: number | string;
};

export type LegacyActivityListRow = LegacyActivity;
export type LegacyActivityDetails = LegacyActivityDetailsContract;

function serializeLegacyTimestamp(value: Date | string | null): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : value;
}

function readLegacyText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function readLegacyBoolean(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function readLegacySection(value: unknown): string | null {
  return mapLegacyHqSection(value).lookAheadSection;
}

function readLegacyDateTime(
  value: unknown
): { date: string; time: string } | null {
  if (typeof value !== 'string') return null;
  const match =
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::([0-5]\d)(?:\.\d{1,9})?)?(Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))?$/.exec(
      value.trim()
    );
  if (
    !match ||
    !isCalendarDateString(match[1]) ||
    !isCivilTimeString(match[2])
  ) {
    return null;
  }
  if (!match[4]) return { date: match[1], time: match[2] };
  const instant = new Date(value.trim().replace(' ', 'T'));
  const date = pacificCalendarDateFromInstant(instant);
  if (!date) return null;
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: CORP_PACIFIC_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);
  return isCivilTimeString(time) ? { date, time } : null;
}

function readLegacyTextList(value: unknown): string[] {
  if (typeof value === 'string') {
    const text = readLegacyText(value);
    return text ? [text] : [];
  }
  if (!Array.isArray(value)) return [];
  return value
    .map(readLegacyText)
    .filter((text): text is string => text !== null);
}

/** Matches `getById` overview category resolution (`category` ?? `categories`). */
function readLegacyCategoryList(
  rawCategory: unknown,
  rawCategories: unknown
): string[] {
  return readLegacyTextList(rawCategory ?? rawCategories);
}

@Injectable()
export class LegacyActivitiesService {
  constructor(private readonly db: DatabaseService) {}

  async list(
    query: LegacyActivityListQuery = {}
  ): Promise<LegacyActivityListRow[]> {
    const normalizedLimit = this.normalizeNumber(query.limit, 25, 1, 500);
    const normalizedOffset = this.normalizeNumber(query.offset, 0, 0, 10_000);
    const beforeId = this.parseBeforeId(query.beforeId);

    const baseQuery = this.db.db
      .select({
        id: legacyActivities.id,
        displayId: legacyActivities.displayId,
        title: legacyActivities.title,
        summary: legacyActivities.summary,
        startDate: legacyActivities.startDate,
        endDate: legacyActivities.endDate,
        activityStatusId: legacyActivities.activityStatusId,
        activityStatus: activityStatuses.displayName,
        lookAheadStatus: legacyActivities.lookAheadStatus,
        leadOrgName: legacyActivities.leadOrgName,
        ministryName: legacyActivities.ministryName,
        locationName: legacyActivities.locationName,
        rawCommsMaterials: sql<unknown>`${legacyActivities.rawRecord} -> 'commsMaterials'`,
        rawTranslations: sql<unknown>`${legacyActivities.rawRecord} -> 'translations'`,
        rawCommsContactName: sql<unknown>`${legacyActivities.rawRecord} -> 'commsContactName'`,
        rawCategory: sql<unknown>`${legacyActivities.rawRecord} -> 'category'`,
        rawCategories: sql<unknown>`${legacyActivities.rawRecord} -> 'categories'`,
        rawTags: sql<unknown>`${legacyActivities.rawRecord} -> 'tags'`,
        createdDateTime: legacyActivities.createdDateTime,
        importedAt: legacyActivities.importedAt,
      })
      .from(legacyActivities)
      .innerJoin(
        activityStatuses,
        eq(legacyActivities.activityStatusId, activityStatuses.id)
      )
      .orderBy(desc(legacyActivities.id));
    const predicates = [];

    if (beforeId !== null) {
      predicates.push(lt(legacyActivities.id, beforeId));
    }

    const searchValue =
      typeof query.search === 'string' ? query.search.trim() : '';
    const hasSearch = searchValue.length > 0;

    if (hasSearch) {
      const searchTerm = `%${searchValue.toLowerCase()}%`;
      predicates.push(
        or(
          sql`lower(${legacyActivities.searchableText}) LIKE ${searchTerm}`,
          sql`lower(${legacyActivities.displayId}) LIKE ${searchTerm}`
        )
      );
    }

    if (query.status) {
      predicates.push(eq(activityStatuses.name, query.status));
    }

    if (query.startDate) {
      predicates.push(
        or(
          isNull(legacyActivities.endDate),
          gte(legacyActivities.endDate, query.startDate)
        )
      );
    }

    if (query.endDate) {
      predicates.push(lte(legacyActivities.startDate, query.endDate));
    }

    if (predicates.length > 0) {
      baseQuery.where(and(...predicates));
    }

    const limitedQuery = baseQuery.limit(normalizedLimit);
    const rows =
      beforeId !== null
        ? await limitedQuery
        : await limitedQuery.offset(normalizedOffset);

    return rows.map(
      ({
        rawCommsMaterials,
        rawTranslations,
        rawCommsContactName,
        rawCategory,
        rawCategories,
        rawTags,
        ...row
      }) => ({
        ...row,
        commsMaterials: readLegacyTextList(rawCommsMaterials),
        translations: readLegacyTextList(rawTranslations),
        commsContactName: readLegacyText(rawCommsContactName),
        categories: readLegacyCategoryList(rawCategory, rawCategories),
        tags: readLegacyTextList(rawTags),
        createdDateTime: serializeLegacyTimestamp(row.createdDateTime),
        importedAt: serializeLegacyTimestamp(row.importedAt),
      })
    );
  }

  async listByIds(ids: number[]): Promise<LegacyActivityListRow[]> {
    if (ids.length === 0) return [];
    const rows = await this.db.db
      .select({
        id: legacyActivities.id,
        displayId: legacyActivities.displayId,
        title: legacyActivities.title,
        summary: legacyActivities.summary,
        startDate: legacyActivities.startDate,
        endDate: legacyActivities.endDate,
        activityStatusId: legacyActivities.activityStatusId,
        activityStatus: activityStatuses.displayName,
        lookAheadStatus: legacyActivities.lookAheadStatus,
        leadOrgName: legacyActivities.leadOrgName,
        ministryName: legacyActivities.ministryName,
        locationName: legacyActivities.locationName,
        rawCommsMaterials: sql<unknown>`${legacyActivities.rawRecord} -> 'commsMaterials'`,
        rawTranslations: sql<unknown>`${legacyActivities.rawRecord} -> 'translations'`,
        rawCommsContactName: sql<unknown>`${legacyActivities.rawRecord} -> 'commsContactName'`,
        rawCategory: sql<unknown>`${legacyActivities.rawRecord} -> 'category'`,
        rawCategories: sql<unknown>`${legacyActivities.rawRecord} -> 'categories'`,
        rawTags: sql<unknown>`${legacyActivities.rawRecord} -> 'tags'`,
        createdDateTime: legacyActivities.createdDateTime,
        importedAt: legacyActivities.importedAt,
      })
      .from(legacyActivities)
      .innerJoin(
        activityStatuses,
        eq(legacyActivities.activityStatusId, activityStatuses.id)
      )
      .where(inArray(legacyActivities.id, ids));
    return rows.map(
      ({
        rawCommsMaterials,
        rawTranslations,
        rawCommsContactName,
        rawCategory,
        rawCategories,
        rawTags,
        ...row
      }) => ({
        ...row,
        commsMaterials: readLegacyTextList(rawCommsMaterials),
        translations: readLegacyTextList(rawTranslations),
        commsContactName: readLegacyText(rawCommsContactName),
        categories: readLegacyCategoryList(rawCategory, rawCategories),
        tags: readLegacyTextList(rawTags),
        createdDateTime: serializeLegacyTimestamp(row.createdDateTime),
        importedAt: serializeLegacyTimestamp(row.importedAt),
      })
    );
  }

  async getById(
    id: number,
    canViewNotes = false,
    canViewLookAhead = false
  ): Promise<LegacyActivityDetails | null> {
    const rows = await this.db.db
      .select({
        id: legacyActivities.id,
        displayId: legacyActivities.displayId,
        title: legacyActivities.title,
        summary: legacyActivities.summary,
        startDate: legacyActivities.startDate,
        endDate: legacyActivities.endDate,
        activityStatusId: legacyActivities.activityStatusId,
        activityStatus: activityStatuses.displayName,
        lookAheadStatus: legacyActivities.lookAheadStatus,
        leadOrgName: legacyActivities.leadOrgName,
        ministryName: legacyActivities.ministryName,
        locationName: legacyActivities.locationName,
        createdDateTime: legacyActivities.createdDateTime,
        importedAt: legacyActivities.importedAt,
        rawRecord: legacyActivities.rawRecord,
      })
      .from(legacyActivities)
      .innerJoin(
        activityStatuses,
        eq(legacyActivities.activityStatusId, activityStatuses.id)
      )
      .where(eq(legacyActivities.id, id))
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    const { rawRecord, ...activity } = row;
    const raw =
      rawRecord && typeof rawRecord === 'object' && !Array.isArray(rawRecord)
        ? (rawRecord as Record<string, unknown>)
        : {};
    const startDateTime = readLegacyDateTime(
      raw.StartDateTime ?? raw.startDateTime
    );
    const endDateTime = readLegacyDateTime(raw.EndDateTime ?? raw.endDateTime);

    const categories = readLegacyCategoryList(raw.category, raw.categories);
    const tags = readLegacyTextList(raw.tags);

    return {
      ...activity,
      createdDateTime: serializeLegacyTimestamp(activity.createdDateTime),
      importedAt: serializeLegacyTimestamp(activity.importedAt),
      lastUpdatedDateTime: readLegacyText(raw.lastUpdatedDateTime),
      startDate: startDateTime?.date ?? activity.startDate,
      endDate: endDateTime?.date ?? activity.endDate,
      commsMaterials: readLegacyTextList(raw.commsMaterials),
      translations: readLegacyTextList(raw.translations),
      commsContactName: readLegacyText(raw.commsContactName),
      categories,
      tags,
      lookAheadStatus: canViewLookAhead ? activity.lookAheadStatus : null,
      overview: {
        category: categories,
        confidential: readLegacyBoolean(
          raw.confidential ?? raw.isConfidential ?? raw.is_confidential
        ),
        issue: readLegacyBoolean(raw.issue ?? raw.isIssue ?? raw.is_issue),
        tags,
        significance: readLegacyText(raw.significance),
        ...(canViewNotes ? { notes: readLegacyText(raw.notes) } : {}),
      },
      schedule: {
        schedulingNotes: readLegacyText(
          raw.schedulingNotes ?? raw.scheduling_notes
        ),
        startTime: startDateTime?.time ?? null,
        endTime: endDateTime?.time ?? null,
        dateStatus: readLegacyText(raw.dateStatus),
      },
      comms: {
        materials: readLegacyTextList(raw.commsMaterials),
        newsReleaseDateTime: readLegacyDateTime(
          raw.NewsReleaseDateTime ??
            raw.newsReleaseDateTime ??
            raw.news_release_date_time
        ),
        newsReleaseOrigin: readLegacyText(raw.newsReleaseOrigin),
        newsReleaseDistribution: readLegacyText(raw.newsReleaseDistribution),
        translations: readLegacyTextList(raw.translations),
      },
      event: {
        premierStatus: readLegacyText(raw.premierStatus),
        governmentRepresentatives: readLegacyTextList(
          raw.governmentRepresentatives
        ),
        eventPlanners: readLegacyTextList(raw.eventPlanners),
        venueCity: readLegacyText(raw.venueCity) ?? activity.locationName,
      },
      sharing: {
        leadTeam: readLegacyText(
          raw['Lead Team'] ?? raw.LeadTeam ?? raw.leadTeam ?? raw.lead_team
        ),
        sharedWith: readLegacyTextList(
          raw.SharedWith ?? raw.sharedWith ?? raw['Shared With']
        ),
      },
      ...(canViewLookAhead
        ? {
            lookAhead: {
              executiveSummary: readLegacyText(
                raw.executiveSummary ?? raw.executive_summary ?? raw.hqComments
              ),
              section: readLegacySection(
                raw.lookAheadSection ??
                  raw.LookAheadSection ??
                  raw.look_ahead_section ??
                  raw.HqSection ??
                  raw.hqSection
              ),
            },
          }
        : {}),
    };
  }

  private normalizeNumber(
    value: number | string | undefined,
    fallback: number,
    min: number,
    max: number
  ): number {
    const parsed = Number(value ?? fallback);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    return Math.min(Math.max(Math.floor(parsed), min), max);
  }

  private parseBeforeId(value: number | string | undefined): number | null {
    if (value === undefined || value === null || value === '') {
      return null;
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
      throw new BadRequestException(
        'beforeId must be a positive integer when provided'
      );
    }
    return parsed;
  }
}
