import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_ACTIVITY_FILTER_STATE } from '@corpcal/shared';
import type { ActivityTablePreferences } from '@/lib/activityTablePreferencesParams';

import {
  ACTIVITY_LIST_REPORT_FILTER_APPLY_TOAST_ID,
  buildActivityListReportFilterUndoSnapshot,
  formatActivityListReportFilterApplyToastDescription,
  showActivityListReportFilterApplyUndoToast,
} from './activity-list-report-filter-apply-undo';
import { TOAST_DURATION_MS } from './toast-durations';

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  dismiss: vi.fn(),
  info: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: mockToast,
}));

const baseListPrefs: ActivityTablePreferences = {
  sortKey: 'startDate',
  sortDirection: 'desc',
  pageSize: 10,
  searchKeyword: 'before',
  filterState: DEFAULT_ACTIVITY_FILTER_STATE,
};

describe('buildActivityListReportFilterUndoSnapshot', () => {
  it('captures list filter state before apply', () => {
    const snapshot = buildActivityListReportFilterUndoSnapshot({
      listPreferences: baseListPrefs,
      activeSavedFilter: { id: 2, name: 'Mine' },
    });
    expect(snapshot.preferences.searchKeyword).toBe('before');
    expect(snapshot.activeSavedFilter).toEqual({ id: 2, name: 'Mine' });
    expect(snapshot.preferences.filterState).not.toBe(
      baseListPrefs.filterState
    );
  });
});

describe('formatActivityListReportFilterApplyToastDescription', () => {
  it('prefers detail lines', () => {
    expect(
      formatActivityListReportFilterApplyToastDescription({
        appliedFilterTypeLabels: ['Category'],
        filterDetailLines: [{ label: 'Keyword', value: 'parade' }],
      })
    ).toBe('Keyword: parade');
  });

  it('falls back to type labels', () => {
    expect(
      formatActivityListReportFilterApplyToastDescription({
        appliedFilterTypeLabels: ['Category', 'Status'],
        filterDetailLines: [],
      })
    ).toBe('Category, Status');
  });
});

describe('showActivityListReportFilterApplyUndoToast', () => {
  it('uses stable id, actionable duration, and undo action', () => {
    const onUndo = vi.fn();
    showActivityListReportFilterApplyUndoToast({
      description: 'Keyword: test',
      onUndo,
    });

    expect(mockToast.success).toHaveBeenCalledWith(
      'Filters applied to the activity list',
      expect.objectContaining({
        id: ACTIVITY_LIST_REPORT_FILTER_APPLY_TOAST_ID,
        description: 'Keyword: test',
        duration: TOAST_DURATION_MS.actionable,
        action: expect.objectContaining({ label: 'Undo' }),
      })
    );

    const options = mockToast.success.mock.calls[0]?.[1] as {
      action: { onClick: () => void };
    };
    options.action.onClick();
    expect(onUndo).toHaveBeenCalled();
  });
});
