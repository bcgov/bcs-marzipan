import { describe, expect, it } from 'vitest';

import {
  isApplicableActivityListDateRangeCommit,
  normalizeActivityListDateRange,
} from './activity-list-date-range';

describe('normalizeActivityListDateRange', () => {
  it('keeps noStartDate with end', () => {
    const range = {
      startDate: '',
      endDate: '2025-12-31',
      noStartDate: true,
      noEndDate: false,
    };
    expect(normalizeActivityListDateRange(range)).toEqual(range);
  });

  it('clears partial end-only range', () => {
    expect(
      normalizeActivityListDateRange({
        startDate: '',
        endDate: '2025-12-31',
        noStartDate: false,
        noEndDate: false,
      })
    ).toEqual({
      startDate: '',
      endDate: '',
      noStartDate: false,
      noEndDate: false,
    });
  });
});

describe('isApplicableActivityListDateRangeCommit', () => {
  const empty = {
    startDate: '',
    endDate: '',
    noStartDate: false,
    noEndDate: false,
  };

  it('applies commitable start with end', () => {
    const draft = {
      startDate: '2025-01-01',
      endDate: '2025-06-01',
      noStartDate: false,
      noEndDate: false,
    };
    expect(isApplicableActivityListDateRangeCommit(draft, empty)).toBe(true);
  });

  it('applies cleared draft when committed was active', () => {
    const committed = {
      startDate: '2025-01-01',
      endDate: '2025-06-01',
      noStartDate: false,
      noEndDate: false,
    };
    expect(isApplicableActivityListDateRangeCommit(empty, committed)).toBe(
      true
    );
  });

  it('rejects partial start-only draft', () => {
    const draft = {
      startDate: '2025-01-01',
      endDate: '',
      noStartDate: false,
      noEndDate: false,
    };
    const committed = { ...empty };
    expect(isApplicableActivityListDateRangeCommit(draft, committed)).toBe(
      false
    );
  });

  it('no-ops when draft matches committed', () => {
    const range = {
      startDate: '2025-01-01',
      endDate: '2025-06-01',
      noStartDate: false,
      noEndDate: false,
    };
    expect(isApplicableActivityListDateRangeCommit(range, range)).toBe(false);
  });
});
