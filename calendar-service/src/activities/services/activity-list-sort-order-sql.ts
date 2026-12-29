import { sql, type AnyColumn, type SQL } from 'drizzle-orm';

import {
  ACTIVITY_LIST_LOOK_AHEAD_SORT_ORDER,
  ACTIVITY_LIST_STATUS_SORT_ORDER,
} from '@corpcal/shared';

type SortableColumn = SQL | AnyColumn;

function buildCaseWhenOrder(
  column: SortableColumn,
  order: readonly string[]
): SQL {
  const whenParts = order.map(
    (name, index) => sql`WHEN ${column} = ${name} THEN ${index}`
  );
  return sql`(CASE ${sql.join(whenParts, sql` `)} ELSE ${order.length} END)`;
}

/** Sort key for activity status `name` column (semantic table order). */
export function activityStatusNameSortOrderSql(
  statusNameColumn: SortableColumn
): SQL {
  return buildCaseWhenOrder(statusNameColumn, ACTIVITY_LIST_STATUS_SORT_ORDER);
}

/** Sort key for look ahead status values (semantic table order). */
export function lookAheadStatusSortOrderSql(
  lookAheadColumn: SortableColumn
): SQL {
  return buildCaseWhenOrder(
    lookAheadColumn,
    ACTIVITY_LIST_LOOK_AHEAD_SORT_ORDER
  );
}
