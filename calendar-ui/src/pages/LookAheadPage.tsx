import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';

import { activityFilterStateToQueryParams, PERMISSIONS } from '@corpcal/shared';
import type { LookAheadCuratedPresetId } from '@corpcal/shared/reports/look-ahead';
import { LOOK_AHEAD_LARGE_RANGE_WARNING_DAYS } from '@corpcal/shared/reports/reportDateRange';
import { reportPrintSheetLayoutWidthPx } from '@corpcal/shared/reports/reportPrintHtml';
import { fetchLookAheadFamilyReportData } from '@/api/reportsApi';
import { PageHeader } from '@/components/layout';
import { LookAheadCuratedFilters } from '@/components/look-ahead/LookAheadCuratedFilters';
import { LookAheadDateRangeControl } from '@/components/look-ahead/LookAheadDateRangeControl';
import { LookAheadSectionToc } from '@/components/look-ahead/LookAheadSectionToc';
import { PrintReportPreview } from '@/components/reports/PrintReportPreview';
import { ReportLargeRangeWarning } from '@/components/reports/ReportLargeRangeWarning';
import { ReportPrintWidthToggle } from '@/components/reports/ReportPrintWidthToggle';
import {
  ActivityConnectionStatusAlert,
  StatusMessage,
} from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useAuth } from '@/hooks/useAuth';
import { useAutoHideHeader } from '@/hooks/useAutoHideHeader';
import { useLiveSyncConnectionAlert } from '@/hooks/useLiveSyncConnectionAlert';
import { useLookAheadPagePreferences } from '@/hooks/useLookAheadPagePreferences';
import { useLookAheadSavedFilters } from '@/hooks/useLookAheadSavedFilters';
import { useActivityStatuses } from '@/hooks/useLookups';
import { useReportDataFreshness } from '@/hooks/useReportDataFreshness';
import {
  LOOK_AHEAD_PRINT_WIDTH_TOGGLE_VISIBLE,
  useReportPreviewSheetWidth,
} from '@/hooks/useReportPreviewSheetWidth';
import analytics from '@/lib/analytics';
import { deriveReportRangeWarnings } from '@/lib/deriveReportRangeWarnings';
import { showErrorToast } from '@/lib/error-toast';
import { clearLookAheadCuratedFilters } from '@/lib/lookAheadPagePreferences';
import { countReportActivities } from '@/lib/report-data-utils';
import { handleReportExport } from '@/lib/report-export';
import {
  resolveReportQueryDateRange,
  stableSerializeReportQueryParams,
} from '@/lib/report-query-params';
import { reportQueryKeys } from '@/lib/reportQueryKeys';
import { cn } from '@/lib/utils';

export function LookAheadPage() {
  const { hasPermission } = useAuth();
  const canExec = hasPermission(PERMISSIONS.LOOK_AHEAD.EXEC_VIEW);
  const canUsePublishedRange = hasPermission(
    PERMISSIONS.REPORTS.PUBLISHED_LOOK_AHEAD_RANGE
  );
  const canExportLookAhead = hasPermission(
    PERMISSIONS.REPORTS.LOOK_AHEAD_EXPORT
  );
  const headerVisible = useAutoHideHeader();
  const liveSyncConnectionAlert = useLiveSyncConnectionAlert();
  const stickyChromeRef = useRef<HTMLDivElement>(null);
  const [stickyChromeHeightPx, setStickyChromeHeightPx] = useState(0);
  const [isExporting, setIsExporting] = useState(false);

  const { preferences, setPreferences } = useLookAheadPagePreferences({
    canExec,
    canUsePublishedRange,
  });

  const savedFilters = useLookAheadSavedFilters({
    canViewDeleted: false,
    setPreferences,
  });

  useLayoutEffect(() => {
    const el = stickyChromeRef.current;
    if (!el) return;
    const syncHeight = () => setStickyChromeHeightPx(el.offsetHeight);
    syncHeight();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(syncHeight)
        : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [preferences.filtersExpanded, headerVisible]);

  const sectionScrollMarginPx = stickyChromeHeightPx + 8;

  const activeReport = preferences.execMode && canExec ? 'exec' : 'look-ahead';

  const { previewSheetWidthMode, setPreviewSheetWidthMode } =
    useReportPreviewSheetWidth();

  const lookAheadPrintPreviewRootStyle = useMemo((): CSSProperties => {
    if (previewSheetWidthMode === 'full') {
      return { '--corpcal-print-root-max-width': 'none' } as CSSProperties;
    }
    return { minWidth: reportPrintSheetLayoutWidthPx(activeReport) };
  }, [activeReport, previewSheetWidthMode]);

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

  const searchTrimmed = preferences.searchKeyword.trim();

  const reportFetchParams = useMemo(() => {
    const params = activityFilterStateToQueryParams(
      { filterState: preferences.filterState },
      statusArchiveIds,
      false
    );
    if (searchTrimmed) {
      params.search = searchTrimmed;
    }
    return params;
  }, [preferences.filterState, statusArchiveIds, searchTrimmed]);

  const reportFetchParamsKey = useMemo(
    () => stableSerializeReportQueryParams(reportFetchParams),
    [reportFetchParams]
  );

  const {
    data: familyData,
    isLoading,
    isFetching,
    isPlaceholderData,
    error,
    dataUpdatedAt,
  } = useQuery({
    queryKey: reportQueryKeys.lookAheadFamily(reportFetchParamsKey),
    queryFn: () => fetchLookAheadFamilyReportData(reportFetchParams),
    placeholderData: (previousData) => previousData,
  });

  const displayData = useMemo(() => {
    if (!familyData) return undefined;
    if (preferences.execMode && canExec && familyData.exec) {
      return familyData.exec;
    }
    return familyData.lookAhead;
  }, [familyData, preferences.execMode, canExec]);

  const { isFresh, isWrongReport, isPreviewLoading } = useReportDataFreshness({
    activeReport,
    displayData,
    isPlaceholderData,
    isLoading,
    hasData: !!displayData,
  });

  const resolvedReportDateRange = useMemo(
    () => resolveReportQueryDateRange('look-ahead', preferences.filterState),
    [preferences.filterState]
  );

  const { showLargeRangeWarning, wasDateRangeClamped } = useMemo(
    () =>
      deriveReportRangeWarnings({
        resolvedReportDateRange,
        dataMeta: displayData?.meta,
        isPlaceholderData,
        largeRangeWarningDays: LOOK_AHEAD_LARGE_RANGE_WARNING_DAYS,
      }),
    [resolvedReportDateRange, displayData?.meta, isPlaceholderData]
  );

  useEffect(() => {
    if (!displayData?.meta?.wasClamped || !isFresh) return;
    const { start, end } = displayData.meta.resolvedDateRange;
    setPreferences((prev) => {
      const dr = prev.filterState.dateRange;
      if (dr.startDate === start && dr.endDate === end) {
        return prev;
      }
      return {
        ...prev,
        activeCuratedPreset: null,
        filterState: {
          ...prev.filterState,
          dateRange: {
            ...dr,
            startDate: start,
            endDate: end,
            noStartDate: false,
            noEndDate: false,
          },
        },
      };
    });
  }, [displayData, isFresh, setPreferences]);

  const setPartialPreferences = useCallback(
    (partial: Parameters<typeof setPreferences>[0]) => {
      if (typeof partial === 'function') {
        setPreferences(partial);
        return;
      }
      setPreferences(partial);
    },
    [setPreferences]
  );

  const handleDateRangeChange = useCallback(
    (
      dateRange: (typeof preferences)['filterState']['dateRange'],
      activePreset: LookAheadCuratedPresetId | null
    ) => {
      setPreferences((prev) => ({
        ...prev,
        activeCuratedPreset: activePreset,
        filterState: {
          ...prev.filterState,
          dateRange,
        },
      }));
    },
    [setPreferences]
  );

  const handlePresetApplied = useCallback(
    (preset: LookAheadCuratedPresetId | 'custom') => {
      analytics.trackLookAheadCuratedEvent({
        event: 'date_preset',
        report_name: activeReport,
        date_preset: preset,
      });
    },
    [activeReport]
  );

  const handleResetCuratedFilters = useCallback(() => {
    setPreferences((prev) => clearLookAheadCuratedFilters(prev));
  }, [setPreferences]);

  const handleExecToggle = useCallback(
    (checked: boolean) => {
      setPartialPreferences({ execMode: checked });
      analytics.trackLookAheadCuratedEvent({
        event: 'exec_toggle',
        report_name: checked && canExec ? 'exec' : 'look-ahead',
      });
    },
    [canExec, setPartialPreferences]
  );

  const runExport = useCallback(async () => {
    if (!displayData) return;
    const startedAt = performance.now();
    const rows = countReportActivities(displayData);
    analytics.trackReportExportStarted({
      report_name: activeReport,
      export_type: 'pdf',
      rows_count: rows,
      active_filter_count: 0,
      search_present: searchTrimmed.length > 0,
    });
    setIsExporting(true);
    try {
      await handleReportExport({
        reportType: activeReport,
        format: 'pdf',
        data: displayData,
        queryParams: reportFetchParams,
      });
      analytics.trackReportExportCompleted({
        report_name: activeReport,
        export_type: 'pdf',
        status: 'success',
        duration_ms: Math.max(0, Math.round(performance.now() - startedAt)),
      });
    } catch (err) {
      analytics.trackReportExportCompleted({
        report_name: activeReport,
        export_type: 'pdf',
        status: 'failure',
        duration_ms: Math.max(0, Math.round(performance.now() - startedAt)),
        error_category: err instanceof Error ? err.name : 'unknown',
      });
      showErrorToast(err, 'Failed to export PDF. Please try again.');
    } finally {
      setIsExporting(false);
    }
  }, [activeReport, displayData, reportFetchParams, searchTrimmed]);

  if (error) {
    return (
      <StatusMessage
        title="Error loading Look Ahead"
        message={
          error instanceof Error ? error.message : 'Failed to load report data'
        }
        variant="error"
      />
    );
  }

  const exportDisabled =
    !displayData ||
    !isFresh ||
    isWrongReport ||
    isExporting ||
    isPreviewLoading;

  return (
    <div className="flex min-h-0 flex-col pb-12">
      <ActivityConnectionStatusAlert display={liveSyncConnectionAlert} />

      <div
        ref={stickyChromeRef}
        className={cn(
          'bg-background border-border sticky top-0 z-30 overflow-hidden border-b transition-[max-height] duration-200 ease-in-out motion-reduce:transition-none',
          headerVisible
            ? 'max-h-[48rem] pb-1'
            : 'max-h-0 border-transparent pb-0'
        )}
      >
        <PageHeader
          title="Look Ahead"
          titleAddon={
            <LookAheadDateRangeControl
              dateRange={preferences.filterState.dateRange}
              activePreset={preferences.activeCuratedPreset}
              onDateRangeChange={handleDateRangeChange}
              onPresetApplied={handlePresetApplied}
            />
          }
          action={
            canExportLookAhead ? (
              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={exportDisabled}
                onClick={() => void runExport()}
              >
                <Download className="mr-2 h-4 w-4" />
                {isExporting ? 'Exporting…' : 'Export PDF'}
              </Button>
            ) : undefined
          }
          className="mb-3"
        />

        {showLargeRangeWarning || wasDateRangeClamped ? (
          <div className="mb-2 px-2 md:px-4">
            <ReportLargeRangeWarning
              showLargeRangeWarning={showLargeRangeWarning}
              wasClamped={wasDateRangeClamped}
            />
          </div>
        ) : null}

        <LookAheadCuratedFilters
          expanded={preferences.filtersExpanded}
          onExpandedChange={(filtersExpanded) =>
            setPartialPreferences({ filtersExpanded })
          }
          searchKeyword={preferences.searchKeyword}
          onSearchKeywordChange={(searchKeyword) =>
            setPartialPreferences({ searchKeyword })
          }
          filterState={preferences.filterState}
          onFilterStateChange={(filterState) =>
            setPartialPreferences({ filterState })
          }
          onResetCuratedFilters={handleResetCuratedFilters}
          savedFilters={savedFilters.savedFiltersHook}
          onApplySavedFilter={savedFilters.handleApplySavedFilter}
          activeSavedFilterId={savedFilters.activeSavedFilter?.id ?? null}
          parseSavedFilterForDraft={savedFilters.parseSavedFilterForDraft}
          appliedSavedFilterName={savedFilters.activeSavedFilter?.name ?? null}
          trailingContent={
            LOOK_AHEAD_PRINT_WIDTH_TOGGLE_VISIBLE ? (
              <ReportPrintWidthToggle
                mode={previewSheetWidthMode}
                onModeChange={setPreviewSheetWidthMode}
              />
            ) : null
          }
          summaryTrailing={
            dataUpdatedAt || canExec ? (
              <>
                {dataUpdatedAt ? (
                  <span className="text-muted-foreground text-xs">
                    Refreshed at{' '}
                    {new Date(dataUpdatedAt).toLocaleTimeString(undefined, {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                ) : null}
                {canExec ? (
                  <div className="flex items-center gap-2">
                    <Switch
                      id="look-ahead-exec-detail"
                      checked={preferences.execMode}
                      onCheckedChange={handleExecToggle}
                      aria-label="Exec view"
                    />
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Label
                          htmlFor="look-ahead-exec-detail"
                          className="text-sm"
                        >
                          Exec view
                        </Label>
                      </TooltipTrigger>
                      <TooltipContent>
                        Exec view shows full summary details
                      </TooltipContent>
                    </Tooltip>
                  </div>
                ) : null}
              </>
            ) : undefined
          }
        />
      </div>

      <div
        className="flex min-w-0 items-start gap-6 lg:gap-8"
        style={
          {
            '--look-ahead-toc-sticky-offset':
              stickyChromeHeightPx > 0
                ? `${sectionScrollMarginPx}px`
                : undefined,
          } as CSSProperties
        }
      >
        <LookAheadSectionToc
          displayData={displayData ?? undefined}
          isLoading={isPreviewLoading}
          isFresh={isFresh && !isWrongReport}
          sectionScrollMarginPx={sectionScrollMarginPx}
        />

        <div
          className={cn(
            'min-w-0 flex-1',
            isFetching && !isPreviewLoading && 'opacity-[0.98]'
          )}
        >
          {isPreviewLoading ? (
            <p className="text-muted-foreground py-12 text-center">
              Loading report…
            </p>
          ) : displayData ? (
            <div
              className={cn(
                'report-print-preview-root px-2 pb-8 md:px-4',
                previewSheetWidthMode === 'full' && 'min-w-0'
              )}
              style={lookAheadPrintPreviewRootStyle}
            >
              <PrintReportPreview
                reportTypeName={activeReport}
                data={displayData}
                sectionAnchorIds
              />
            </div>
          ) : (
            <p className="text-muted-foreground py-12 text-center">
              No activities in the selected range.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
