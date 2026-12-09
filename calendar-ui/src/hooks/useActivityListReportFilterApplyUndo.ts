import { useCallback, useEffect, useRef } from 'react';

import type { ActivityTableActiveSavedFilter } from '@/components/activity/ActivityTable';
import { useActivityTableFilterLookups } from '@/hooks/useActivityTableFilterLookups';
import {
  buildActivityListReportFilterSummary,
  type ReportDialogCommitPayload,
} from '@/lib/activity-list-report-dialog-state';
import {
  buildActivityListReportFilterUndoSnapshot,
  dismissActivityListReportFilterApplyUndoToast,
  formatActivityListReportFilterApplyToastDescription,
  showActivityListReportFilterApplyUndoToast,
  showActivityListReportFilterRevertedToast,
} from '@/lib/activity-list-report-filter-apply-undo';
import type { ActivityTablePreferences } from '@/lib/activityTablePreferencesParams';

type StagedReportFilterCommit = {
  commitId: number;
  payload: ReportDialogCommitPayload;
  description?: string;
  snapshot: ReturnType<typeof buildActivityListReportFilterUndoSnapshot>;
};

export function useActivityListReportFilterApplyUndo(options: {
  canViewDeleted: boolean;
  isReportDialogOpen: boolean;
  listPreferences: ActivityTablePreferences;
  activeSavedFilter: ActivityTableActiveSavedFilter | null;
  setListPreferences: (partial: Partial<ActivityTablePreferences>) => void;
  setPreferencesClosingReport: (
    partial: Pick<ActivityTablePreferences, 'filterState' | 'searchKeyword'>
  ) => void;
  setActiveSavedFilter: (value: ActivityTableActiveSavedFilter | null) => void;
}) {
  const {
    canViewDeleted,
    isReportDialogOpen,
    listPreferences,
    activeSavedFilter,
    setListPreferences,
    setPreferencesClosingReport,
    setActiveSavedFilter,
  } = options;

  const { filterSummaryContext, statusArchiveIds } =
    useActivityTableFilterLookups(canViewDeleted);

  const listPreferencesRef = useRef(listPreferences);
  listPreferencesRef.current = listPreferences;
  const activeSavedFilterRef = useRef(activeSavedFilter);
  activeSavedFilterRef.current = activeSavedFilter;

  const pendingUndoCommitIdRef = useRef<number | null>(null);
  const undoCommitSeqRef = useRef(0);
  const skipInvalidationRef = useRef(false);
  const stagedCommitRef = useRef<StagedReportFilterCommit | null>(null);
  const wasReportDialogOpenRef = useRef(isReportDialogOpen);

  /** Stages filter apply + undo; does not touch list state until the report URL is closed. */
  const stageCommitFromReport = useCallback(
    (payload: ReportDialogCommitPayload) => {
      const snapshot = buildActivityListReportFilterUndoSnapshot({
        listPreferences: listPreferencesRef.current,
        activeSavedFilter: activeSavedFilterRef.current,
      });
      const commitId = ++undoCommitSeqRef.current;

      const summary = buildActivityListReportFilterSummary({
        filterState: payload.preferences.filterState,
        searchKeyword: payload.preferences.searchKeyword,
        filterSummaryContext,
        statusArchiveIds,
      });

      stagedCommitRef.current = {
        commitId,
        payload,
        description:
          formatActivityListReportFilterApplyToastDescription(summary),
        snapshot,
      };
    },
    [filterSummaryContext, statusArchiveIds]
  );

  useEffect(() => {
    const wasOpen = wasReportDialogOpenRef.current;
    wasReportDialogOpenRef.current = isReportDialogOpen;

    if (isReportDialogOpen || wasOpen === isReportDialogOpen) return;

    const staged = stagedCommitRef.current;
    if (staged == null) return;

    stagedCommitRef.current = null;
    const { commitId, payload, description, snapshot } = staged;
    pendingUndoCommitIdRef.current = commitId;

    skipInvalidationRef.current = true;
    setActiveSavedFilter(payload.activeSavedFilter);
    setPreferencesClosingReport({
      filterState: payload.preferences.filterState,
      searchKeyword: payload.preferences.searchKeyword,
    });

    showActivityListReportFilterApplyUndoToast({
      description,
      onUndo: () => {
        if (pendingUndoCommitIdRef.current !== commitId) return;

        pendingUndoCommitIdRef.current = null;
        dismissActivityListReportFilterApplyUndoToast();
        skipInvalidationRef.current = true;
        setActiveSavedFilter(snapshot.activeSavedFilter);
        setListPreferences(snapshot.preferences);
        showActivityListReportFilterRevertedToast();
      },
    });
  }, [
    isReportDialogOpen,
    setActiveSavedFilter,
    setListPreferences,
    setPreferencesClosingReport,
  ]);

  useEffect(() => {
    if (skipInvalidationRef.current) {
      skipInvalidationRef.current = false;
      return;
    }
    if (pendingUndoCommitIdRef.current == null) return;

    pendingUndoCommitIdRef.current = null;
    stagedCommitRef.current = null;
    dismissActivityListReportFilterApplyUndoToast();
  }, [listPreferences, activeSavedFilter]);

  return { stageCommitFromReport };
}
