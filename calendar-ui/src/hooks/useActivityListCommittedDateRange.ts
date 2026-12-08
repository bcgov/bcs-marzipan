import { toast } from 'sonner';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { DateRangeValue } from '@corpcal/shared';
import { dateRangeValuesEqual } from '@/components/activity/ActivityTable/ScheduledDateRangeFields';
import { isApplicableActivityListDateRangeCommit } from '@/lib/activity-list-date-range';

const DATE_FILTER_NOT_APPLIED_TOAST =
  'Date filter not applied. A start date is required, with an end date or No end date.';

export function useActivityListCommittedDateRange(
  committedDateRange: DateRangeValue,
  onCommitDateRange: (dateRange: DateRangeValue) => void
) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [draftDateRange, setDraftDateRange] = useState(committedDateRange);
  const prevDraftRef = useRef(committedDateRange);
  const prevCommittedRef = useRef(committedDateRange);

  useEffect(() => {
    setDraftDateRange(committedDateRange);
  }, [committedDateRange]);

  useEffect(() => {
    const draftChanged = !dateRangeValuesEqual(
      draftDateRange,
      prevDraftRef.current
    );
    const committedChanged = !dateRangeValuesEqual(
      committedDateRange,
      prevCommittedRef.current
    );
    prevDraftRef.current = draftDateRange;
    prevCommittedRef.current = committedDateRange;

    if (!popoverOpen) return;
    if (!draftChanged && committedChanged) {
      return;
    }
    if (
      !isApplicableActivityListDateRangeCommit(
        draftDateRange,
        committedDateRange
      )
    ) {
      return;
    }
    onCommitDateRange(draftDateRange);
  }, [committedDateRange, draftDateRange, onCommitDateRange, popoverOpen]);

  const attemptClosePopover = useCallback(() => {
    if (dateRangeValuesEqual(draftDateRange, committedDateRange)) {
      setPopoverOpen(false);
      return;
    }

    if (
      isApplicableActivityListDateRangeCommit(
        draftDateRange,
        committedDateRange
      )
    ) {
      onCommitDateRange(draftDateRange);
      setPopoverOpen(false);
      return;
    }

    toast.message(DATE_FILTER_NOT_APPLIED_TOAST);
    setDraftDateRange(committedDateRange);
    setPopoverOpen(false);
  }, [committedDateRange, draftDateRange, onCommitDateRange]);

  const onPopoverOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        setDraftDateRange(committedDateRange);
        setPopoverOpen(true);
        return;
      }
      attemptClosePopover();
    },
    [attemptClosePopover, committedDateRange]
  );

  return {
    popoverOpen,
    onPopoverOpenChange,
    draftDateRange,
    setDraftDateRange,
  };
}
