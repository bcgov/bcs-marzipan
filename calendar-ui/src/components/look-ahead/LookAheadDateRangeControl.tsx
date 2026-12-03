import { ChevronDown, TriangleAlert } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  formatCalendarDateReleasePreview,
  isCalendarDateString,
  PERMISSIONS,
  type CalendarDateString,
  type DateRangeValue,
} from '@corpcal/shared';
import {
  DEFAULT_LOOK_AHEAD_CURATED_PRESET,
  LOOK_AHEAD_CURATED_PRESET_META,
  lookAheadCuratedPresetFromRange,
  lookAheadCuratedPresetRange,
  pacificCalendarDateFromInstant,
  type LookAheadCuratedPresetId,
} from '@corpcal/shared/reports/look-ahead';
import { ScheduledDateRangePopoverPanel } from '@/components/activity/ActivityTable/ScheduledDateRangeFields';
import { getReportRangeWarningMessage } from '@/components/reports/ReportLargeRangeWarning';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

const PACIFIC_DATE_CHECK_MS = 60_000;

function formatLookAheadBoundRange(
  startDate: string,
  endDate: string,
  anchor: Date
): string {
  if (!isCalendarDateString(startDate) || !isCalendarDateString(endDate)) {
    return '';
  }
  const options = { referenceInstant: anchor };
  const formatBound = (date: CalendarDateString) =>
    formatCalendarDateReleasePreview(date, options);
  if (startDate === endDate) return formatBound(startDate);
  return `${formatBound(startDate)} – ${formatBound(endDate)}`;
}

export interface LookAheadDateRangeControlProps {
  dateRange: DateRangeValue;
  activePreset: LookAheadCuratedPresetId | null;
  onDateRangeChange: (
    dateRange: DateRangeValue,
    activePreset: LookAheadCuratedPresetId | null
  ) => void;
  onPresetApplied?: (preset: LookAheadCuratedPresetId | 'custom') => void;
  showLargeRangeWarning?: boolean;
  wasDateRangeClamped?: boolean;
  className?: string;
}

export function LookAheadDateRangeControl({
  dateRange,
  activePreset,
  onDateRangeChange,
  onPresetApplied,
  showLargeRangeWarning = false,
  wasDateRangeClamped = false,
  className,
}: LookAheadDateRangeControlProps) {
  const rangeWarningDescId = useId();
  const { hasPermission } = useAuth();
  const canUsePublishedRange = hasPermission(
    PERMISSIONS.REPORTS.PUBLISHED_LOOK_AHEAD_RANGE
  );
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [clockTick, setClockTick] = useState(() => Date.now());
  const anchor = useMemo(() => new Date(clockTick), [clockTick]);
  const pacificToday = useMemo(
    () => pacificCalendarDateFromInstant(anchor),
    [anchor]
  );
  const prevPacificTodayRef = useRef(pacificToday);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockTick(Date.now());
    }, PACIFIC_DATE_CHECK_MS);
    return () => window.clearInterval(id);
  }, []);

  const applyPreset = useCallback(
    (preset: LookAheadCuratedPresetId) => {
      const range = lookAheadCuratedPresetRange(preset, anchor);
      onDateRangeChange(
        {
          startDate: range.start,
          endDate: range.end,
          noStartDate: false,
          noEndDate: false,
        },
        preset
      );
      onPresetApplied?.(preset);
    },
    [anchor, onDateRangeChange, onPresetApplied]
  );

  useEffect(() => {
    const prev = prevPacificTodayRef.current;
    prevPacificTodayRef.current = pacificToday ?? null;
    if (!pacificToday || !prev || prev === pacificToday) return;
    if (activePreset == null) return;
    applyPreset(activePreset);
  }, [activePreset, applyPreset, pacificToday]);

  const { startDate: rangeStartDate, endDate: rangeEndDate } = dateRange;

  const displayLabel = useMemo(() => {
    if (!rangeStartDate && !rangeEndDate) return 'Select dates';
    if (
      isCalendarDateString(rangeStartDate) &&
      isCalendarDateString(rangeEndDate)
    ) {
      return formatLookAheadBoundRange(rangeStartDate, rangeEndDate, anchor);
    }
    const options = { referenceInstant: anchor };
    const formatBound = (date: CalendarDateString) =>
      formatCalendarDateReleasePreview(date, options);
    if (isCalendarDateString(rangeStartDate)) {
      return formatBound(rangeStartDate);
    }
    if (isCalendarDateString(rangeEndDate)) {
      return formatBound(rangeEndDate);
    }
    return 'Select dates';
  }, [anchor, rangeEndDate, rangeStartDate]);

  const matchedPreset = useMemo(() => {
    if (!pacificToday) return null;
    return (
      activePreset ??
      lookAheadCuratedPresetFromRange(
        dateRange.startDate,
        dateRange.endDate,
        pacificToday
      )
    );
  }, [activePreset, dateRange.endDate, dateRange.startDate, pacificToday]);

  const presetOptions = useMemo(
    () =>
      LOOK_AHEAD_CURATED_PRESET_META.filter(
        (meta) => !meta.requiresPublishedRangePermission || canUsePublishedRange
      ),
    [canUsePublishedRange]
  );

  const rangeWarningMessage = useMemo(
    () =>
      getReportRangeWarningMessage({
        showLargeRangeWarning,
        wasClamped: wasDateRangeClamped,
      }),
    [showLargeRangeWarning, wasDateRangeClamped]
  );
  const showRangeWarning = rangeWarningMessage != null;

  const defaultResetDateRange = useMemo((): DateRangeValue => {
    const preset = lookAheadCuratedPresetRange(
      DEFAULT_LOOK_AHEAD_CURATED_PRESET,
      anchor
    );
    return {
      startDate: preset.start,
      endDate: preset.end,
      noStartDate: false,
      noEndDate: false,
    };
  }, [anchor]);

  const handleResetDates = useCallback(() => {
    onDateRangeChange(defaultResetDateRange, DEFAULT_LOOK_AHEAD_CURATED_PRESET);
    onPresetApplied?.(DEFAULT_LOOK_AHEAD_CURATED_PRESET);
  }, [defaultResetDateRange, onDateRangeChange, onPresetApplied]);

  const presetMenuItems = useMemo(
    () =>
      presetOptions.map((meta) => {
        const { start, end } = lookAheadCuratedPresetRange(meta.id, anchor);
        return {
          meta,
          rangeLabel: formatLookAheadBoundRange(start, end, anchor),
        };
      }),
    [anchor, presetOptions]
  );

  return (
    <div
      className={cn(
        'inline-flex min-w-0 items-stretch rounded-md border border-slate-200 bg-white text-sm',
        className
      )}
    >
      <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="text-foreground hover:bg-accent/50 flex max-w-[min(100%,20rem)] min-w-0 items-center rounded-l-md px-3 py-1.5 text-left transition-colors"
            aria-label={`Date range: ${displayLabel}. Open calendar`}
            aria-describedby={showRangeWarning ? rangeWarningDescId : undefined}
          >
            <span className="min-w-0 truncate font-semibold">
              {displayLabel}
            </span>
            {matchedPreset ? (
              <span className="text-muted-foreground ml-2 text-xs font-normal">
                {
                  LOOK_AHEAD_CURATED_PRESET_META.find(
                    (m) => m.id === matchedPreset
                  )?.label
                }
              </span>
            ) : null}
            {showRangeWarning ? (
              <TooltipProvider delayDuration={300}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="text-bc-gold-dark ml-2 inline-flex shrink-0 items-center"
                      aria-hidden="true"
                    >
                      <TriangleAlert className="h-3.5 w-3.5 shrink-0" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent
                    variant="light"
                    side="bottom"
                    className="max-w-xs text-sm"
                  >
                    {rangeWarningMessage}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ) : null}
            {showRangeWarning ? (
              <span id={rangeWarningDescId} className="sr-only">
                {rangeWarningMessage}
              </span>
            ) : null}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-4" align="start">
          <ScheduledDateRangePopoverPanel
            headerAction="reset"
            resetDateRange={defaultResetDateRange}
            onReset={handleResetDates}
            value={dateRange}
            onChange={(next) => {
              const preset =
                pacificToday != null
                  ? lookAheadCuratedPresetFromRange(
                      next.startDate,
                      next.endDate,
                      pacificToday
                    )
                  : null;
              onDateRangeChange(next, preset);
              onPresetApplied?.(preset ?? 'custom');
            }}
            footerBelow={
              showRangeWarning ? (
                <div className="space-y-1" role="status">
                  {showLargeRangeWarning ? (
                    <p className="text-bc-gold-dark flex items-center gap-1 text-xs">
                      <TriangleAlert
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden
                      />
                      <span>Large date range</span>
                    </p>
                  ) : null}
                  {wasDateRangeClamped ? (
                    <p className="text-bc-gold-dark flex items-center gap-1 text-xs">
                      <TriangleAlert
                        className="h-3.5 w-3.5 shrink-0"
                        aria-hidden
                      />
                      <span>Date range adjusted to 2-year maximum.</span>
                    </p>
                  ) : null}
                </div>
              ) : undefined
            }
          />
        </PopoverContent>
      </Popover>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="border-border hover:bg-accent/50 flex items-center border-l px-2 py-1.5"
            aria-label="Choose date preset"
          >
            <ChevronDown className="text-muted-foreground h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          {presetMenuItems.map(({ meta, rangeLabel }) => (
            <DropdownMenuItem
              key={meta.id}
              onSelect={() => applyPreset(meta.id)}
            >
              <div className="flex flex-col">
                <span className="font-medium">{meta.label}</span>
                <span className="text-muted-foreground text-xs">
                  {rangeLabel}
                </span>
              </div>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
