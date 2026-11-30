import { describe, expect, it } from 'vitest';

import { DEFAULT_ACTIVITY_FILTER_STATE } from '@corpcal/shared';

import { projectSavedFilterOntoLookAhead } from './projectLookAheadSavedFilter';

describe('projectSavedFilterOntoLookAhead', () => {
  it('keeps LA dimensions and flags dropped non-LA criteria', () => {
    const filterState = {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      categoryIds: [1, 2],
      leadTeamIds: [3],
      tagIds: [99],
      dateRange: {
        ...DEFAULT_ACTIVITY_FILTER_STATE.dateRange,
        startDate: '2026-01-01',
        endDate: '2026-01-31',
      },
    };

    const result = projectSavedFilterOntoLookAhead({
      filterState,
      searchKeyword: 'foo',
    });

    expect(result.searchKeyword).toBe('foo');
    expect(result.filterState.categoryIds).toEqual([1, 2]);
    expect(result.filterState.leadTeamIds).toEqual([3]);
    expect(result.filterState.dateRange.startDate).toBe('2026-01-01');
    expect(result.filterState.tagIds).toEqual([]);
    expect(result.droppedNonLookAheadCriteria).toBe(true);
  });
});
