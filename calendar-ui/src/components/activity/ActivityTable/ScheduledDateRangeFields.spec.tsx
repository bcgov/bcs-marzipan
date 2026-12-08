import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  dateRangeValuesEqual,
  ScheduledDateRangeFields,
  ScheduledDateRangePopoverPanel,
} from './ScheduledDateRangeFields';

describe('dateRangeValuesEqual', () => {
  it('compares all range fields', () => {
    const a = {
      startDate: '2026-01-01',
      endDate: '2026-01-02',
      noStartDate: false,
      noEndDate: false,
    };
    expect(dateRangeValuesEqual(a, { ...a })).toBe(true);
    expect(dateRangeValuesEqual(a, { ...a, endDate: '2026-01-03' })).toBe(
      false
    );
  });
});

describe('ScheduledDateRangeFields activityList variant', () => {
  it('does not show start header no-date control', () => {
    render(
      <ScheduledDateRangeFields
        variant="activityList"
        value={{
          startDate: '',
          endDate: '',
          noStartDate: false,
          noEndDate: false,
        }}
        onChange={vi.fn()}
        showClearButton={false}
      />
    );
    expect(
      screen.queryByRole('button', { name: 'Clear' })
    ).not.toBeInTheDocument();
  });

  it('shows select placeholders when dates are unset', () => {
    render(
      <ScheduledDateRangeFields
        variant="activityList"
        value={{
          startDate: '',
          endDate: '',
          noStartDate: false,
          noEndDate: false,
        }}
        onChange={vi.fn()}
        showClearButton={false}
      />
    );
    expect(
      screen.getByRole('button', { name: 'Select start date' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Select end date' })
    ).toBeInTheDocument();
  });

  it('shows no end date label when open end is selected', () => {
    render(
      <ScheduledDateRangeFields
        variant="activityList"
        value={{
          startDate: '2026-03-01',
          endDate: '',
          noStartDate: false,
          noEndDate: true,
        }}
        onChange={vi.fn()}
        showClearButton={false}
      />
    );
    expect(
      screen.getByRole('button', { name: 'No end date' })
    ).toBeInTheDocument();
  });
});

describe('ScheduledDateRangePopoverPanel headerAction', () => {
  it('clears the range on Clear dates', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ScheduledDateRangePopoverPanel
        headerAction="clear"
        value={{
          startDate: '2026-01-01',
          endDate: '2026-01-02',
          noStartDate: false,
          noEndDate: false,
        }}
        onChange={onChange}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Clear dates' }));
    expect(onChange).toHaveBeenCalledWith({
      startDate: '',
      endDate: '',
      noStartDate: false,
      noEndDate: false,
    });
  });

  it('resets via onReset and hides at default', async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();
    const defaultRange = {
      startDate: '2026-01-01',
      endDate: '2026-01-01',
      noStartDate: false,
      noEndDate: false,
    };
    const { rerender } = render(
      <ScheduledDateRangePopoverPanel
        headerAction="reset"
        resetDateRange={defaultRange}
        onReset={onReset}
        value={{
          startDate: '2026-06-01',
          endDate: '2026-06-30',
          noStartDate: false,
          noEndDate: false,
        }}
        onChange={vi.fn()}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Reset dates' }));
    expect(onReset).toHaveBeenCalledTimes(1);

    rerender(
      <ScheduledDateRangePopoverPanel
        headerAction="reset"
        resetDateRange={defaultRange}
        onReset={onReset}
        value={defaultRange}
        onChange={vi.fn()}
      />
    );
    expect(
      screen.queryByRole('button', { name: 'Reset dates' })
    ).not.toBeInTheDocument();
  });
});
