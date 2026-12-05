import { toast } from 'sonner';

import type { ActivityTableActiveSavedFilter } from '@/components/activity/ActivityTable';
import type { TableSummaryFilterDetailLine } from '@/components/table/TableSummaryBar';
import type { ActivityTablePreferences } from '@/lib/activityTablePreferencesParams';
import { TOAST_DURATION_MS } from '@/lib/toast-durations';

export const ACTIVITY_LIST_REPORT_FILTER_APPLY_TOAST_ID =
  'activity-list-report-filters-applied';

export type ActivityListReportFilterUndoSnapshot = {
  preferences: Pick<ActivityTablePreferences, 'filterState' | 'searchKeyword'>;
  activeSavedFilter: ActivityTableActiveSavedFilter | null;
};

export function buildActivityListReportFilterUndoSnapshot(input: {
  listPreferences: ActivityTablePreferences;
  activeSavedFilter: ActivityTableActiveSavedFilter | null;
}): ActivityListReportFilterUndoSnapshot {
  return {
    preferences: {
      filterState: structuredClone(input.listPreferences.filterState),
      searchKeyword: input.listPreferences.searchKeyword,
    },
    activeSavedFilter: input.activeSavedFilter,
  };
}

export function formatActivityListReportFilterApplyToastDescription(summary: {
  appliedFilterTypeLabels: string[];
  filterDetailLines: TableSummaryFilterDetailLine[];
}): string | undefined {
  if (summary.filterDetailLines.length > 0) {
    return summary.filterDetailLines
      .slice(0, 3)
      .map((line) => `${line.label}: ${line.value}`)
      .join(' · ');
  }
  if (summary.appliedFilterTypeLabels.length > 0) {
    return summary.appliedFilterTypeLabels.join(', ');
  }
  return undefined;
}

export function showActivityListReportFilterApplyUndoToast(options: {
  description?: string;
  onUndo: () => void;
}): void {
  toast.success('Filters applied to the activity list', {
    id: ACTIVITY_LIST_REPORT_FILTER_APPLY_TOAST_ID,
    description: options.description,
    duration: TOAST_DURATION_MS.actionable,
    action: {
      label: 'Undo',
      onClick: options.onUndo,
    },
  });
}

export function dismissActivityListReportFilterApplyUndoToast(): void {
  toast.dismiss(ACTIVITY_LIST_REPORT_FILTER_APPLY_TOAST_ID);
}

export function showActivityListReportFilterRevertedToast(): void {
  toast.info('Filter changes reverted', {
    duration: TOAST_DURATION_MS.info,
  });
}
