import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

import { PERMISSIONS } from '@corpcal/shared';
import { TooltipProvider } from '@/components/ui/tooltip';

import { LookAheadDateRangeControl } from './LookAheadDateRangeControl';

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    hasPermission: (key: string) =>
      key === PERMISSIONS.REPORTS.PUBLISHED_LOOK_AHEAD_RANGE,
  }),
}));

function renderControl(ui: ReactElement) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

describe('LookAheadDateRangeControl', () => {
  it('renders formatted range and preset trigger', () => {
    renderControl(
      <LookAheadDateRangeControl
        dateRange={{
          startDate: '2026-05-28',
          endDate: '2026-05-28',
          noStartDate: false,
          noEndDate: false,
        }}
        activePreset="today"
        onDateRangeChange={vi.fn()}
      />
    );

    expect(
      screen.getByRole('button', { name: /Date range:/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Choose date preset' })
    ).toBeInTheDocument();
  });

  it('exposes range warning for assistive tech when span is large', () => {
    renderControl(
      <LookAheadDateRangeControl
        dateRange={{
          startDate: '2024-01-01',
          endDate: '2025-06-01',
          noStartDate: false,
          noEndDate: false,
        }}
        activePreset={null}
        onDateRangeChange={vi.fn()}
        showLargeRangeWarning
      />
    );

    expect(
      screen.getByText('Large date range — report may load slowly.')
    ).toBeInTheDocument();
    const calendarButton = screen.getByRole('button', {
      name: /Date range:/i,
    });
    expect(calendarButton).toHaveAttribute('aria-describedby');
  });
});
