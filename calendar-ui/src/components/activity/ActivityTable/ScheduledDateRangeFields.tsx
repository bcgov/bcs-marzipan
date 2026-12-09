import { format } from 'date-fns';
import { X } from 'lucide-react';
import {
  useCallback,
  useMemo,
  useState,
  type MouseEvent,
  type MouseEventHandler,
  type ReactNode,
} from 'react';

import { isDateRangeActive, type DateRangeValue } from '@corpcal/shared';
import { Button } from '@/components/ui/button';
import { ScheduledDatePopoverField } from '@/components/ui/scheduled-date-popover-field';
import {
  getPresetAnchorToday,
  PRESETS_FUTURE_FROM_ANCHOR,
  PRESETS_PAST_FROM_ANCHOR,
} from '@/lib/scheduled-date-presets';
import { cn } from '@/lib/utils';

import { ActivityListDateRangeWarning } from './ActivityListDateRangeWarning';

export type { DateRangeValue };
export { isDateRangeActive };

/** Uppercase section title for date range popovers (activity list filter pattern). */
export const SCHEDULED_DATE_RANGE_SECTION_TITLE_CLASS =
  'text-muted-foreground px-2 py-1.5 text-xs font-normal uppercase';

const EMPTY_DATE_RANGE: DateRangeValue = {
  startDate: '',
  endDate: '',
  noStartDate: false,
  noEndDate: false,
};

export function dateRangeValuesEqual(
  a: DateRangeValue,
  b: DateRangeValue
): boolean {
  return (
    a.startDate === b.startDate &&
    a.endDate === b.endDate &&
    a.noStartDate === b.noStartDate &&
    a.noEndDate === b.noEndDate
  );
}

export type ScheduledDateRangePopoverHeaderAction = 'clear' | 'reset';

export interface ScheduledDateRangeClearButtonProps {
  onClick: MouseEventHandler<HTMLButtonElement>;
  label?: string;
  className?: string;
}

/** Shared clear control for scheduled date range popovers and filter panels. */
export function ScheduledDateRangeClearButton({
  onClick,
  label = 'Clear dates',
  className,
}: ScheduledDateRangeClearButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn(
        'text-muted-foreground h-8 shrink-0 gap-1 px-2 text-xs',
        className
      )}
      onClick={onClick}
    >
      <X className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {label}
    </Button>
  );
}

export type ScheduledDateRangeFieldsVariant = 'default' | 'activityList';

export interface ScheduledDateRangeFieldsProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  variant?: ScheduledDateRangeFieldsVariant;
  startNoDateLabel?: string;
  endNoDateLabel?: string;
  clearButtonLabel?: string;
  showClearButton?: boolean;
  onAfterClear?: () => void;
}

export interface ScheduledDateRangePopoverPanelProps extends Omit<
  ScheduledDateRangeFieldsProps,
  'showClearButton' | 'clearButtonLabel'
> {
  title?: string;
  /** Rendered below the date fields (e.g. range warnings). */
  footerBelow?: ReactNode;
  /**
   * `clear` removes bounds (activity filters). `reset` restores {@link resetDateRange}
   * or calls {@link onReset} (Look Ahead / reports).
   */
  headerAction?: ScheduledDateRangePopoverHeaderAction;
  /** Default range for `headerAction: 'reset'`. */
  resetDateRange?: DateRangeValue;
  /** When set, runs instead of applying `resetDateRange` on reset. */
  onReset?: () => void;
  /** Override header control visibility (defaults derived from action + value). */
  showHeaderAction?: boolean;
  /** When false, header action is hidden regardless of value. */
  showHeaderClear?: boolean;
}

/**
 * Popover body for report/date controls: uppercase heading, header clear, fields,
 * optional footer (matches activity list scheduled date filter layout).
 */
export function ScheduledDateRangePopoverPanel({
  title = 'Date range',
  value,
  onChange,
  footerBelow,
  headerAction = 'clear',
  resetDateRange,
  onReset,
  showHeaderAction,
  showHeaderClear = true,
  onAfterClear,
  ...fieldsProps
}: ScheduledDateRangePopoverPanelProps) {
  const dateRangeActive = isDateRangeActive(value);

  const headerActionVisible = useMemo(() => {
    if (showHeaderAction != null) return showHeaderAction;
    if (!dateRangeActive) return false;
    if (headerAction === 'clear') return true;
    if (resetDateRange == null) return true;
    return !dateRangeValuesEqual(value, resetDateRange);
  }, [dateRangeActive, headerAction, resetDateRange, showHeaderAction, value]);

  const headerActionLabel =
    headerAction === 'reset' ? 'Reset dates' : 'Clear dates';

  const handleHeaderAction = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (headerAction === 'reset') {
        if (onReset) {
          onReset();
        } else if (resetDateRange != null) {
          onChange(resetDateRange);
        }
      } else {
        onChange(EMPTY_DATE_RANGE);
      }
      onAfterClear?.();
    },
    [headerAction, onAfterClear, onChange, onReset, resetDateRange]
  );

  return (
    <div>
      <div className="mb-2 flex w-full items-center justify-between gap-2">
        <span className={SCHEDULED_DATE_RANGE_SECTION_TITLE_CLASS}>
          {title}
        </span>
        {showHeaderClear && headerActionVisible ? (
          <ScheduledDateRangeClearButton
            label={headerActionLabel}
            className="text-primary hover:text-primary h-auto px-0 hover:bg-transparent"
            onClick={handleHeaderAction}
          />
        ) : null}
      </div>
      <ScheduledDateRangeFields
        value={value}
        onChange={onChange}
        showClearButton={false}
        onAfterClear={onAfterClear}
        {...fieldsProps}
      />
      {footerBelow != null ? <div className="mt-3">{footerBelow}</div> : null}
    </div>
  );
}

export function ScheduledDateRangeFields({
  value,
  onChange,
  variant = 'default',
  startNoDateLabel = 'Clear',
  endNoDateLabel = 'Clear',
  clearButtonLabel = 'Clear dates',
  showClearButton = true,
  onAfterClear,
}: ScheduledDateRangeFieldsProps) {
  const isActivityList = variant === 'activityList';
  const [activeDatePopover, setActiveDatePopover] = useState<
    'start' | 'end' | null
  >(null);

  const startLabel = useMemo(() => {
    if (value.noStartDate) return 'No start date';
    if (value.startDate)
      return format(new Date(value.startDate + 'T12:00:00'), 'MMM d, yyyy');
    return isActivityList ? 'Select start date' : 'No start date';
  }, [isActivityList, value.startDate, value.noStartDate]);

  const endLabel = useMemo(() => {
    if (value.noEndDate) return 'No end date';
    if (value.endDate)
      return format(new Date(value.endDate + 'T12:00:00'), 'MMM d, yyyy');
    return isActivityList ? 'Select end date' : 'No end date';
  }, [isActivityList, value.endDate, value.noEndDate]);

  const handleStartChange = useCallback(
    (iso: string) => {
      onChange({
        ...value,
        startDate: iso,
        noStartDate: false,
      });
    },
    [value, onChange]
  );

  const handleEndChange = useCallback(
    (iso: string) => {
      onChange({
        ...value,
        endDate: iso,
        noEndDate: false,
      });
    },
    [value, onChange]
  );

  const handleStartNoDate = useCallback(() => {
    onChange({
      ...value,
      noStartDate: true,
      startDate: '',
    });
  }, [value, onChange]);

  const handleEndNoDate = useCallback(() => {
    onChange({
      ...value,
      noEndDate: true,
      endDate: '',
    });
  }, [value, onChange]);

  const handleEndNoDateToggle = useCallback(() => {
    if (value.noEndDate) {
      onChange({
        ...value,
        noEndDate: false,
        endDate: '',
      });
    } else {
      handleEndNoDate();
    }
  }, [handleEndNoDate, onChange, value]);

  const handleClear = useCallback(() => {
    onChange({
      startDate: '',
      endDate: '',
      noStartDate: false,
      noEndDate: false,
    });
    onAfterClear?.();
  }, [onChange, onAfterClear]);

  const isStartDisabled = useCallback(
    (date: Date) =>
      Boolean(value.endDate && date > new Date(value.endDate + 'T23:59:59')),
    [value.endDate]
  );

  const isEndDisabled = useCallback(
    (date: Date) =>
      Boolean(
        value.startDate && date < new Date(value.startDate + 'T00:00:00')
      ),
    [value.startDate]
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <ScheduledDatePopoverField
          value={value.noStartDate ? '' : value.startDate}
          onChange={handleStartChange}
          onAfterSelect={() => {
            const endWasUnset = !value.endDate && !value.noEndDate;
            if (endWasUnset) {
              requestAnimationFrame(() => setActiveDatePopover('end'));
            }
          }}
          popoverOpen={activeDatePopover === 'start'}
          onPopoverOpenChange={(open) => {
            if (open) setActiveDatePopover('start');
            else
              setActiveDatePopover((prev) => (prev === 'start' ? null : prev));
          }}
          label={startLabel}
          triggerMuted={!value.startDate && !value.noStartDate}
          popoverTitle="Select start date"
          presets={PRESETS_PAST_FROM_ANCHOR}
          getPresetAnchor={getPresetAnchorToday}
          showPresets={false}
          isDateDisabled={isStartDisabled}
          headerRight={
            isActivityList ? undefined : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!value.startDate}
                className={cn('text-sm', value.startDate && 'text-primary')}
                onClick={handleStartNoDate}
              >
                {startNoDateLabel}
              </Button>
            )
          }
        />
        <span className="text-muted-foreground shrink-0" aria-hidden>
          →
        </span>
        <ScheduledDatePopoverField
          value={value.noEndDate ? '' : value.endDate}
          onChange={handleEndChange}
          onAfterSelect={() => {
            if (isActivityList) {
              const startNeeded = !value.startDate && !value.noStartDate;
              if (startNeeded) {
                requestAnimationFrame(() => setActiveDatePopover('start'));
              }
            }
          }}
          popoverOpen={activeDatePopover === 'end'}
          onPopoverOpenChange={(open) => {
            if (open) setActiveDatePopover('end');
            else setActiveDatePopover((prev) => (prev === 'end' ? null : prev));
          }}
          label={endLabel}
          triggerMuted={!value.endDate && !value.noEndDate}
          popoverTitle="Select end date"
          presets={PRESETS_FUTURE_FROM_ANCHOR}
          getPresetAnchor={getPresetAnchorToday}
          showPresets={false}
          isDateDisabled={isEndDisabled}
          headerRight={
            isActivityList ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={cn('text-sm', value.noEndDate && 'text-primary')}
                aria-pressed={value.noEndDate}
                onClick={handleEndNoDateToggle}
              >
                No end date
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!value.endDate}
                className={cn('text-sm', value.endDate && 'text-primary')}
                onClick={handleEndNoDate}
              >
                {endNoDateLabel}
              </Button>
            )
          }
        />
      </div>
      {isActivityList ? <ActivityListDateRangeWarning range={value} /> : null}
      {showClearButton ? (
        <div className="flex justify-end">
          <ScheduledDateRangeClearButton
            onClick={handleClear}
            label={clearButtonLabel}
          />
        </div>
      ) : null}
    </div>
  );
}
