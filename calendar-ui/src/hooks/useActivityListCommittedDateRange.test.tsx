import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { DateRangeValue } from '@corpcal/shared';

import { useActivityListCommittedDateRange } from './useActivityListCommittedDateRange';

vi.mock('sonner', () => ({
  toast: { message: vi.fn() },
}));

const EMPTY_DATE_RANGE: DateRangeValue = {
  startDate: '',
  endDate: '',
  noStartDate: false,
  noEndDate: false,
};

const ACTIVE_DATE_RANGE: DateRangeValue = {
  startDate: '2025-01-01',
  endDate: '2025-06-01',
  noStartDate: false,
  noEndDate: false,
};

describe('useActivityListCommittedDateRange', () => {
  it('does not re-commit stale draft when committed clears while popover is open', () => {
    const onCommitDateRange = vi.fn();
    const { result, rerender } = renderHook(
      ({ committed }: { committed: DateRangeValue }) =>
        useActivityListCommittedDateRange(committed, onCommitDateRange),
      { initialProps: { committed: ACTIVE_DATE_RANGE } }
    );

    act(() => {
      result.current.onPopoverOpenChange(true);
    });
    expect(result.current.popoverOpen).toBe(true);
    expect(result.current.draftDateRange).toEqual(ACTIVE_DATE_RANGE);
    onCommitDateRange.mockClear();

    act(() => {
      rerender({ committed: EMPTY_DATE_RANGE });
    });

    expect(result.current.draftDateRange).toEqual(EMPTY_DATE_RANGE);
    expect(onCommitDateRange).not.toHaveBeenCalled();
  });

  it('auto-commits when the user edits draft while popover is open', () => {
    const onCommitDateRange = vi.fn();
    const nextRange: DateRangeValue = {
      startDate: '2025-03-01',
      endDate: '2025-03-31',
      noStartDate: false,
      noEndDate: false,
    };

    const { result } = renderHook(() =>
      useActivityListCommittedDateRange(EMPTY_DATE_RANGE, onCommitDateRange)
    );

    act(() => {
      result.current.onPopoverOpenChange(true);
      result.current.setDraftDateRange(nextRange);
    });

    expect(onCommitDateRange).toHaveBeenCalledWith(nextRange);
  });

  it('keeps in-progress partial draft when committed is unchanged', () => {
    const onCommitDateRange = vi.fn();
    const partialDraft: DateRangeValue = {
      startDate: '2025-02-01',
      endDate: '',
      noStartDate: false,
      noEndDate: false,
    };

    const { result } = renderHook(() =>
      useActivityListCommittedDateRange(EMPTY_DATE_RANGE, onCommitDateRange)
    );

    act(() => {
      result.current.onPopoverOpenChange(true);
      result.current.setDraftDateRange(partialDraft);
    });

    expect(result.current.draftDateRange).toEqual(partialDraft);
    expect(onCommitDateRange).not.toHaveBeenCalled();
  });
});
