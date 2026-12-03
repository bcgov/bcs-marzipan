import { afterEach, describe, expect, it } from 'vitest';

import {
  buildDefaultLookAheadPagePreferences,
  clearLookAheadCuratedFilters,
  LOOK_AHEAD_PAGE_PREFERENCES_KEY,
  sanitizeLookAheadPagePreferences,
  saveLookAheadPagePreferences,
} from './lookAheadPagePreferences';
import {
  getInitialLookAheadPagePreferences,
  lookAheadPreferencesToSearchParams,
  parseLookAheadPreferencesFromSearchParams,
} from './lookAheadPagePreferencesParams';

describe('lookAheadPagePreferences', () => {
  afterEach(() => {
    sessionStorage.removeItem(LOOK_AHEAD_PAGE_PREFERENCES_KEY);
  });

  it('round-trips preferences through URL search params', () => {
    const defaults = buildDefaultLookAheadPagePreferences();
    const prefs = {
      ...defaults,
      searchKeyword: 'housing',
      execMode: true,
      activeCuratedPreset: 'inclusive7' as const,
      filterState: {
        ...defaults.filterState,
        categoryIds: [1, 2],
        leadTeamIds: [5],
        dateRange: {
          ...defaults.filterState.dateRange,
          startDate: '2026-06-01',
          endDate: '2026-06-07',
        },
      },
    };
    const params = lookAheadPreferencesToSearchParams(
      prefs,
      new URLSearchParams()
    );
    const parsed = parseLookAheadPreferencesFromSearchParams(params, {
      canExec: true,
    });
    expect(parsed.searchKeyword).toBe('housing');
    expect(parsed.execMode).toBe(true);
    expect(parsed.activeCuratedPreset).toBe('inclusive7');
    expect(parsed.filterState.categoryIds).toEqual([1, 2]);
    expect(parsed.filterState.leadTeamIds).toEqual([5]);
    expect(parsed.filterState.dateRange.startDate).toBe('2026-06-01');
    expect(parsed.filterState.dateRange.endDate).toBe('2026-06-07');
  });

  it('defaults to today preset', () => {
    const prefs = buildDefaultLookAheadPagePreferences();
    expect(prefs.activeCuratedPreset).toBe('today');
    expect(prefs.execMode).toBe(false);
    expect(prefs.filterState.categoryIds).toEqual([]);
  });

  it('restores execMode from session storage when returning to the page', () => {
    const stored = {
      ...buildDefaultLookAheadPagePreferences(),
      execMode: false,
    };
    saveLookAheadPagePreferences(stored);
    const prefs = getInitialLookAheadPagePreferences({
      canExec: true,
      canUsePublishedRange: false,
      searchParams: new URLSearchParams(),
    });
    expect(prefs.execMode).toBe(false);
  });

  it('initial prefs default exec on when user has exec permission', () => {
    const prefs = getInitialLookAheadPagePreferences({
      canExec: true,
      canUsePublishedRange: false,
      searchParams: new URLSearchParams(),
    });
    expect(prefs.execMode).toBe(true);
    expect(prefs.filterState.categoryIds).toEqual([]);
  });

  it('clearLookAheadCuratedFilters preserves date and exec mode', () => {
    const prefs = buildDefaultLookAheadPagePreferences();
    const withFilters = {
      ...prefs,
      execMode: true,
      searchKeyword: 'foo',
      filterState: {
        ...prefs.filterState,
        categoryIds: [1],
        leadTeamIds: [2],
      },
    };
    const cleared = clearLookAheadCuratedFilters(withFilters);
    expect(cleared.searchKeyword).toBe('');
    expect(cleared.filterState.categoryIds).toEqual([]);
    expect(cleared.filterState.leadTeamIds).toEqual([]);
    expect(cleared.filterState.dateRange).toEqual(
      withFilters.filterState.dateRange
    );
    expect(cleared.execMode).toBe(true);
  });

  it('sanitizeLookAheadPagePreferences clears exec mode without permission', () => {
    const prefs = {
      ...buildDefaultLookAheadPagePreferences(),
      execMode: true,
    };
    const sanitized = sanitizeLookAheadPagePreferences(prefs, {
      canExec: false,
      canUsePublishedRange: false,
    });
    expect(sanitized.execMode).toBe(false);
  });

  it('sanitizeLookAheadPagePreferences resets published preset without permission', () => {
    const prefs = buildDefaultLookAheadPagePreferences();
    const withPublished = {
      ...prefs,
      activeCuratedPreset: 'published_range' as const,
      filterState: {
        ...prefs.filterState,
        dateRange: {
          startDate: '2026-05-29',
          endDate: '2026-06-04',
          noStartDate: false,
          noEndDate: false,
        },
      },
    };
    const sanitized = sanitizeLookAheadPagePreferences(withPublished, {
      canExec: false,
      canUsePublishedRange: false,
    });
    expect(sanitized.activeCuratedPreset).toBe('today');
    expect(sanitized.filterState.dateRange.startDate).toBe(
      buildDefaultLookAheadPagePreferences().filterState.dateRange.startDate
    );
  });
});
