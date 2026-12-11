import { format } from 'date-fns';
import { useCallback, useMemo, useState } from 'react';

import {
  EMPTY_BOUNDED_CALENDAR_DATE_RANGE,
  isBoundedCalendarDateRangeActive,
  pacificDayKey,
  type BoundedCalendarDateRange,
} from '@corpcal/shared';
import { ScheduledDatePopoverField } from '@/components/ui/scheduled-date-popover-field';

import {
  SCHEDULED_DATE_RANGE_SECTION_TITLE_CLASS,
  ScheduledDateRangeClearButton,
} from './ScheduledDateRangeFields';

export interface AuditDateRangeFilterPanelProps {
  title: string;
  value: BoundedCalendarDateRange;
  onChange: (value: BoundedCalendarDateRange) => void;
}

export function AuditDateRangeFilterPanel({
  title,
  value,
  onChange,
}: AuditDateRangeFilterPanelProps) {
  const todayPacific = pacificDayKey(new Date()) ?? '';
  const [activePopover, setActivePopover] = useState<'start' | 'end' | null>(
    null
  );

  const startLabel = useMemo(() => {
    if (value.startDate) {
      return format(new Date(`${value.startDate}T12:00:00`), 'MMM d, yyyy');
    }
    return 'Select start date';
  }, [value.startDate]);

  const endLabel = useMemo(() => {
    if (value.endDate) {
      return format(new Date(`${value.endDate}T12:00:00`), 'MMM d, yyyy');
    }
    return 'Select end date';
  }, [value.endDate]);

  const isAfterTodayPacific = useCallback(
    (date: Date) => {
      if (!todayPacific) return false;
      const key = pacificDayKey(date);
      return key != null && key > todayPacific;
    },
    [todayPacific]
  );

  const isStartDisabled = useCallback(
    (date: Date) => {
      if (isAfterTodayPacific(date)) return true;
      if (!value.endDate) return false;
      return date > new Date(`${value.endDate}T23:59:59`);
    },
    [isAfterTodayPacific, value.endDate]
  );

  const isEndDisabled = useCallback(
    (date: Date) => {
      if (isAfterTodayPacific(date)) return true;
      if (!value.startDate) return false;
      return date < new Date(`${value.startDate}T00:00:00`);
    },
    [isAfterTodayPacific, value.startDate]
  );

  const handleClear = useCallback(() => {
    onChange({ ...EMPTY_BOUNDED_CALENDAR_DATE_RANGE });
  }, [onChange]);

  return (
    <div className="p-3">
      <div className="mb-2 flex w-full items-center justify-between gap-2">
        <span className={SCHEDULED_DATE_RANGE_SECTION_TITLE_CLASS}>
          {title}
        </span>
        {isBoundedCalendarDateRangeActive(value) ? (
          <ScheduledDateRangeClearButton
            label="Clear dates"
            className="text-primary hover:text-primary h-auto px-0 hover:bg-transparent"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleClear();
            }}
          />
        ) : null}
      </div>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <ScheduledDatePopoverField
            value={value.startDate}
            onChange={(iso) => onChange({ ...value, startDate: iso })}
            onAfterSelect={() => {
              if (!value.endDate) {
                requestAnimationFrame(() => setActivePopover('end'));
              }
            }}
            popoverOpen={activePopover === 'start'}
            onPopoverOpenChange={(open) => {
              if (open) setActivePopover('start');
              else if (activePopover === 'start') setActivePopover(null);
            }}
            label={startLabel}
            popoverTitle="Start date"
            isDateDisabled={isStartDisabled}
          />
        </div>
        <div className="flex items-center gap-2">
          <ScheduledDatePopoverField
            value={value.endDate}
            onChange={(iso) => onChange({ ...value, endDate: iso })}
            popoverOpen={activePopover === 'end'}
            onPopoverOpenChange={(open) => {
              if (open) setActivePopover('end');
              else if (activePopover === 'end') setActivePopover(null);
            }}
            label={endLabel}
            popoverTitle="End date"
            isDateDisabled={isEndDisabled}
          />
        </div>
      </div>
    </div>
  );
}
