/** Activity list / table status column sort (matches activityTableSort.ts). */
export const ACTIVITY_LIST_STATUS_SORT_ORDER = [
  'new',
  'changed',
  'delete_requested',
  'reviewed',
  'completed',
  'deleted',
  'on_hold',
] as const;

/** Activity list / table Look Ahead status column sort. */
export const ACTIVITY_LIST_LOOK_AHEAD_SORT_ORDER = [
  'new',
  'changed',
  'none',
] as const;

export function activityListSortOrderIndex(
  order: readonly string[],
  value: string | null | undefined
): number {
  if (value == null || value === '') return order.length;
  const key = value.toLowerCase().replace(/\s+/g, '_');
  const index = order.indexOf(key);
  return index === -1 ? order.length : index;
}
