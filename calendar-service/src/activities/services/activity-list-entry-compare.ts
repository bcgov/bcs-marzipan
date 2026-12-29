import {
  ACTIVITY_LIST_LOOK_AHEAD_SORT_ORDER,
  ACTIVITY_LIST_STATUS_SORT_ORDER,
  activityListSortOrderIndex,
} from '@corpcal/shared';
import type { ActivityListSortKey } from '@corpcal/shared/schemas';

export type ListPageEntry = {
  id: number;
  isLegacy: boolean;
  startDate: string | null;
  startTime: string | null;
  lastUpdated: string | null;
  created: string | null;
  statusLabel: string | null;
  /** Activity status lookup `name` (semantic sort). */
  statusName?: string | null;
  lookAheadStatus: string | null;
};

/** Compare two list page entries for unified current + legacy sort merge. */
export function compareListPageEntries(
  a: ListPageEntry,
  b: ListPageEntry,
  sortKey: ActivityListSortKey,
  sortDirection: 'asc' | 'desc'
): number {
  const mult = sortDirection === 'asc' ? 1 : -1;
  const cmpStr = (x: string | null, y: string | null): number => {
    if (x == null && y == null) return 0;
    if (x == null) return sortDirection === 'asc' ? 1 : -1;
    if (y == null) return sortDirection === 'asc' ? -1 : 1;
    return x.localeCompare(y);
  };

  let primary = 0;
  switch (sortKey) {
    case 'activityId':
      primary = a.id - b.id;
      break;
    case 'activityStatus': {
      const aKey =
        a.statusName ?? a.statusLabel?.toLowerCase().replace(/\s+/g, '_') ?? '';
      const bKey =
        b.statusName ?? b.statusLabel?.toLowerCase().replace(/\s+/g, '_') ?? '';
      primary =
        activityListSortOrderIndex(ACTIVITY_LIST_STATUS_SORT_ORDER, aKey) -
        activityListSortOrderIndex(ACTIVITY_LIST_STATUS_SORT_ORDER, bKey);
      break;
    }
    case 'lookAheadStatus':
      primary =
        activityListSortOrderIndex(
          ACTIVITY_LIST_LOOK_AHEAD_SORT_ORDER,
          a.lookAheadStatus
        ) -
        activityListSortOrderIndex(
          ACTIVITY_LIST_LOOK_AHEAD_SORT_ORDER,
          b.lookAheadStatus
        );
      break;
    case 'lastUpdated':
      primary = cmpStr(a.lastUpdated, b.lastUpdated);
      break;
    case 'createdDateTime':
      primary = cmpStr(a.created, b.created);
      break;
    case 'startDate':
    default:
      primary = cmpStr(a.startDate, b.startDate);
      if (primary === 0) {
        primary = cmpStr(a.startTime, b.startTime);
      }
      break;
  }
  if (primary !== 0) return mult * primary;
  if (a.isLegacy !== b.isLegacy) {
    return a.isLegacy ? 1 : -1;
  }
  return a.id - b.id;
}
