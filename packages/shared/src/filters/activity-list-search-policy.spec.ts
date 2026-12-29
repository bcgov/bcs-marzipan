import { describe, expect, it } from 'vitest';

import {
  ACTIVITY_LIST_SEARCH_MIN_CHARS,
  shouldRunActivityListDebouncedSearch,
} from './activity-list-search-policy';

describe('activity-list-search-policy', () => {
  it('requires minimum character length for general keywords', () => {
    expect(ACTIVITY_LIST_SEARCH_MIN_CHARS).toBe(3);
    expect(shouldRunActivityListDebouncedSearch('')).toBe(false);
    expect(shouldRunActivityListDebouncedSearch('  ')).toBe(false);
    expect(shouldRunActivityListDebouncedSearch('ab')).toBe(false);
    expect(shouldRunActivityListDebouncedSearch('abc')).toBe(true);
  });

  it('allows lookup intent below minimum length', () => {
    expect(shouldRunActivityListDebouncedSearch('AG-1')).toBe(true);
    expect(shouldRunActivityListDebouncedSearch('42')).toBe(true);
  });
});
