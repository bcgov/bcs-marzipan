import { describe, expect, it } from 'vitest';

import {
  isLookAheadReportDataQueryKey,
  reportQueryKeys,
} from './reportQueryKeys';

describe('reportQueryKeys', () => {
  it('identifies look-ahead family and legacy per-type keys', () => {
    expect(
      isLookAheadReportDataQueryKey(reportQueryKeys.lookAheadFamily('params'))
    ).toBe(true);
    expect(
      isLookAheadReportDataQueryKey(reportQueryKeys.data('exec', 'p'))
    ).toBe(true);
    expect(
      isLookAheadReportDataQueryKey(reportQueryKeys.data('planning', 'p'))
    ).toBe(false);
  });
});
