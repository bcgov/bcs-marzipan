import { describe, expect, it } from 'vitest';

import { parseIdListFromQueryParam } from './query-param-helpers';
import {
  filterActivitiesQuerySchema,
  lookupQueryParamsSchema,
  reportDataQuerySchema,
  reportDataQueryToActivityFindAllFilters,
  serializeFilterActivitiesQueryParams,
  userActivityCountsQuerySchema,
  userListQuerySchema,
} from './query-params.schema';

describe('parseIdListFromQueryParam', () => {
  it('parses comma-separated digit-only ids', () => {
    expect(parseIdListFromQueryParam('1,2,3')).toEqual([1, 2, 3]);
    expect(parseIdListFromQueryParam(' 5 ')).toEqual([5]);
  });

  it('returns empty for null, blank, or all-invalid input', () => {
    expect(parseIdListFromQueryParam(null)).toEqual([]);
    expect(parseIdListFromQueryParam('')).toEqual([]);
    expect(parseIdListFromQueryParam('   ')).toEqual([]);
    expect(parseIdListFromQueryParam('1e2,0x10,1.5')).toEqual([]);
    expect(parseIdListFromQueryParam('1,bad,3')).toEqual([1, 3]);
  });
});

describe('lookupQueryParamsSchema', () => {
  it('accepts valid empty input', () => {
    const result = lookupQueryParamsSchema.parse({});
    expect(result).toEqual({});
  });

  it('parses userId as integer', () => {
    expect(lookupQueryParamsSchema.parse({ userId: '42' })).toEqual({
      userId: 42,
    });
  });
});

describe('filterActivitiesQuerySchema', () => {
  it('applies defaults for page and limit when omitted', () => {
    const result = filterActivitiesQuerySchema.parse({});
    expect(result.page).toBe(1);
    expect(result.limit).toBe(20);
  });

  it('parses activityIds and preserves an empty list', () => {
    expect(filterActivitiesQuerySchema.parse({ activityIds: '1,2' })).toEqual(
      expect.objectContaining({ activityIds: [1, 2] })
    );
    expect(filterActivitiesQuerySchema.parse({ activityIds: '' })).toEqual(
      expect.objectContaining({ activityIds: [] })
    );
  });

  it('parses array filter params from comma-separated strings', () => {
    const result = filterActivitiesQuerySchema.parse({
      activityStatusIds: '1,2,3',
      activityIds: '4,5',
      leadTeamIds: '7,8',
      commsContactLeadUserIds: '10',
      flagAssigneeUserIds: '20',
      sharedWithTeamIds: '1,2',
      tagIds: '99',
      categoryIds: '1,2',
      lookAheadSectionValues: 'events,issues',
    });
    expect(result.activityStatusIds).toEqual([1, 2, 3]);
    expect(result.activityIds).toEqual([4, 5]);
    expect(result.leadTeamIds).toEqual([7, 8]);
    expect(result.commsContactLeadUserIds).toEqual([10]);
    expect(result.flagAssigneeUserIds).toEqual([20]);
    expect(result.sharedWithTeamIds).toEqual([1, 2]);
    expect(result.tagIds).toEqual([99]);
    expect(result.categoryIds).toEqual([1, 2]);
    expect(result.lookAheadSectionValues).toEqual(['events', 'issues']);
  });

  it('omits empty arrays', () => {
    const result = filterActivitiesQuerySchema.parse({
      activityStatusIds: '',
      sharedWithTeamIds: '1',
    });
    expect(result.activityStatusIds).toBeUndefined();
    expect(result.sharedWithTeamIds).toEqual([1]);
  });

  it('rejects non-integer comma-separated id tokens', () => {
    const invalid = [
      { tagIds: '1.5' },
      { tagIds: '1e2' },
      { tagIds: '0x10' },
      { activityStatusIds: '1,2.5,3' },
    ];
    for (const query of invalid) {
      expect(() => filterActivitiesQuerySchema.parse(query)).toThrow();
    }
  });

  it('parses confirmed filters and scheduled overlap flag', () => {
    const result = filterActivitiesQuerySchema.parse({
      dateConfirmedFilter: 'confirmed',
      timeConfirmedFilter: 'tbd',
      scheduledDateRangeOverlaps: 'true',
    });
    expect(result.dateConfirmedFilter).toBe('confirmed');
    expect(result.timeConfirmedFilter).toBe('tbd');
    expect(result.scheduledDateRangeOverlaps).toBe(true);
  });

  it('parses includeCompleted and includeDeleted', () => {
    expect(
      filterActivitiesQuerySchema.parse({ includeCompleted: 'true' })
        .includeCompleted
    ).toBe(true);
    expect(
      filterActivitiesQuerySchema.parse({ includeDeleted: 'true' })
        .includeDeleted
    ).toBe(true);
  });

  it('parses leadOrganizationIncludesOther and rejects -1 in leadOrganizationIds', () => {
    expect(
      filterActivitiesQuerySchema.parse({
        leadOrganizationIncludesOther: 'true',
      })
    ).toEqual(expect.objectContaining({ leadOrganizationIncludesOther: true }));
    expect(
      filterActivitiesQuerySchema.parse({
        leadOrganizationIds: '7,12',
        leadOrganizationIncludesOther: 'true',
      })
    ).toEqual(
      expect.objectContaining({
        leadOrganizationIds: [7, 12],
        leadOrganizationIncludesOther: true,
      })
    );
    expect(() =>
      filterActivitiesQuerySchema.parse({ leadOrganizationIds: '-1' })
    ).toThrow();
    expect(() =>
      filterActivitiesQuerySchema.parse({ leadOrganizationIds: '7,-1' })
    ).toThrow();
  });

  it('parses created and lastUpdated audit date bounds', () => {
    expect(
      filterActivitiesQuerySchema.parse({
        createdDateFrom: '2025-01-01',
        createdDateTo: '2025-01-31',
        lastUpdatedDateFrom: '2025-02-01',
      })
    ).toEqual(
      expect.objectContaining({
        createdDateFrom: '2025-01-01',
        createdDateTo: '2025-01-31',
        lastUpdatedDateFrom: '2025-02-01',
      })
    );
  });
});

describe('serializeFilterActivitiesQueryParams', () => {
  it('joins array fields as comma-separated strings', () => {
    expect(
      serializeFilterActivitiesQueryParams({
        activityStatusIds: [1, 2],
        sharedWithTeamIds: [3],
        includeCompleted: true,
      })
    ).toEqual({
      activityStatusIds: '1,2',
      sharedWithTeamIds: '3',
      includeCompleted: true,
    });
  });

  it('serializes lead org Other via leadOrganizationIncludesOther', () => {
    const serialized = serializeFilterActivitiesQueryParams({
      leadOrganizationIds: [7],
      leadOrganizationIncludesOther: true,
    });
    expect(serialized).toEqual({
      leadOrganizationIds: '7',
      leadOrganizationIncludesOther: true,
    });
    const parsed = filterActivitiesQuerySchema.parse({
      leadOrganizationIds: String(serialized.leadOrganizationIds),
      leadOrganizationIncludesOther: 'true',
    });
    expect(parsed.leadOrganizationIds).toEqual([7]);
    expect(parsed.leadOrganizationIncludesOther).toBe(true);
  });
});

describe('userListQuerySchema', () => {
  it('parses optional filters and comma-separated teamIds', () => {
    expect(userListQuerySchema.parse({})).toEqual({});
    expect(
      userListQuerySchema.parse({ teamIds: '1,2', search: 'ada' })
    ).toEqual({
      teamIds: [1, 2],
      search: 'ada',
    });
  });

  it('rejects an optional ID filter when any segment is invalid', () => {
    expect(() => userListQuerySchema.parse({ teamIds: '1,foo,2' })).toThrow();
    expect(() => userListQuerySchema.parse({ roleIds: '1,foo,2' })).toThrow();
  });
});

describe('userActivityCountsQuerySchema', () => {
  it('parses required comma-separated userIds', () => {
    expect(userActivityCountsQuerySchema.parse({ userIds: '10,20' })).toEqual({
      userIds: [10, 20],
    });
  });

  it('rejects invalid segments in userIds', () => {
    expect(() =>
      userActivityCountsQuerySchema.parse({ userIds: '1,bad' })
    ).toThrow();
  });
});

describe('reportDataQuerySchema', () => {
  it('parses empty query without pagination fields', () => {
    const result = reportDataQuerySchema.parse({});
    expect(result).toEqual({});
    expect('page' in result).toBe(false);
    expect('limit' in result).toBe(false);
  });

  it('maps to findAll filters without search', () => {
    const parsed = reportDataQuerySchema.parse({
      search: ' briefing',
      startDateFrom: '2025-06-01',
      startDateTo: '2025-06-30',
      tagIds: '1,2',
    });
    const filters = reportDataQueryToActivityFindAllFilters(parsed);
    expect(filters.startDateFrom).toBe('2025-06-01');
    expect(filters.startDateTo).toBe('2025-06-30');
    expect(filters.tagIds).toEqual([1, 2]);
    expect(filters.page).toBe(1);
    expect(filters.limit).toBe(100);
    expect('search' in filters).toBe(false);
  });
});
