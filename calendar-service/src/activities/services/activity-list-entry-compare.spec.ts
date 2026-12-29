import { describe, expect, it } from 'vitest';

import {
  compareListPageEntries,
  type ListPageEntry,
} from './activity-list-entry-compare';

function entry(
  overrides: Partial<ListPageEntry> & Pick<ListPageEntry, 'id'>
): ListPageEntry {
  return {
    isLegacy: false,
    startDate: '2025-06-01',
    startTime: '10:00:00',
    lastUpdated: null,
    created: null,
    statusLabel: 'New',
    lookAheadStatus: 'none',
    ...overrides,
  };
}

describe('compareListPageEntries', () => {
  it('orders by startDate asc with nulls last', () => {
    const a = entry({ id: 1, startDate: '2025-06-02' });
    const b = entry({ id: 2, startDate: '2025-06-01' });
    expect(compareListPageEntries(a, b, 'startDate', 'asc')).toBeGreaterThan(0);
  });

  it('places current row before legacy when sort keys tie', () => {
    const current = entry({ id: 5, isLegacy: false });
    const legacy = entry({ id: 5, isLegacy: true });
    expect(compareListPageEntries(current, legacy, 'activityId', 'asc')).toBe(
      -1
    );
  });

  it('reverses primary order for desc', () => {
    const a = entry({ id: 10 });
    const b = entry({ id: 20 });
    expect(compareListPageEntries(a, b, 'activityId', 'desc')).toBeGreaterThan(
      0
    );
  });
});
