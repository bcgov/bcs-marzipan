import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ACTIVITY_FILTER_STATE,
  LEAD_ORG_FILTER_OTHER_ID,
} from '@corpcal/shared';
import type { ActivityListItem } from '@corpcal/shared/api/types';
import type { UpdateActivityRequest } from '@corpcal/shared/schemas';
import { createMockActivityListItem } from '@corpcal/shared/test-utils';
import {
  mapLegacyActivityToTableRow,
  type ActivityTableRow,
} from '@/components/activity/ActivityTable/activityTableRow';

import {
  activityListQueryResetKey,
  buildOptimisticActivity,
  filterActivityRowsByFilters,
  filterActivityRowsByKeyword,
  isActivityListServerKeywordSearchAuthoritative,
  normalizeListParams,
} from './activity-query-utils';

function makeRow(overrides: Partial<ActivityTableRow> = {}): ActivityTableRow {
  return {
    id: 1,
    displayId: null,
    title: '',
    activityCategories: [],
    categoryIds: [],
    isConfidential: false,
    isIssue: false,
    summary: '',
    executiveSummary: '',
    tags: [],
    lookAheadStatus: null,
    lookAheadSection: null,
    isLongTermOutlook: false,
    allDay: false,
    startDate: null,
    endDate: null,
    dateStatus: '',
    startTime: null,
    endTime: null,
    timeStatus: '',
    venue: null,
    premierRequested: null,
    activityRepresentatives: [],
    leadOrg: null,
    leadMinistry: null,
    leadMinistryAbbreviation: null,
    leadTeamDisplayName: null,
    commsLeadName: null,
    commsContactName: null,
    eventPlanners: [],
    eventPlannerLeadIds: [],
    leadTeamId: null,
    leadOrganizationId: null,
    leadOrganizationIsFreeform: true,
    commsContactLeadUserId: null,
    commsContactUserIds: [],
    translationsRequired: [],
    translationsRequiredStatus: null,
    translationsRequiredStatusId: null,
    commsMaterials: [],
    activityStatus: '',
    activityStatusId: 0,
    lastUpdatedDateTime: '',
    lastUpdatedBy: 0,
    createdDateTime: '',
    editLock: null,
    flags: [],
    sharedWith: [],
    sharedWithTeamIds: [],
    visibility: null,
    ...overrides,
  };
}

describe('activityListQueryResetKey', () => {
  it('ignores page-only changes', () => {
    const a = activityListQueryResetKey({
      page: 1,
      limit: 20,
      sortKey: 'startDate',
    });
    const b = activityListQueryResetKey({
      page: 3,
      limit: 20,
      sortKey: 'startDate',
    });
    expect(a).toBe(b);
  });

  it('changes when search or sort changes', () => {
    const base = activityListQueryResetKey({ page: 1, limit: 20 });
    const withSearch = activityListQueryResetKey({
      page: 1,
      limit: 20,
      search: 'summit',
    });
    const withSort = activityListQueryResetKey({
      page: 1,
      limit: 20,
      sortKey: 'activityId',
    });
    expect(withSearch).not.toBe(base);
    expect(withSort).not.toBe(base);
  });
});

describe('normalizeListParams', () => {
  it('returns empty object for no input', () => {
    expect(normalizeListParams()).toEqual({});
    expect(normalizeListParams({})).toEqual({});
  });

  it('includes only includeCompleted when provided', () => {
    expect(normalizeListParams({ includeCompleted: true })).toEqual({
      includeCompleted: true,
    });
    expect(normalizeListParams({ includeCompleted: false })).toEqual({
      includeCompleted: false,
    });
  });

  it('includes only includeDeleted when provided', () => {
    expect(normalizeListParams({ includeDeleted: true })).toEqual({
      includeDeleted: true,
    });
    expect(normalizeListParams({ includeDeleted: false })).toEqual({
      includeDeleted: false,
    });
  });

  it('includes both keys when both provided', () => {
    expect(
      normalizeListParams({
        includeCompleted: false,
        includeDeleted: true,
      })
    ).toEqual({ includeCompleted: false, includeDeleted: true });
  });

  it('omits keys when value is undefined for stable query key', () => {
    expect(
      normalizeListParams({
        includeCompleted: undefined,
        includeDeleted: undefined,
      })
    ).toEqual({});
  });

  it('preserves pagination and archive flags for stable query keys', () => {
    const params = {
      includeCompleted: true,
      includeDeleted: false,
      page: 1,
      limit: 20,
    } as Parameters<typeof normalizeListParams>[0];
    expect(normalizeListParams(params)).toEqual({
      includeCompleted: true,
      includeDeleted: false,
      page: 1,
      limit: 20,
    });
  });

  it('includes tab context array params when provided', () => {
    expect(
      normalizeListParams({
        includeCompleted: true,
        leadTeamIds: [5],
      })
    ).toEqual({ includeCompleted: true, leadTeamIds: [5] });
    expect(
      normalizeListParams({
        commsContactLeadUserIds: [10],
        flagAssigneeUserIds: [3],
      })
    ).toEqual({
      commsContactLeadUserIds: [10],
      flagAssigneeUserIds: [3],
    });
    expect(
      normalizeListParams({
        sharedWithTeamIds: [3, 1, 2],
      })
    ).toEqual({ sharedWithTeamIds: [1, 2, 3] });
  });

  it('includes panel filter fields for server-side list fetch', () => {
    expect(
      normalizeListParams({
        startDateFrom: '2025-01-01',
        startDateTo: '2025-01-31',
        activityStatusIds: [2],
      })
    ).toEqual({
      startDateFrom: '2025-01-01',
      startDateTo: '2025-01-31',
      activityStatusIds: [2],
    });
  });
});

describe('filterActivityRowsByFilters', () => {
  it('returns all rows when filter state is empty', () => {
    const rows = [
      makeRow({ id: 1, activityCategories: ['Event'], activityStatusId: 1 }),
      makeRow({ id: 2, activityCategories: ['Release'], activityStatusId: 2 }),
    ];
    expect(
      filterActivityRowsByFilters(rows, {
        ...DEFAULT_ACTIVITY_FILTER_STATE,
        dateRange: {
          startDate: '',
          endDate: '',
          noStartDate: false,
          noEndDate: false,
        },
        categoryIds: [],
        activityStatusIds: [],
      })
    ).toEqual(rows);
  });

  it('filters by category ids', () => {
    const rows = [
      makeRow({
        id: 1,
        activityCategories: ['Event', 'Release'],
        categoryIds: [1, 2],
      }),
      makeRow({ id: 2, activityCategories: ['FYI'], categoryIds: [3] }),
      makeRow({ id: 3, activityCategories: [], categoryIds: [] }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      dateRange: {
        startDate: '',
        endDate: '',
        noStartDate: false,
        noEndDate: false,
      },
      categoryIds: [1, 3],
      activityStatusIds: [],
    });
    expect(result.map((r) => r.id)).toEqual([1, 2]);
  });

  it('filters by activity status IDs', () => {
    const rows = [
      makeRow({ id: 1, activityStatusId: 1 }),
      makeRow({ id: 2, activityStatusId: 2 }),
      makeRow({ id: 3, activityStatusId: 3 }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      dateRange: {
        startDate: '',
        endDate: '',
        noStartDate: false,
        noEndDate: false,
      },
      categoryIds: [],
      activityStatusIds: [1, 3],
    });
    expect(result.map((r) => r.id)).toEqual([1, 3]);
  });

  it('filters by date range (activity span must overlap range)', () => {
    const rows = [
      makeRow({
        id: 1,
        startDate: '2025-01-15',
        endDate: '2025-01-20',
      }),
      makeRow({
        id: 2,
        startDate: '2024-12-01',
        endDate: '2025-01-10',
      }),
      makeRow({
        id: 3,
        startDate: '2025-02-01',
        endDate: '2025-02-28',
      }),
      makeRow({
        id: 4,
        startDate: '2024-12-15',
        endDate: '2025-02-15',
      }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      dateRange: {
        startDate: '2025-01-01',
        endDate: '2025-01-31',
        noStartDate: false,
        noEndDate: false,
      },
      categoryIds: [],
      activityStatusIds: [],
    });
    expect(result.map((r) => r.id)).toEqual([1, 2, 4]);
  });

  it('filters by look-ahead status', () => {
    const rows = [
      makeRow({ id: 1, lookAheadStatus: 'new', lookAheadSection: 'events' }),
      makeRow({
        id: 2,
        lookAheadStatus: 'changed',
        lookAheadSection: 'issues',
      }),
      makeRow({ id: 3, lookAheadStatus: 'none', lookAheadSection: 'news' }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      lookAheadStatusValues: ['new', 'changed'],
      lookAheadSectionValues: [],
    });
    expect(result.map((r) => r.id)).toEqual([1, 2]);
  });

  it('filters by look-ahead section', () => {
    const rows = [
      makeRow({ id: 1, lookAheadStatus: 'new', lookAheadSection: 'events' }),
      makeRow({
        id: 2,
        lookAheadStatus: 'changed',
        lookAheadSection: 'issues',
      }),
      makeRow({ id: 3, lookAheadStatus: 'none', lookAheadSection: 'news' }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      lookAheadStatusValues: [],
      lookAheadSectionValues: ['events', 'news'],
    });
    expect(result.map((r) => r.id)).toEqual([1, 3]);
  });

  it('filters by both look-ahead status and section (AND)', () => {
    const rows = [
      makeRow({ id: 1, lookAheadStatus: 'new', lookAheadSection: 'events' }),
      makeRow({ id: 2, lookAheadStatus: 'new', lookAheadSection: 'issues' }),
      makeRow({
        id: 3,
        lookAheadStatus: 'changed',
        lookAheadSection: 'events',
      }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      lookAheadStatusValues: ['new'],
      lookAheadSectionValues: ['events'],
    });
    expect(result.map((r) => r.id)).toEqual([1]);
  });

  it('filters by date confirmed only', () => {
    const rows = [
      makeRow({ id: 1, dateStatus: 'Confirmed', timeStatus: 'unknown' }),
      makeRow({ id: 2, dateStatus: 'unknown', timeStatus: 'unknown' }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      dateConfirmedFilter: 'confirmed',
      timeConfirmedFilter: 'any',
    });
    expect(result.map((r) => r.id)).toEqual([1]);
  });

  it('filters by time tbd only', () => {
    const rows = [
      makeRow({ id: 1, dateStatus: 'Confirmed', timeStatus: 'Confirmed' }),
      makeRow({ id: 2, dateStatus: 'Confirmed', timeStatus: 'Not confirmed' }),
      makeRow({ id: 3, dateStatus: 'unknown', timeStatus: 'unknown' }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      dateConfirmedFilter: 'any',
      timeConfirmedFilter: 'tbd',
    });
    expect(result.map((r) => r.id)).toEqual([2, 3]);
  });

  it('filters by both date and time confirmed (AND)', () => {
    const rows = [
      makeRow({ id: 1, dateStatus: 'Confirmed', timeStatus: 'Confirmed' }),
      makeRow({ id: 2, dateStatus: 'confirmed', timeStatus: 'Not confirmed' }),
      makeRow({ id: 3, dateStatus: 'unknown', timeStatus: 'unknown' }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      dateConfirmedFilter: 'confirmed',
      timeConfirmedFilter: 'confirmed',
    });
    expect(result.map((r) => r.id)).toEqual([1]);
  });

  it('does not filter by confirmation when both are any', () => {
    const rows = [
      makeRow({ id: 1, dateStatus: 'Confirmed', timeStatus: 'Confirmed' }),
      makeRow({ id: 2, dateStatus: 'unknown', timeStatus: 'unknown' }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      dateConfirmedFilter: 'any',
      timeConfirmedFilter: 'any',
    });
    expect(result.map((r) => r.id)).toEqual([1, 2]);
  });

  it('filters by tagIds (row must have at least one matching tag)', () => {
    const rows = [
      makeRow({
        id: 1,
        tags: [
          { id: 10, text: 'env' },
          { id: 20, text: 'health' },
        ],
      }),
      makeRow({ id: 2, tags: [{ id: 20, text: 'health' }] }),
      makeRow({ id: 3, tags: [{ id: 30, text: 'other' }] }),
      makeRow({ id: 4, tags: [] }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      tagIds: [20, 40],
    });
    expect(result.map((r) => r.id)).toEqual([1, 2]);
  });

  it('does not filter by tags when tagIds is empty', () => {
    const rows = [
      makeRow({ id: 1, tags: [{ id: 10, text: 'a' }] }),
      makeRow({ id: 2, tags: [] }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      tagIds: [],
    });
    expect(result.map((r) => r.id)).toEqual([1, 2]);
  });

  it('filters by leadTeamIds', () => {
    const rows = [
      makeRow({ id: 1, leadTeamId: 10 }),
      makeRow({ id: 2, leadTeamId: 20 }),
      makeRow({ id: 3, leadTeamId: null }),
      makeRow({ id: 4, leadTeamId: 10 }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      leadTeamIds: [10, 30],
    });
    expect(result.map((r) => r.id)).toEqual([1, 4]);
  });

  it('filters by commsContactLeadUserIds', () => {
    const rows = [
      makeRow({ id: 1, commsContactLeadUserId: 100 }),
      makeRow({ id: 2, commsContactLeadUserId: 200 }),
      makeRow({ id: 3, commsContactLeadUserId: null }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      commsContactLeadUserIds: [100, 300],
    });
    expect(result.map((r) => r.id)).toEqual([1]);
  });

  it('filters by eventPlannerLeadIds', () => {
    const rows = [
      makeRow({ id: 1, eventPlannerLeadIds: [1] }),
      makeRow({ id: 2, eventPlannerLeadIds: [2] }),
      makeRow({ id: 3, eventPlannerLeadIds: [] }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      eventPlannerLeadIds: [2],
    });
    expect(result.map((r) => r.id)).toEqual([2]);
  });

  it('applies AND across lead types when multiple lead filters are set', () => {
    const rows = [
      makeRow({
        id: 1,
        leadTeamId: 10,
        commsContactLeadUserId: 100,
        eventPlannerLeadIds: [1],
      }),
      makeRow({
        id: 2,
        leadTeamId: 99,
        commsContactLeadUserId: 100,
        eventPlannerLeadIds: [1],
      }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      leadTeamIds: [10],
      commsContactLeadUserIds: [100],
      eventPlannerLeadIds: [1],
    });
    expect(result.map((r) => r.id)).toEqual([1]);
  });

  it('filters by translationLanguageIds when context provides options', () => {
    const rows = [
      makeRow({ id: 1, translationsRequired: ['fr', 'es'] }),
      makeRow({ id: 2, translationsRequired: ['es'] }),
      makeRow({ id: 3, translationsRequired: [] }),
      makeRow({ id: 4, translationsRequired: ['FR'] }),
    ];
    const context = {
      translationLanguageOptions: [
        { value: '10', label: 'fr' },
        { value: '20', label: 'es' },
        { value: '30', label: 'fr' },
      ],
    };
    const result = filterActivityRowsByFilters(
      rows,
      {
        ...DEFAULT_ACTIVITY_FILTER_STATE,
        translationLanguageIds: [10, 30],
      },
      context
    );
    expect(result.map((r) => r.id)).toEqual([1, 4]);
  });

  it('does not filter by translations when translationLanguageIds is empty', () => {
    const rows = [
      makeRow({ id: 1, translationsRequired: ['French'] }),
      makeRow({ id: 2, translationsRequired: [] }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      translationLanguageIds: [],
    });
    expect(result.map((r) => r.id)).toEqual([1, 2]);
  });

  it('filters by translationRequiredStatusIds (ID-based, no context needed)', () => {
    const rows = [
      makeRow({ id: 1, translationsRequiredStatusId: 2 }),
      makeRow({ id: 2, translationsRequiredStatusId: 1 }),
      makeRow({ id: 3, translationsRequiredStatusId: null }),
      makeRow({ id: 4, translationsRequiredStatusId: 2 }),
    ];
    const result = filterActivityRowsByFilters(rows, {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      translationRequiredStatusIds: [2],
    });
    expect(result.map((r) => r.id)).toEqual([1, 4]);
  });

  it('includes legacy rows without lead org when filtering Lead org Other', () => {
    const legacyRow = mapLegacyActivityToTableRow({
      id: 1,
      displayId: 'LEG-1',
      title: 'Legacy',
      summary: null,
      startDate: null,
      endDate: null,
      activityStatusId: 1,
      activityStatus: 'Archived',
      lookAheadStatus: null,
      leadOrgName: null,
      ministryName: null,
      locationName: null,
      commsMaterials: [],
      translations: [],
      commsContactName: null,
      categories: [],
      tags: [],
      createdDateTime: null,
      importedAt: null,
    });
    expect(legacyRow.leadOrganizationIsFreeform).toBe(true);

    const corpRow = makeRow({
      id: 2,
      leadOrganizationId: 100,
      leadOrganizationIsFreeform: false,
    });

    const result = filterActivityRowsByFilters([legacyRow, corpRow], {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      leadOrganizationIds: [LEAD_ORG_FILTER_OTHER_ID],
    });
    expect(result.map((r) => r.id)).toEqual([-1]);
  });
});

describe('buildOptimisticActivity', () => {
  const minimalExisting: ActivityListItem = createMockActivityListItem({
    id: 1,
    title: 'Original title',
    summary: 'Original summary',
    isConfidential: false,
    isIssue: false,
    isAllDay: true,
    startDate: '2025-01-01',
    endDate: '2025-01-02',
    startTime: null,
    endTime: null,
    lookAheadStatus: null,
    lookAheadSection: null,
    createdDateTime: '2025-01-01T00:00:00Z',
    lastUpdatedDateTime: '2025-01-02T00:00:00Z',
    lastUpdatedBy: 2,
    publicLastUpdatedDateTime: '2025-01-01T00:00:00Z',
    publicLastUpdatedBy: 1,
  });

  it('merges one mergeable key from update into existing', () => {
    const update: UpdateActivityRequest = { title: 'Updated title' };
    const result = buildOptimisticActivity(minimalExisting, update);
    expect(result.title).toBe('Updated title');
    expect(result.summary).toBe('Original summary');
    expect(result.id).toBe(1);
  });

  it('merges multiple mergeable keys from update', () => {
    const update: UpdateActivityRequest = {
      title: 'New title',
      summary: 'New summary',
      isConfidential: true,
    };
    const result = buildOptimisticActivity(minimalExisting, update);
    expect(result.title).toBe('New title');
    expect(result.summary).toBe('New summary');
    expect(result.isConfidential).toBe(true);
    expect(result.isIssue).toBe(false);
    expect(result.id).toBe(1);
  });

  it('leaves existing value for keys not in update', () => {
    const update: UpdateActivityRequest = { title: 'Only title' };
    const result = buildOptimisticActivity(minimalExisting, update);
    expect(result.summary).toBe('Original summary');
    expect(result.startDate).toBe('2025-01-01');
    expect(result.createdDateTime).toBe('2025-01-01T00:00:00Z');
  });

  it('does not overwrite existing with non-mergeable keys from update', () => {
    const existingWithExtra = {
      ...minimalExisting,
      id: 42,
      organizationDetails: [
        { organizationId: 10, name: 'Existing Org', isLead: true },
      ],
    } as ActivityListItem;
    const update = {
      id: 999,
      organizations: [{ organizationId: 99, isLead: true }],
      title: 'New title',
    } as UpdateActivityRequest;
    const result = buildOptimisticActivity(existingWithExtra, update);
    expect(result.title).toBe('New title');
    expect(result.id).toBe(42);
    expect(result.organizationDetails?.[0]?.organizationId).toBe(10);
  });

  it('returns a copy of existing when update is empty', () => {
    const update: UpdateActivityRequest = {};
    const result = buildOptimisticActivity(minimalExisting, update);
    expect(result).toEqual(minimalExisting);
    expect(result).not.toBe(minimalExisting);
  });
});

describe('isActivityListServerKeywordSearchAuthoritative', () => {
  it('is false for short committed keywords (client-only filter)', () => {
    expect(
      isActivityListServerKeywordSearchAuthoritative('ab', 'ab', false)
    ).toBe(false);
  });

  it('is true when committed keyword meets server search threshold', () => {
    expect(
      isActivityListServerKeywordSearchAuthoritative('abc', 'abc', false)
    ).toBe(true);
  });

  it('is false while draft differs or fetch is in flight', () => {
    expect(
      isActivityListServerKeywordSearchAuthoritative('abcd', 'abc', false)
    ).toBe(false);
    expect(
      isActivityListServerKeywordSearchAuthoritative('abc', 'abc', true)
    ).toBe(false);
  });
});

describe('filterActivityRowsByKeyword', () => {
  it('returns all rows when keyword is empty', () => {
    const rows = [
      makeRow({ id: 1, title: 'Alpha' }),
      makeRow({ id: 2, title: 'Beta' }),
    ];
    expect(filterActivityRowsByKeyword(rows, '')).toEqual(rows);
    expect(filterActivityRowsByKeyword(rows, '   ')).toEqual(rows);
  });

  it('matches in title (case-insensitive)', () => {
    const rows = [
      makeRow({ id: 1, title: 'Alpha Event' }),
      makeRow({ id: 2, title: 'Beta Event' }),
    ];
    expect(filterActivityRowsByKeyword(rows, 'alpha')).toEqual([rows[0]]);
    expect(filterActivityRowsByKeyword(rows, 'ALPHA')).toEqual([rows[0]]);
  });

  it('matches in summary', () => {
    const rows = [
      makeRow({ id: 1, summary: 'First activity summary' }),
      makeRow({ id: 2, summary: 'Second activity' }),
    ];
    expect(filterActivityRowsByKeyword(rows, 'summary')).toEqual([rows[0]]);
  });

  it('matches in Tip Tap JSON summary by plain text', () => {
    const doc =
      '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Quarterly report highlights"}]}]}';
    const rows = [
      makeRow({ id: 1, summary: doc }),
      makeRow({ id: 2, summary: 'Other' }),
    ];
    expect(filterActivityRowsByKeyword(rows, 'highlights')).toEqual([rows[0]]);
  });

  it('matches in displayId', () => {
    const rows = [
      makeRow({ id: 1, displayId: 'AG-000123' }),
      makeRow({ id: 2, displayId: 'HLTH-456' }),
    ];
    expect(filterActivityRowsByKeyword(rows, 'AG-000123')).toEqual([rows[0]]);
    expect(filterActivityRowsByKeyword(rows, '000123')).toEqual([rows[0]]);
  });

  it('returns empty array when no row matches', () => {
    const rows = [
      makeRow({ id: 1, title: 'Alpha', summary: 'One' }),
      makeRow({ id: 2, title: 'Beta', summary: 'Two' }),
    ];
    expect(filterActivityRowsByKeyword(rows, 'gamma')).toEqual([]);
  });

  it('matches in tags and activityCategories', () => {
    const rows = [
      makeRow({
        id: 1,
        title: 'X',
        tags: [{ id: 1, text: 'environment' }],
        activityCategories: ['Event'],
      }),
    ];
    expect(filterActivityRowsByKeyword(rows, 'environment')).toEqual(rows);
    expect(filterActivityRowsByKeyword(rows, 'Event')).toEqual(rows);
  });

  it('matches in executiveSummary (parity with Reports search)', () => {
    const rows = [
      makeRow({ id: 1, executiveSummary: 'Cabinet briefing scheduled' }),
      makeRow({ id: 2, executiveSummary: 'Other' }),
    ];
    expect(filterActivityRowsByKeyword(rows, 'briefing')).toEqual([rows[0]]);
  });

  it('matches in commsMaterials', () => {
    const rows = [
      makeRow({
        id: 1,
        title: 'Event',
        commsMaterials: ['News release', 'Social media'],
      }),
      makeRow({ id: 2, title: 'Other', commsMaterials: [] }),
    ];
    expect(filterActivityRowsByKeyword(rows, 'social media')).toEqual([
      rows[0],
    ]);
  });

  it('matches in translationsRequired (legacy and current rows)', () => {
    const rows = [
      makeRow({
        id: 1,
        title: 'Event',
        translationsRequired: ['French', 'Punjabi'],
      }),
      makeRow({ id: 2, title: 'Other', translationsRequired: [] }),
    ];
    expect(filterActivityRowsByKeyword(rows, 'french')).toEqual([rows[0]]);
  });

  it('matches legacy row categories and tags via mapLegacyActivityToTableRow', () => {
    const legacyRow = mapLegacyActivityToTableRow({
      id: 1,
      displayId: 'LEG-1001',
      title: 'Untitled',
      summary: null,
      startDate: null,
      endDate: null,
      activityStatusId: 1,
      activityStatus: 'Archived',
      lookAheadStatus: null,
      leadOrgName: null,
      ministryName: null,
      locationName: null,
      commsMaterials: [],
      translations: [],
      commsContactName: null,
      categories: ['Community'],
      tags: ['Investment'],
      createdDateTime: null,
      importedAt: null,
    });

    expect(filterActivityRowsByKeyword([legacyRow], 'community')).toEqual([
      legacyRow,
    ]);
    expect(filterActivityRowsByKeyword([legacyRow], 'investment')).toEqual([
      legacyRow,
    ]);
  });
});
