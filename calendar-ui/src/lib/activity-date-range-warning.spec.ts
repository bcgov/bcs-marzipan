import { describe, expect, it } from 'vitest';

import {
  activityListDateRangeWarningMessages,
  scheduledDateRangeInclusiveDaySpan,
  scheduledDateRangeNeedsWideLoadWarning,
} from './activity-date-range-warning';

describe('scheduledDateRangeNeedsWideLoadWarning', () => {
  it('warns for noStartDate', () => {
    expect(
      scheduledDateRangeNeedsWideLoadWarning({
        startDate: '',
        endDate: '2025-12-31',
        noStartDate: true,
        noEndDate: false,
      })
    ).toBe(true);
  });

  it('warns for noEndDate', () => {
    expect(
      scheduledDateRangeNeedsWideLoadWarning({
        startDate: '2025-01-01',
        endDate: '',
        noStartDate: false,
        noEndDate: true,
      })
    ).toBe(true);
  });

  it('warns when span exceeds two years', () => {
    expect(
      scheduledDateRangeNeedsWideLoadWarning({
        startDate: '2020-01-01',
        endDate: '2023-01-02',
        noStartDate: false,
        noEndDate: false,
      })
    ).toBe(true);
  });

  it('does not warn for a short range', () => {
    expect(
      scheduledDateRangeNeedsWideLoadWarning({
        startDate: '2025-01-01',
        endDate: '2025-06-01',
        noStartDate: false,
        noEndDate: false,
      })
    ).toBe(false);
  });
});

describe('activityListDateRangeWarningMessages', () => {
  it('returns large range copy for long spans', () => {
    expect(
      activityListDateRangeWarningMessages({
        startDate: '2020-01-01',
        endDate: '2023-01-02',
        noStartDate: false,
        noEndDate: false,
      })
    ).toEqual(['Large date range — loading and filtering may take longer.']);
  });

  it('returns nothing for short spans', () => {
    expect(
      activityListDateRangeWarningMessages({
        startDate: '2025-01-01',
        endDate: '2025-06-01',
        noStartDate: false,
        noEndDate: false,
      })
    ).toEqual([]);
  });
});

describe('scheduledDateRangeInclusiveDaySpan', () => {
  it('counts inclusive days', () => {
    expect(scheduledDateRangeInclusiveDaySpan('2025-01-01', '2025-01-03')).toBe(
      3
    );
  });
});
