import { describe, expect, it } from 'vitest';

import {
  ACTIVITY_LIST_STATUS_SORT_ORDER,
  activityListSortOrderIndex,
} from './activity-list-sort-order';

describe('activityListSortOrderIndex', () => {
  it('orders known status names before unknown', () => {
    const newIdx = activityListSortOrderIndex(
      ACTIVITY_LIST_STATUS_SORT_ORDER,
      'new'
    );
    const unknownIdx = activityListSortOrderIndex(
      ACTIVITY_LIST_STATUS_SORT_ORDER,
      'custom'
    );
    expect(newIdx).toBeLessThan(unknownIdx);
  });
});
