import { describe, expect, it } from 'vitest';

import type { NormalizedReportDateRange } from '@corpcal/shared/reports/reportDateRange';

import { buildReportDataMeta } from './report-data-meta';

describe('buildReportDataMeta', () => {
  const window = {
    start: '2025-01-01',
    end: '2025-07-01',
    spanDays: 182,
    wasClamped: false,
    inferredBound: null,
  } as NormalizedReportDateRange;

  it('uses six-month warning threshold for look-ahead family', () => {
    const meta = buildReportDataMeta('look-ahead', window, [
      { id: 'events', name: 'Events', order: 1, activities: [] },
    ]);
    expect(meta.largeResultWarning).toBe(false);

    const wide = buildReportDataMeta(
      'look-ahead',
      { ...window, spanDays: 200 },
      [{ id: 'events', name: 'Events', order: 1, activities: [] }]
    );
    expect(wide.largeResultWarning).toBe(true);
  });

  it('keeps one-year global threshold for other reports', () => {
    const meta = buildReportDataMeta('planning', { ...window, spanDays: 200 }, [
      { id: 'all', name: 'All', order: 1, activities: [] },
    ]);
    expect(meta.largeResultWarning).toBe(false);
  });
});
