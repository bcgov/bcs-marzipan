import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

import {
  ActivityTablePreferencesProvider,
  getStoredActivityListSearch,
  useActivityTablePreferences,
  type ActivityTablePreferences,
} from './useActivityTablePreferences';

function preferencesHookWrapper({ children }: { children: ReactNode }) {
  return (
    <ActivityTablePreferencesProvider>
      {children}
    </ActivityTablePreferencesProvider>
  );
}

const STORAGE_KEY = 'activityTablePreferences' as const;

const mockSetSearchParams = vi.fn();
let mockSearchParams: URLSearchParams;

function applySearchParamsUpdate(
  updater: unknown,
  prev: URLSearchParams
): URLSearchParams {
  if (typeof updater === 'function') {
    return updater(prev) as URLSearchParams;
  }
  return new URLSearchParams(updater as Record<string, string>);
}

vi.mock('react-router-dom', () => ({
  useSearchParams: () => [mockSearchParams, mockSetSearchParams],
}));

const sessionStorageGet = vi.fn();
const sessionStorageSet = vi.fn();

function makeMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => {
      const result = sessionStorageGet(key);
      return result !== undefined ? result : (store.get(key) ?? null);
    },
    setItem: (key: string, value: string) => {
      sessionStorageSet(key, value);
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
    key: () => null,
    get length() {
      return store.size;
    },
  };
}

describe('useActivityTablePreferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
    mockSetSearchParams.mockImplementation((updater) => {
      mockSearchParams = applySearchParamsUpdate(
        updater,
        new URLSearchParams(mockSearchParams)
      );
    });
    Object.defineProperty(window, 'sessionStorage', {
      value: makeMockStorage(),
      writable: true,
    });
    sessionStorageGet.mockReturnValue(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('initial preferences', () => {
    it('returns defaults when URL has no known params and storage is empty', () => {
      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      expect(result.current.preferences.sortKey).toBe('startDate');
      expect(result.current.preferences.sortDirection).toBe('asc');
      expect(result.current.preferences.pageSize).toBe(25);
      expect(result.current.preferences.searchKeyword).toBe('');
      expect(result.current.preferences.filterState).toEqual(
        expect.objectContaining({
          categoryIds: [],
          activityStatusIds: [],
          tagIds: [],
          dateConfirmedFilter: 'any',
          timeConfirmedFilter: 'any',
        })
      );
    });

    it('parses sort and dir from URL when present', () => {
      mockSearchParams = new URLSearchParams('sort=lastUpdated&dir=asc');

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      expect(result.current.preferences.sortKey).toBe('lastUpdated');
      expect(result.current.preferences.sortDirection).toBe('asc');
    });

    it('falls back to default sort when URL sort is invalid', () => {
      mockSearchParams = new URLSearchParams('sort=invalidKey&dir=asc');

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      expect(result.current.preferences.sortKey).toBe('startDate');
      expect(result.current.preferences.sortDirection).toBe('asc');
    });

    it('parses pageSize from URL and clamps to valid range', () => {
      mockSearchParams = new URLSearchParams('sort=startDate&pageSize=25');

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      expect(result.current.preferences.pageSize).toBe(25);
    });

    it('falls back to default pageSize when URL pageSize is invalid', () => {
      mockSearchParams = new URLSearchParams('sort=startDate&pageSize=999');

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      expect(result.current.preferences.pageSize).toBe(25);
    });

    it('parses search from URL', () => {
      mockSearchParams = new URLSearchParams('sort=startDate&search=foo+bar');

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      expect(result.current.preferences.searchKeyword).toBe('foo bar');
    });

    it('parses filter state from URL (date range, category, status, tag)', () => {
      mockSearchParams = new URLSearchParams(
        'sort=startDate&dateFrom=2025-01-01&dateTo=2025-01-31&category=1,2&status=1,2&tag=10,20'
      );

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      const f = result.current.preferences.filterState;
      expect(f.dateRange.startDate).toBe('2025-01-01');
      expect(f.dateRange.endDate).toBe('2025-01-31');
      expect(f.categoryIds).toEqual([1, 2]);
      expect(f.activityStatusIds).toEqual([1, 2]);
      expect(f.tagIds).toEqual([10, 20]);
    });

    it('parses lead filter ids from URL', () => {
      mockSearchParams = new URLSearchParams(
        'sort=startDate&leadTeam=5,6&commsLead=7&eventPlanner=8,9'
      );

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      const f = result.current.preferences.filterState;
      expect(f.leadTeamIds).toEqual([5, 6]);
      expect(f.commsContactLeadUserIds).toEqual([7]);
      expect(f.eventPlannerLeadIds).toEqual([8, 9]);
    });

    it('parses confirmed filters from URL', () => {
      mockSearchParams = new URLSearchParams(
        'sort=startDate&dateConfirmed=confirmed&timeConfirmed=tbd'
      );

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      expect(result.current.preferences.filterState.dateConfirmedFilter).toBe(
        'confirmed'
      );
      expect(result.current.preferences.filterState.timeConfirmedFilter).toBe(
        'tbd'
      );
    });

    it('uses sessionStorage when URL has no known params', () => {
      const stored: ActivityTablePreferences = {
        sortKey: 'lastUpdated',
        sortDirection: 'asc',
        pageSize: 25,
        searchKeyword: 'stored search',
        filterState: {
          dateRange: {
            startDate: '2025-02-01',
            endDate: '2025-02-28',
            noStartDate: false,
            noEndDate: false,
          },
          categoryIds: [1],
          activityStatusIds: [1],
          lookAheadStatusValues: [],
          lookAheadSectionValues: [],
          dateConfirmedFilter: 'any',
          timeConfirmedFilter: 'any',
          tagIds: [],
          leadTeamIds: [],
          commsContactLeadUserIds: [],
          eventPlannerLeadIds: [],
          translationRequiredStatusIds: [],
          translationLanguageIds: [],
        },
      };
      sessionStorageGet.mockImplementation((key: string) =>
        key === STORAGE_KEY ? JSON.stringify(stored) : null
      );

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      expect(result.current.preferences.sortKey).toBe('lastUpdated');
      expect(result.current.preferences.sortDirection).toBe('asc');
      expect(result.current.preferences.pageSize).toBe(25);
      expect(result.current.preferences.searchKeyword).toBe('stored search');
      expect(result.current.preferences.filterState.dateRange.startDate).toBe(
        '2025-02-01'
      );
      expect(result.current.preferences.filterState.categoryIds).toEqual([1]);
    });

    it('ignores sessionStorage when URL has any known param', () => {
      const stored = {
        sortKey: 'lastUpdated',
        sortDirection: 'asc',
        pageSize: 25,
        searchKeyword: 'stored',
        filterState: {
          dateRange: {
            startDate: '',
            endDate: '',
            noStartDate: false,
            noEndDate: false,
          },
          categoryIds: [] as number[],
          activityStatusIds: [] as number[],
          lookAheadStatusValues: [] as string[],
          lookAheadSectionValues: [] as string[],
          dateConfirmedFilter: 'any' as const,
          timeConfirmedFilter: 'any' as const,
          tagIds: [] as number[],
          leadTeamIds: [] as number[],
          commsContactLeadUserIds: [] as number[],
          eventPlannerLeadIds: [] as number[],
          translationRequiredStatusIds: [],
          translationLanguageIds: [],
        },
      };
      sessionStorageGet.mockImplementation((key: string) =>
        key === STORAGE_KEY ? JSON.stringify(stored) : null
      );
      mockSearchParams = new URLSearchParams('sort=startDate');

      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      expect(result.current.preferences.sortKey).toBe('startDate');
      expect(result.current.preferences.searchKeyword).toBe('');
    });
  });

  describe('URL sync across hook instances', () => {
    it('does not rehydrate when only non-preference params such as report change', () => {
      vi.useFakeTimers();
      mockSearchParams = new URLSearchParams('sort=startDate');
      const { result, rerender } = renderHook(
        () => useActivityTablePreferences(),
        { wrapper: preferencesHookWrapper }
      );

      act(() => {
        result.current.setPreferences({ searchKeyword: 'debounced' });
      });
      expect(result.current.preferences.searchKeyword).toBe('debounced');

      mockSearchParams = new URLSearchParams('sort=startDate&report=planning');
      rerender();

      expect(result.current.preferences.searchKeyword).toBe('debounced');
    });

    it('updates state when search params change without setPreferences', () => {
      const { result, rerender } = renderHook(
        () => useActivityTablePreferences(),
        { wrapper: preferencesHookWrapper }
      );

      expect(result.current.preferences.searchKeyword).toBe('');

      mockSearchParams = new URLSearchParams(
        'sort=startDate&search=Minister&category=2&status=3'
      );
      rerender();

      expect(result.current.preferences.searchKeyword).toBe('Minister');
      expect(result.current.preferences.filterState.categoryIds).toEqual([2]);
      expect(result.current.preferences.filterState.activityStatusIds).toEqual([
        3,
      ]);
    });
  });

  describe('setPreferences', () => {
    it('updates preferences and writes to sessionStorage', () => {
      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      act(() => {
        result.current.setPreferences({
          sortKey: 'lastUpdated',
          sortDirection: 'asc',
          pageSize: 50,
        });
      });

      expect(result.current.preferences.sortKey).toBe('lastUpdated');
      expect(result.current.preferences.sortDirection).toBe('asc');
      expect(result.current.preferences.pageSize).toBe(50);

      expect(sessionStorageSet).toHaveBeenCalledWith(
        STORAGE_KEY,
        expect.stringContaining('"sortKey":"lastUpdated"')
      );
    });

    it('syncs to URL immediately when non-search preference changes', () => {
      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      act(() => {
        result.current.setPreferences({ sortKey: 'activityId' });
      });

      expect(mockSearchParams.get('sort')).toBe('activityId');
    });

    it('preserves unrelated URL params such as report when syncing preferences', () => {
      mockSearchParams = new URLSearchParams('report=planning&sort=startDate');
      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      act(() => {
        result.current.setPreferences({ sortKey: 'lastUpdated' });
      });

      expect(mockSearchParams.get('report')).toBe('planning');
      expect(mockSearchParams.get('sort')).toBe('lastUpdated');
    });

    it('setPreferencesClosingReport cancels pending debounced search sync from other hook instances', () => {
      vi.useFakeTimers();
      mockSearchParams = new URLSearchParams('sort=startDate');
      const { result: tableHook } = renderHook(
        () => useActivityTablePreferences(),
        { wrapper: preferencesHookWrapper }
      );
      const { result: pageHook } = renderHook(
        () => useActivityTablePreferences(),
        { wrapper: preferencesHookWrapper }
      );

      act(() => {
        tableHook.current.setPreferences({ sortKey: 'lastUpdated' });
      });
      act(() => {
        tableHook.current.setPreferences({ searchKeyword: 'stale-table' });
      });
      mockSetSearchParams.mockClear();

      act(() => {
        pageHook.current.setPreferencesClosingReport({
          filterState: pageHook.current.preferences.filterState,
          searchKeyword: 'from-report',
        });
      });
      expect(mockSearchParams.get('search')).toBe('from-report');

      mockSetSearchParams.mockClear();
      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(mockSetSearchParams).not.toHaveBeenCalled();
    });

    it('setPreferencesClosingReport writes filters and clears report in one URL update', () => {
      mockSearchParams = new URLSearchParams('report=planning&sort=startDate');
      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      act(() => {
        result.current.setPreferencesClosingReport({
          filterState: result.current.preferences.filterState,
          searchKeyword: 'from-report',
        });
      });

      expect(mockSearchParams.get('report')).toBeNull();
      expect(mockSearchParams.get('search')).toBe('from-report');
      expect(mockSetSearchParams).toHaveBeenCalledTimes(1);
    });

    it('syncs lead filter ids to URL when filter state changes', () => {
      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      act(() => {
        result.current.setPreferences({
          filterState: {
            ...result.current.preferences.filterState,
            leadTeamIds: [12],
            commsContactLeadUserIds: [34],
            eventPlannerLeadIds: [56],
          },
        });
      });

      expect(mockSearchParams.get('leadTeam')).toBe('12');
      expect(mockSearchParams.get('commsLead')).toBe('34');
      expect(mockSearchParams.get('eventPlanner')).toBe('56');
    });
  });

  describe('debounced URL sync for search', () => {
    it('debounces URL update when only searchKeyword changes', () => {
      vi.useFakeTimers();
      mockSearchParams = new URLSearchParams('sort=startDate');
      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      act(() => {
        result.current.setPreferences({ sortKey: 'lastUpdated' });
      });
      expect(mockSetSearchParams).toHaveBeenCalled();
      mockSetSearchParams.mockClear();

      act(() => {
        result.current.setPreferences({ searchKeyword: 'foo' });
      });
      expect(mockSetSearchParams).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(mockSearchParams.get('search')).toBe('foo');
    });

    it('preserves report param when debounced search sync runs', () => {
      vi.useFakeTimers();
      mockSearchParams = new URLSearchParams(
        'report=custom&sort=startDate&dir=asc'
      );
      const { result } = renderHook(() => useActivityTablePreferences(), {
        wrapper: preferencesHookWrapper,
      });

      act(() => {
        result.current.setPreferences({ searchKeyword: 'delayed' });
      });
      act(() => {
        vi.advanceTimersByTime(400);
      });

      expect(mockSearchParams.get('report')).toBe('custom');
      expect(mockSearchParams.get('search')).toBe('delayed');
    });
  });
});

describe('getStoredActivityListSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'sessionStorage', {
      value: makeMockStorage(),
      writable: true,
    });
    sessionStorageGet.mockReturnValue(null);
  });

  it('returns empty string when storage has no preferences', () => {
    expect(getStoredActivityListSearch()).toBe('');
  });

  it('returns query string from stored preferences', () => {
    const stored = {
      sortKey: 'lastUpdated',
      sortDirection: 'desc',
      pageSize: 10,
      searchKeyword: '',
      filterState: {
        dateRange: {
          startDate: '',
          endDate: '',
          noStartDate: false,
          noEndDate: false,
        },
        categoryIds: [] as number[],
        activityStatusIds: [] as number[],
        lookAheadStatusValues: [] as string[],
        lookAheadSectionValues: [] as string[],
        dateConfirmedFilter: 'any' as const,
        timeConfirmedFilter: 'any' as const,
        tagIds: [] as number[],
        leadTeamIds: [] as number[],
        commsContactLeadUserIds: [] as number[],
        eventPlannerLeadIds: [] as number[],
        translationRequiredStatusIds: [],
        translationLanguageIds: [],
      },
    };
    sessionStorageGet.mockImplementation((key: string) =>
      key === 'activityTablePreferences' ? JSON.stringify(stored) : null
    );

    const result = getStoredActivityListSearch();
    expect(result).toContain('sort=lastUpdated');
    expect(result).toContain('dir=desc');
    expect(result.startsWith('?')).toBe(true);
  });
});
