import { useCallback, type MouseEvent } from 'react';

import {
  isCommitableActivityListDateRange,
  type ActivityFilterState,
} from '@corpcal/shared';

import { FilterCheckboxItem } from './FilterCheckboxItem';
import {
  SCHEDULED_DATE_RANGE_SECTION_TITLE_CLASS,
  ScheduledDateRangeClearButton,
  ScheduledDateRangeFields,
  type DateRangeValue,
} from './ScheduledDateRangeFields';

export type { DateRangeValue } from './ScheduledDateRangeFields';

const EMPTY_DATE_RANGE: DateRangeValue = {
  startDate: '',
  endDate: '',
  noStartDate: false,
  noEndDate: false,
};

type ConfirmedFilterValue = ActivityFilterState['dateConfirmedFilter'];

export interface ScheduledDateFilterPanelProps {
  /** Committed range (toolbar / clear state). */
  committedDateRange: DateRangeValue;
  commitOnClose?: boolean;
  draftDateRange?: DateRangeValue;
  onDraftDateRangeChange?: (value: DateRangeValue) => void;
  /** Immediate apply when `commitOnClose` is false. */
  value?: DateRangeValue;
  onChange?: (value: DateRangeValue) => void;
  filterState: ActivityFilterState;
  onFilterStateChange: (state: ActivityFilterState) => void;
}

/**
 * Panel content only (no trigger). Uses plain markup so it works inside
 * Popover, DropdownMenuContent, or DropdownMenuSubContent.
 * Combines date range and date/time confirmation filters (Datetime filter).
 */
export function ScheduledDateFilterPanel({
  committedDateRange,
  commitOnClose = false,
  draftDateRange,
  onDraftDateRangeChange,
  value,
  onChange,
  filterState,
  onFilterStateChange,
}: ScheduledDateFilterPanelProps) {
  const { dateConfirmedFilter, timeConfirmedFilter } = filterState;

  const fieldsValue = commitOnClose
    ? (draftDateRange ?? committedDateRange)
    : (value ?? committedDateRange);

  const handleFieldsChange = useCallback(
    (next: DateRangeValue) => {
      if (commitOnClose) {
        onDraftDateRangeChange?.(next);
      } else {
        onChange?.(next);
      }
    },
    [commitOnClose, onChange, onDraftDateRangeChange]
  );

  const handleClearDates = useCallback(() => {
    if (commitOnClose) {
      onDraftDateRangeChange?.(EMPTY_DATE_RANGE);
    } else {
      onChange?.(EMPTY_DATE_RANGE);
    }
  }, [commitOnClose, onChange, onDraftDateRangeChange]);

  const dateRangeActive = isCommitableActivityListDateRange(committedDateRange);

  const handleClearDatesClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      handleClearDates();
    },
    [handleClearDates]
  );

  const handleDateConfirmedChange = useCallback(
    (checked: boolean) => {
      const next: ConfirmedFilterValue = checked ? 'confirmed' : 'any';
      onFilterStateChange({
        ...filterState,
        dateConfirmedFilter: next,
      });
    },
    [filterState, onFilterStateChange]
  );

  const handleDateNotConfirmedChange = useCallback(
    (checked: boolean) => {
      const next: ConfirmedFilterValue = checked ? 'tbd' : 'any';
      onFilterStateChange({
        ...filterState,
        dateConfirmedFilter: next,
      });
    },
    [filterState, onFilterStateChange]
  );

  const handleTimeConfirmedChange = useCallback(
    (checked: boolean) => {
      const next: ConfirmedFilterValue = checked ? 'confirmed' : 'any';
      onFilterStateChange({
        ...filterState,
        timeConfirmedFilter: next,
      });
    },
    [filterState, onFilterStateChange]
  );

  const handleTimeNotConfirmedChange = useCallback(
    (checked: boolean) => {
      const next: ConfirmedFilterValue = checked ? 'tbd' : 'any';
      onFilterStateChange({
        ...filterState,
        timeConfirmedFilter: next,
      });
    },
    [filterState, onFilterStateChange]
  );

  return (
    <div className="p-3">
      <div className="mb-2 flex w-full items-center justify-between gap-2">
        <span className={SCHEDULED_DATE_RANGE_SECTION_TITLE_CLASS}>
          Date range
        </span>
        {dateRangeActive ? (
          <ScheduledDateRangeClearButton
            label="Clear dates"
            className="text-primary hover:text-primary h-auto px-0 hover:bg-transparent"
            onClick={(e) => void handleClearDatesClick(e)}
          />
        ) : null}
      </div>
      <ScheduledDateRangeFields
        variant="activityList"
        value={fieldsValue}
        onChange={handleFieldsChange}
        showClearButton={false}
        onAfterClear={handleClearDates}
      />
      <div className="border-border my-4 border-t" role="separator" />
      <div className={SCHEDULED_DATE_RANGE_SECTION_TITLE_CLASS}>
        Date status
      </div>
      <FilterCheckboxItem
        checked={dateConfirmedFilter === 'confirmed'}
        onCheckedChange={handleDateConfirmedChange}
      >
        Confirmed
      </FilterCheckboxItem>
      <FilterCheckboxItem
        checked={dateConfirmedFilter === 'tbd'}
        onCheckedChange={handleDateNotConfirmedChange}
      >
        TBD
      </FilterCheckboxItem>
      <div className={SCHEDULED_DATE_RANGE_SECTION_TITLE_CLASS}>
        Time status
      </div>
      <FilterCheckboxItem
        checked={timeConfirmedFilter === 'confirmed'}
        onCheckedChange={handleTimeConfirmedChange}
      >
        Confirmed
      </FilterCheckboxItem>
      <FilterCheckboxItem
        checked={timeConfirmedFilter === 'tbd'}
        onCheckedChange={handleTimeNotConfirmedChange}
      >
        TBD
      </FilterCheckboxItem>
    </div>
  );
}

type _ScheduledDateFilterProps = ScheduledDateFilterPanelProps;

// export function ScheduledDateFilter({
//   value,
//   onChange,
//   filterState,
//   onFilterStateChange,
// }: _ScheduledDateFilterProps) {
//   const [open, setOpen] = useState(false);
//   const [draft, setDraft] = useState<DateRangeValue>(() => value);

//   const dateRangeActive = isDateRangeActive(value);
//   const confirmedActive =
//     filterState.dateConfirmedFilter !== 'any' ||
//     filterState.timeConfirmedFilter !== 'any';
//   const active = dateRangeActive || confirmedActive;

//   useEffect(() => {
//     if (!open) setDraft(value);
//   }, [open, value]);

//   const handleClearTrigger = useCallback(() => {
//     onChange(EMPTY_DATE_RANGE);
//     onFilterStateChange({
//       ...filterState,
//       dateConfirmedFilter: 'any',
//       timeConfirmedFilter: 'any',
//     });
//     setOpen(false);
//   }, [onChange, filterState, onFilterStateChange]);

//   const handleMainOpenChange = useCallback(
//     (nextOpen: boolean) => {
//       if (nextOpen) {
//         setDraft(value);
//         setOpen(true);
//       } else {
//         onChange(draft);
//         setOpen(false);
//       }
//     },
//     [value, draft, onChange]
//   );

//   return (
//     <DropdownMenu open={open} onOpenChange={handleMainOpenChange}>
//       <DropdownMenuTrigger asChild>
//         <FilterTrigger
//           label="Scheduled date"
//           active={active}
//           count={
//             (dateRangeActive ? 1 : 0) +
//             (filterState.dateConfirmedFilter !== 'any' ? 1 : 0) +
//             (filterState.timeConfirmedFilter !== 'any' ? 1 : 0)
//           }
//           onClear={handleClearTrigger}
//           clearAriaLabel="Clear scheduled date filter"
//         />
//       </DropdownMenuTrigger>
//       <DropdownMenuContent
//         className={cn(FILTER_PANEL_MIN_WIDTH, 'w-auto p-0')}
//         align="start"
//       >
//         <ScheduledDateFilterPanel
//           value={draft}
//           onChange={(next) => {
//             setDraft(next);
//             onChange(next);
//           }}
//           filterState={filterState}
//           onFilterStateChange={onFilterStateChange}
//         />
//       </DropdownMenuContent>
//     </DropdownMenu>
//   );
// }
