import { describe, expect, it } from 'vitest';

import { DEFAULT_ACTIVITY_FILTER_STATE } from '../activity-filter-state';
import {
  activityListQueryExcludesLegacyRows,
  filterStateExcludesLegacyRows,
} from './activity-list-legacy-compat';

describe('filterStateExcludesLegacyRows', () => {
  it('returns false for scheduled date and status only', () => {
    expect(
      filterStateExcludesLegacyRows({
        ...DEFAULT_ACTIVITY_FILTER_STATE,
        activityStatusIds: [1],
      })
    ).toBe(false);
  });

  it('returns true when category filter is active', () => {
    expect(
      filterStateExcludesLegacyRows({
        ...DEFAULT_ACTIVITY_FILTER_STATE,
        categoryIds: [2],
      })
    ).toBe(true);
  });

  it('returns true when tag filter is active', () => {
    expect(
      filterStateExcludesLegacyRows({
        ...DEFAULT_ACTIVITY_FILTER_STATE,
        tagIds: [1],
      })
    ).toBe(true);
  });
});

describe('activityListQueryExcludesLegacyRows', () => {
  it('returns true when activityIds scope is present', () => {
    expect(activityListQueryExcludesLegacyRows({ activityIds: [] })).toBe(true);
    expect(activityListQueryExcludesLegacyRows({ activityIds: [1] })).toBe(
      true
    );
  });

  it('returns true for tagIds in query', () => {
    expect(activityListQueryExcludesLegacyRows({ tagIds: [3] })).toBe(true);
  });
});
