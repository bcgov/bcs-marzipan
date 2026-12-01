import { describe, expect, it } from 'vitest';

import type { FilterActivitiesQueryParams } from '@corpcal/shared/schemas';

import {
  applyScheduledDateWindowToFilters,
  assignQueryActivityFiltersWithoutDateBounds,
} from './look-ahead-report-query-filters';

describe('assignQueryActivityFiltersWithoutDateBounds', () => {
  it('keeps clamped window when overlay includes user dates', () => {
    const filters = {} as FilterActivitiesQueryParams;
    applyScheduledDateWindowToFilters(filters, '2024-01-01', '2025-12-31');
    assignQueryActivityFiltersWithoutDateBounds(filters, {
      startDateFrom: '2020-01-01',
      startDateTo: '2030-01-01',
      categoryIds: [1, 2],
    } as FilterActivitiesQueryParams);

    expect(filters.startDateFrom).toBe('2024-01-01');
    expect(filters.startDateTo).toBe('2025-12-31');
    expect(filters.categoryIds).toEqual([1, 2]);
    expect(filters.scheduledDateRangeOverlaps).toBe(true);
  });
});
