import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_ACTIVITY_FILTER_STATE } from '@corpcal/shared';
import type { ActivityTablePreferences } from '@/lib/activityTablePreferencesParams';

import { useActivityListReportFilterApplyUndo } from './useActivityListReportFilterApplyUndo';

const mockShowUndoToast = vi.hoisted(() => vi.fn());
const mockDismissUndoToast = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useActivityTableFilterLookups', () => ({
  useActivityTableFilterLookups: () => ({
    filterSummaryContext: {
      categoryOptions: [],
      statusOptions: [],
      tagOptions: [],
      leadTeamOptions: [],
      commsContactOptions: [],
      eventPlannerOptions: [],
      translationOptions: [],
      translationStatusOptions: [],
    },
    statusArchiveIds: {},
  }),
}));

vi.mock(
  '@/lib/activity-list-report-filter-apply-undo',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('@/lib/activity-list-report-filter-apply-undo')
      >();
    return {
      ...actual,
      showActivityListReportFilterApplyUndoToast: mockShowUndoToast,
      dismissActivityListReportFilterApplyUndoToast: mockDismissUndoToast,
      showActivityListReportFilterRevertedToast: vi.fn(),
    };
  }
);

const basePrefs: ActivityTablePreferences = {
  sortKey: 'startDate',
  sortDirection: 'desc',
  pageSize: 10,
  searchKeyword: '',
  filterState: DEFAULT_ACTIVITY_FILTER_STATE,
};

describe('useActivityListReportFilterApplyUndo', () => {
  it('defers apply and undo toast until the report dialog closes', () => {
    const setListPreferences = vi.fn();
    const setPreferencesClosingReport = vi.fn();
    const setActiveSavedFilter = vi.fn();

    const { result, rerender } = renderHook(
      (props: { isReportDialogOpen: boolean }) =>
        useActivityListReportFilterApplyUndo({
          canViewDeleted: false,
          isReportDialogOpen: props.isReportDialogOpen,
          listPreferences: basePrefs,
          activeSavedFilter: null,
          setListPreferences,
          setPreferencesClosingReport,
          setActiveSavedFilter,
        }),
      { initialProps: { isReportDialogOpen: true } }
    );

    act(() => {
      result.current.stageCommitFromReport({
        preferences: {
          filterState: basePrefs.filterState,
          searchKeyword: 'new',
        },
        activeSavedFilter: null,
      });
    });

    expect(setPreferencesClosingReport).not.toHaveBeenCalled();
    expect(mockShowUndoToast).not.toHaveBeenCalled();

    act(() => {
      rerender({ isReportDialogOpen: false });
    });

    expect(setPreferencesClosingReport).toHaveBeenCalledWith({
      filterState: basePrefs.filterState,
      searchKeyword: 'new',
    });
    expect(mockShowUndoToast).toHaveBeenCalled();
  });

  it('invalidates undo when list filters change afterward', () => {
    const setListPreferences = vi.fn();
    const setPreferencesClosingReport = vi.fn();
    const setActiveSavedFilter = vi.fn();

    const { result, rerender } = renderHook(
      (props: {
        listPreferences: ActivityTablePreferences;
        activeSavedFilter: null;
        isReportDialogOpen: boolean;
      }) =>
        useActivityListReportFilterApplyUndo({
          canViewDeleted: false,
          isReportDialogOpen: props.isReportDialogOpen,
          listPreferences: props.listPreferences,
          activeSavedFilter: props.activeSavedFilter,
          setListPreferences,
          setPreferencesClosingReport,
          setActiveSavedFilter,
        }),
      {
        initialProps: {
          listPreferences: basePrefs,
          activeSavedFilter: null,
          isReportDialogOpen: true,
        },
      }
    );

    act(() => {
      result.current.stageCommitFromReport({
        preferences: {
          filterState: basePrefs.filterState,
          searchKeyword: 'new',
        },
        activeSavedFilter: null,
      });
    });

    act(() => {
      rerender({
        listPreferences: { ...basePrefs, searchKeyword: 'new' },
        activeSavedFilter: null,
        isReportDialogOpen: false,
      });
    });

    mockDismissUndoToast.mockClear();

    act(() => {
      rerender({
        listPreferences: { ...basePrefs, searchKeyword: 'user-edit' },
        activeSavedFilter: null,
        isReportDialogOpen: false,
      });
    });

    expect(mockDismissUndoToast).toHaveBeenCalled();
  });
});
