import { describe, expect, it } from 'vitest';

import { idsWithPositionChange } from '@/lib/reorderRowHighlight';

describe('idsWithPositionChange', () => {
  it('returns both rows when two neighbors swap', () => {
    expect(idsWithPositionChange([1, 2, 3], [1, 3, 2])).toEqual([3, 2]);
  });

  it('returns all shifted ids when one row moves down multiple positions', () => {
    expect(idsWithPositionChange([10, 20, 30, 40], [10, 30, 40, 20])).toEqual([
      30, 40, 20,
    ]);
  });

  it('returns empty when order is unchanged', () => {
    expect(idsWithPositionChange([5, 6], [5, 6])).toEqual([]);
  });
});
