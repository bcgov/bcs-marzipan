import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { PERMISSIONS } from '@corpcal/shared';
import type { ActivityTableActiveSavedFilter } from '@/components/activity/ActivityTable';
import { ActivityListReportDateRangeControl } from '@/components/reports/ActivityListReportDateRangeControl';
import { ActivityListReportFilters } from '@/components/reports/ActivityListReportFilters';
import { ActivityReportPreviewShell } from '@/components/reports/ActivityReportPreviewShell';
import { ApplyReportFilterChangesDialog } from '@/components/reports/ApplyReportFilterChangesDialog';
import { TableContentSummary } from '@/components/table/TableSummaryBar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { useActivityReportPreview } from '@/hooks/useActivityReportPreview';
import { useAuth } from '@/hooks/useAuth';
import { useActivityStatuses } from '@/hooks/useLookups';
import { useSavedFilters } from '@/hooks/useSavedFilters';
import {
  buildActivityListEffectiveScope,
  type ActivityListScopeInput,
} from '@/lib/activity-list-effective-scope';
import {
  buildReportDialogCommitPayload,
  isReportDialogDirty,
  type ReportDialogCommitPayload,
} from '@/lib/activity-list-report-dialog-state';
import {
  applyReportDefaultDateRangeIfUnbounded,
  snapshotPreferencesForReportDialog,
  type ActivityListReportName,
} from '@/lib/activity-list-report-params';
import {
  loadActivityListReportDialogUi,
  saveActivityListReportDialogUi,
} from '@/lib/activityListReportDialogUi';
import type { ActivityTablePreferences } from '@/lib/activityTablePreferencesParams';
import {
  DIALOG_TITLE_CHROME_RESET_CLASS,
  PAGE_PRIMARY_TITLE_CLASS,
  PAGE_TITLE_ADDON_ROW_CLASS,
} from '@/lib/pageTitleChrome';
import { cn } from '@/lib/utils';

export interface ActivityListReportDialogProps {
  reportName: ActivityListReportName;
  displayTitle: string;
  listPreferences: ActivityTablePreferences;
  openActiveSavedFilter: ActivityTableActiveSavedFilter | null;
  scopeInput: ActivityListScopeInput;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCommit: (payload: ReportDialogCommitPayload) => void;
}

export function ActivityListReportDialog({
  reportName,
  displayTitle,
  listPreferences,
  openActiveSavedFilter,
  scopeInput,
  open,
  onOpenChange,
  onCommit,
}: ActivityListReportDialogProps) {
  const { hasPermission } = useAuth();
  const canViewDeleted = hasPermission(PERMISSIONS.ACTIVITIES.VIEW_DELETED);
  const savedFiltersHook = useSavedFilters();

  const [ephemeralPreferences, setEphemeralPreferences] =
    useState<ActivityTablePreferences>(() =>
      snapshotPreferencesForReportDialog(listPreferences, reportName)
    );
  const [modalActiveSavedFilter, setModalActiveSavedFilter] =
    useState<ActivityTableActiveSavedFilter | null>(openActiveSavedFilter);
  const [filtersExpanded, setFiltersExpanded] = useState(
    () => loadActivityListReportDialogUi().filtersExpanded
  );
  const [applyChangesDialogOpen, setApplyChangesDialogOpen] = useState(false);

  const openBaselineRef = useRef(listPreferences);
  const openActiveSavedFilterRef = useRef(openActiveSavedFilter);
  const dateTouchedInTitleRef = useRef(false);

  const listPreferencesRef = useRef(listPreferences);
  listPreferencesRef.current = listPreferences;

  useEffect(() => {
    if (!open) return;
    openBaselineRef.current = structuredClone(listPreferencesRef.current);
    openActiveSavedFilterRef.current = openActiveSavedFilter;
    dateTouchedInTitleRef.current = false;
    setModalActiveSavedFilter(openActiveSavedFilter);
    setFiltersExpanded(loadActivityListReportDialogUi().filtersExpanded);
    setEphemeralPreferences(
      snapshotPreferencesForReportDialog(listPreferencesRef.current, reportName)
    );
  }, [open, reportName, openActiveSavedFilter]);

  const handleFiltersExpandedChange = useCallback((expanded: boolean) => {
    setFiltersExpanded(expanded);
    saveActivityListReportDialogUi({ filtersExpanded: expanded });
  }, []);

  const { data: activityStatusesForFilter = [] } = useActivityStatuses();
  const statusArchiveIds = useMemo(() => {
    const completed = activityStatusesForFilter.find(
      (s) => s.name === 'completed'
    );
    const deleted = activityStatusesForFilter.find((s) => s.name === 'deleted');
    return {
      completedStatusId: completed?.id,
      deletedStatusId: deleted?.id,
    };
  }, [activityStatusesForFilter]);

  const effectiveScope = useMemo(
    () =>
      buildActivityListEffectiveScope({
        ...scopeInput,
        statusArchiveIds: scopeInput.statusArchiveIds ?? statusArchiveIds,
        preferences: ephemeralPreferences,
      }),
    [scopeInput, statusArchiveIds, ephemeralPreferences]
  );

  const preview = useActivityReportPreview({
    reportName,
    preferences: ephemeralPreferences,
    setPreferencesState: setEphemeralPreferences,
    canViewDeleted,
    statusArchiveIds,
    reportFetchParams: effectiveScope.reportFetchParams,
    reportFetchParamsKey: effectiveScope.reportFetchParamsKey,
    reportFetchEnabled: effectiveScope.reportAvailability === 'allowed',
  });

  const appliedSavedFilterName = useMemo(() => {
    if (modalActiveSavedFilter == null) return null;
    const fromList = savedFiltersHook.savedFilters.find(
      (f) => f.id === modalActiveSavedFilter.id
    );
    return fromList?.name ?? modalActiveSavedFilter.name;
  }, [modalActiveSavedFilter, savedFiltersHook.savedFilters]);

  const handleApplySavedFilter = useCallback(
    (
      filterState: typeof ephemeralPreferences.filterState,
      searchKeyword: string,
      appliedFrom: { id: number; name: string }
    ) => {
      setModalActiveSavedFilter(appliedFrom);
      setEphemeralPreferences((prev) => ({
        ...prev,
        filterState: applyReportDefaultDateRangeIfUnbounded(
          filterState,
          reportName
        ),
        searchKeyword,
      }));
    },
    [reportName]
  );

  const handleClearActiveSavedFilter = useCallback(() => {
    setModalActiveSavedFilter(null);
  }, []);

  const commitPayload = useCallback(
    () =>
      buildReportDialogCommitPayload({
        openListPreferences: openBaselineRef.current,
        ephemeralPreferences,
        dateTouchedInTitle: dateTouchedInTitleRef.current,
        openActiveSavedFilter: openActiveSavedFilterRef.current,
        activeSavedFilter: modalActiveSavedFilter,
      }),
    [ephemeralPreferences, modalActiveSavedFilter]
  );

  const dirty = useMemo(
    () =>
      isReportDialogDirty({
        openListPreferences: openBaselineRef.current,
        openActiveSavedFilter: openActiveSavedFilterRef.current,
        dateTouchedInTitle: dateTouchedInTitleRef.current,
        ephemeralPreferences,
        activeSavedFilter: modalActiveSavedFilter,
      }),
    [ephemeralPreferences, modalActiveSavedFilter]
  );

  const finalizeClose = useCallback(() => {
    setApplyChangesDialogOpen(false);
    onOpenChange(false);
  }, [onOpenChange]);

  const handleDialogOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        onOpenChange(true);
        return;
      }
      if (!dirty) {
        finalizeClose();
        return;
      }
      setApplyChangesDialogOpen(true);
    },
    [dirty, finalizeClose, onOpenChange]
  );

  const handleApplyChanges = useCallback(() => {
    onCommit(commitPayload());
    toast.success('Filters applied to the activity list');
    finalizeClose();
  }, [commitPayload, finalizeClose, onCommit]);

  const handleDiscardChanges = useCallback(() => {
    finalizeClose();
  }, [finalizeClose]);

  const showDayRangeTabs =
    reportName === 'thirty-sixty-ninety' ||
    reportName === 'planning' ||
    reportName === 'custom';

  return (
    <>
      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
        <DialogContent className="flex h-[calc(100dvh-6rem)] max-h-[calc(100dvh-6rem)] w-[calc(100vw-6rem)] max-w-[calc(100vw-6rem)] flex-col gap-0 overflow-hidden p-0 sm:rounded-lg">
          <div className="border-border flex shrink-0 flex-col gap-2 border-b px-4 pt-4 pr-14 pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className={PAGE_TITLE_ADDON_ROW_CLASS}>
                <DialogTitle
                  className={cn(
                    PAGE_PRIMARY_TITLE_CLASS,
                    DIALOG_TITLE_CHROME_RESET_CLASS
                  )}
                >
                  {displayTitle}
                </DialogTitle>
                {showDayRangeTabs ? (
                  <ActivityListReportDateRangeControl
                    dateRange={ephemeralPreferences.filterState.dateRange}
                    onDateRangeChange={(dateRange) => {
                      dateTouchedInTitleRef.current = true;
                      preview.setPreferences({
                        filterState: {
                          ...ephemeralPreferences.filterState,
                          dateRange,
                        },
                      });
                    }}
                  />
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {reportName === 'custom' ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => preview.setIsEditModalOpen(true)}
                  >
                    Customize
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  disabled={
                    !preview.displayData ||
                    !preview.isFresh ||
                    preview.isExporting
                  }
                  className="gap-2"
                  onClick={() =>
                    void preview.runExport(preview.exportConfig.format)
                  }
                >
                  <Download className="h-4 w-4" />
                  {preview.isExporting
                    ? 'Exporting...'
                    : preview.exportConfig.label}
                </Button>
              </div>
            </div>

            <DialogDescription className="sr-only">
              Report preview filtered from the activity list
            </DialogDescription>

            <ActivityListReportFilters
              reportName={reportName}
              canViewDeleted={canViewDeleted}
              filtersExpanded={filtersExpanded}
              onFiltersExpandedChange={handleFiltersExpandedChange}
              filterState={ephemeralPreferences.filterState}
              onFilterStateChange={(filterState) => {
                handleClearActiveSavedFilter();
                setEphemeralPreferences((prev) => ({
                  ...prev,
                  filterState: applyReportDefaultDateRangeIfUnbounded(
                    filterState,
                    reportName
                  ),
                }));
              }}
              searchKeyword={ephemeralPreferences.searchKeyword}
              onSearchKeywordChange={(searchKeyword) => {
                handleClearActiveSavedFilter();
                setEphemeralPreferences((prev) => ({ ...prev, searchKeyword }));
              }}
              onClearActiveSavedFilter={handleClearActiveSavedFilter}
              savedFilters={savedFiltersHook}
              onApplySavedFilter={handleApplySavedFilter}
              activeSavedFilterId={modalActiveSavedFilter?.id ?? null}
              appliedSavedFilterName={appliedSavedFilterName}
              tabContextLines={effectiveScope.tabContextLines}
              summaryTrailing={
                <TableContentSummary
                  count={preview.displayActivityCount}
                  singularLabel="activity"
                  pluralLabel="activities"
                />
              }
            />
          </div>

          <ActivityReportPreviewShell
            reportName={reportName}
            preview={preview}
            layout="dialog"
          />
        </DialogContent>
      </Dialog>

      <ApplyReportFilterChangesDialog
        open={applyChangesDialogOpen}
        onOpenChange={setApplyChangesDialogOpen}
        onApply={handleApplyChanges}
        onDiscard={handleDiscardChanges}
      />
    </>
  );
}
