import { describe, expect, it } from 'vitest';

import {
  commsMaterialReleasesForLookAheadReportColumn,
  formatLookAheadReleaseTypesLine,
} from './format-look-ahead-release-types';

describe('commsMaterialReleasesForLookAheadReportColumn', () => {
  it('keeps public audience only', () => {
    expect(
      commsMaterialReleasesForLookAheadReportColumn([
        {
          releaseTypeId: 4,
          reportAbbrev: 'NR',
          reportSortOrder: 1,
          allowsTranslation: true,
          audience: 'public',
        },
        {
          releaseTypeId: 3,
          reportAbbrev: 'MA',
          reportSortOrder: 3,
          allowsTranslation: false,
          audience: 'media',
        },
      ])
    ).toHaveLength(1);
  });
});

describe('formatLookAheadReleaseTypesLine', () => {
  it('sorts by report sort order and joins abbrevs', () => {
    expect(
      formatLookAheadReleaseTypesLine([
        {
          releaseTypeId: 2,
          reportAbbrev: 'IB',
          reportSortOrder: 4,
          allowsTranslation: false,
          audience: 'public',
        },
        {
          releaseTypeId: 4,
          reportAbbrev: 'NR',
          reportSortOrder: 1,
          allowsTranslation: true,
          audience: 'public',
        },
      ])
    ).toBe('NR, IB');
  });

  it('dedupes by release type id', () => {
    expect(
      formatLookAheadReleaseTypesLine([
        {
          releaseTypeId: 4,
          reportAbbrev: 'NR',
          reportSortOrder: 1,
          allowsTranslation: true,
          audience: 'public',
        },
        {
          releaseTypeId: 4,
          reportAbbrev: 'NR',
          reportSortOrder: 1,
          allowsTranslation: true,
          audience: 'public',
        },
      ])
    ).toBe('NR');
  });

  it('truncates to two visible with +N', () => {
    expect(
      formatLookAheadReleaseTypesLine([
        {
          releaseTypeId: 4,
          reportAbbrev: 'NR',
          reportSortOrder: 1,
          allowsTranslation: true,
          audience: 'public',
        },
        {
          releaseTypeId: 7,
          reportAbbrev: 'STMT',
          reportSortOrder: 2,
          allowsTranslation: false,
          audience: 'public',
        },
        {
          releaseTypeId: 1,
          reportAbbrev: 'FACT',
          reportSortOrder: 5,
          allowsTranslation: true,
          audience: 'public',
        },
      ])
    ).toBe('NR, STMT +1');
  });

  it('omits media audience release types', () => {
    expect(
      formatLookAheadReleaseTypesLine([
        {
          releaseTypeId: 4,
          reportAbbrev: 'NR',
          reportSortOrder: 1,
          allowsTranslation: true,
          audience: 'public',
        },
        {
          releaseTypeId: 3,
          reportAbbrev: 'MA',
          reportSortOrder: 3,
          allowsTranslation: false,
          audience: 'media',
        },
      ])
    ).toBe('NR');
  });
});
