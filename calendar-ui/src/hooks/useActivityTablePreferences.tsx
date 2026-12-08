import { useSearchParams } from 'react-router-dom';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';

import { applyActivityListPreferencesClosingReport } from '@/lib/activity-list-report-params';
import {
  applyPreferencesToSearchParams,
  getInitialPreferences,
  SEARCH_SYNC_DEBOUNCE_MS,
  snapshotActivityTablePreferenceParams,
  STORAGE_KEY,
  type ActivityTablePreferences,
} from '@/lib/activityTablePreferencesParams';

export type { ActivityTablePreferences } from '@/lib/activityTablePreferencesParams';
export { getStoredActivityListSearch } from '@/lib/activityTablePreferencesParams';

function preferencesSnapshot(prefs: ActivityTablePreferences): string {
  return JSON.stringify(prefs);
}

type PendingSearchUrlSync = {
  timeoutId: ReturnType<typeof setTimeout>;
  getPreferences: () => ActivityTablePreferences;
  sync: (prefs: ActivityTablePreferences) => void;
};

let pendingSearchUrlSync: PendingSearchUrlSync | null = null;

/** Cancels debounced search→URL writes from any hook instance (e.g. before report close commit). */
export function cancelPendingActivityTableSearchUrlSync(): void {
  if (pendingSearchUrlSync != null) {
    clearTimeout(pendingSearchUrlSync.timeoutId);
    pendingSearchUrlSync = null;
  }
}

function scheduleDebouncedSearchUrlSync(
  getPreferences: () => ActivityTablePreferences,
  sync: (prefs: ActivityTablePreferences) => void
): void {
  cancelPendingActivityTableSearchUrlSync();
  const timeoutId = setTimeout(() => {
    const pending = pendingSearchUrlSync;
    pendingSearchUrlSync = null;
    if (pending) {
      pending.sync(pending.getPreferences());
    }
  }, SEARCH_SYNC_DEBOUNCE_MS);
  pendingSearchUrlSync = { timeoutId, getPreferences, sync };
}

function mergeActivityTablePreferences(
  prev: ActivityTablePreferences,
  partial: Partial<ActivityTablePreferences>
): ActivityTablePreferences {
  return {
    ...prev,
    ...partial,
    filterState:
      partial.filterState !== undefined
        ? partial.filterState
        : prev.filterState,
  };
}

export type ActivityTablePreferencesContextValue = {
  preferences: ActivityTablePreferences;
  setPreferences: (partial: Partial<ActivityTablePreferences>) => void;
  /** Clears the report URL param while applying filter/search preferences. */
  setPreferencesClosingReport: (
    partial: Pick<ActivityTablePreferences, 'filterState' | 'searchKeyword'>
  ) => void;
};

const ActivityTablePreferencesContext =
  createContext<ActivityTablePreferencesContextValue | null>(null);

function useActivityTablePreferencesState(): ActivityTablePreferencesContextValue {
  const [searchParams, setSearchParams] = useSearchParams();
  const [preferences, setPreferencesState] = useState<ActivityTablePreferences>(
    () => getInitialPreferences(searchParams)
  );
  const hasUserChangedRef = useRef(false);
  const skipNextUrlParseRef = useRef(false);
  const lastUrlSyncRef = useRef<ActivityTablePreferences | null>(null);
  const preferenceParamsSnapshotRef = useRef(
    snapshotActivityTablePreferenceParams(searchParams)
  );
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const skipNextPreferenceUrlSyncRef = useRef(false);

  const setPreferences = useCallback(
    (partial: Partial<ActivityTablePreferences>) => {
      hasUserChangedRef.current = true;
      setPreferencesState((prev) =>
        mergeActivityTablePreferences(prev, partial)
      );
    },
    []
  );

  const setPreferencesClosingReport = useCallback(
    (
      partial: Pick<ActivityTablePreferences, 'filterState' | 'searchKeyword'>
    ) => {
      hasUserChangedRef.current = true;
      const next = mergeActivityTablePreferences(
        preferencesRef.current,
        partial
      );
      cancelPendingActivityTableSearchUrlSync();
      skipNextPreferenceUrlSyncRef.current = true;
      lastUrlSyncRef.current = next;
      skipNextUrlParseRef.current = true;
      setPreferencesState(next);
      setSearchParams(
        (prevParams) =>
          applyActivityListPreferencesClosingReport(prevParams, next),
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const syncToUrl = useCallback(
    (prefs: ActivityTablePreferences) => {
      lastUrlSyncRef.current = prefs;
      skipNextUrlParseRef.current = true;
      setSearchParams((prev) => applyPreferencesToSearchParams(prev, prefs), {
        replace: true,
      });
    },
    [setSearchParams]
  );

  /** Keep every hook instance aligned when activity-preference URL params change. */
  useEffect(() => {
    const paramsSnapshot = snapshotActivityTablePreferenceParams(searchParams);

    if (skipNextUrlParseRef.current) {
      skipNextUrlParseRef.current = false;
      preferenceParamsSnapshotRef.current = paramsSnapshot;
      return;
    }

    if (paramsSnapshot === preferenceParamsSnapshotRef.current) {
      return;
    }

    preferenceParamsSnapshotRef.current = paramsSnapshot;
    const fromUrl = getInitialPreferences(searchParams);
    const current = preferencesRef.current;
    if (preferencesSnapshot(fromUrl) === preferencesSnapshot(current)) {
      return;
    }
    lastUrlSyncRef.current = fromUrl;
    setPreferencesState(fromUrl);
  }, [searchParams]);

  useEffect(() => {
    if (!hasUserChangedRef.current) return;

    if (skipNextPreferenceUrlSyncRef.current) {
      skipNextPreferenceUrlSyncRef.current = false;
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
        } catch {
          // ignore
        }
      }
      return;
    }

    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
      } catch {
        // ignore
      }
    }

    const prev = lastUrlSyncRef.current;
    const onlySearchChanged =
      prev !== null &&
      prev.sortKey === preferences.sortKey &&
      prev.sortDirection === preferences.sortDirection &&
      prev.pageSize === preferences.pageSize &&
      JSON.stringify(prev.filterState) ===
        JSON.stringify(preferences.filterState) &&
      prev.searchKeyword !== preferences.searchKeyword;

    if (onlySearchChanged) {
      scheduleDebouncedSearchUrlSync(() => preferencesRef.current, syncToUrl);
    } else {
      cancelPendingActivityTableSearchUrlSync();
      syncToUrl(preferences);
    }
  }, [preferences, syncToUrl]);

  return useMemo(
    () => ({
      preferences,
      setPreferences,
      setPreferencesClosingReport,
    }),
    [preferences, setPreferences, setPreferencesClosingReport]
  );
}

/**
 * Supplies a single activity list preferences store for the table and report dialog.
 */
export function ActivityTablePreferencesProvider({
  children,
}: {
  children: ReactNode;
}): ReactElement {
  const value = useActivityTablePreferencesState();
  return (
    <ActivityTablePreferencesContext.Provider value={value}>
      {children}
    </ActivityTablePreferencesContext.Provider>
  );
}

/**
 * Reads activity table sort/filter preferences from {@link ActivityTablePreferencesProvider}.
 */
export function useActivityTablePreferences(): ActivityTablePreferencesContextValue {
  const context = useContext(ActivityTablePreferencesContext);
  if (context == null) {
    throw new Error(
      'useActivityTablePreferences must be used within ActivityTablePreferencesProvider'
    );
  }
  return context;
}
