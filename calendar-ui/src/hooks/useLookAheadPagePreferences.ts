import { useSearchParams } from 'react-router-dom';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  sanitizeLookAheadPagePreferences,
  saveLookAheadPagePreferences,
  type LookAheadPagePreferences,
} from '@/lib/lookAheadPagePreferences';
import {
  getInitialLookAheadPagePreferences,
  LOOK_AHEAD_SEARCH_SYNC_DEBOUNCE_MS,
  lookAheadPreferencesToSearchParams,
  parseLookAheadPreferencesFromSearchParams,
  stableSerializeLookAheadUrlFilterState,
} from '@/lib/lookAheadPagePreferencesParams';

export type { LookAheadPagePreferences } from '@/lib/lookAheadPagePreferences';

export function useLookAheadPagePreferences(options: {
  canExec: boolean;
  canUsePublishedRange: boolean;
}) {
  const { canExec, canUsePublishedRange } = options;
  const [searchParams, setSearchParams] = useSearchParams();
  const [preferences, setPreferencesState] = useState<LookAheadPagePreferences>(
    () =>
      getInitialLookAheadPagePreferences({
        canExec,
        canUsePublishedRange,
        searchParams,
      })
  );
  const hasUserChangedRef = useRef(false);
  const searchSyncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const lastUrlSyncRef = useRef<LookAheadPagePreferences | null>(null);
  const lastSyncedUrlRef = useRef<string | null>(null);
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  useEffect(() => {
    setPreferencesState((prev) => {
      const next = sanitizeLookAheadPagePreferences(prev, {
        canExec,
        canUsePublishedRange,
      });
      return next === prev ? prev : next;
    });
  }, [canExec, canUsePublishedRange]);

  const setPreferences = useCallback(
    (
      partial:
        | Partial<LookAheadPagePreferences>
        | ((prev: LookAheadPagePreferences) => LookAheadPagePreferences)
    ) => {
      hasUserChangedRef.current = true;
      setPreferencesState((prev) => {
        if (typeof partial === 'function') {
          return partial(prev);
        }
        return {
          ...prev,
          ...partial,
          filterState:
            partial.filterState !== undefined
              ? partial.filterState
              : prev.filterState,
        };
      });
    },
    []
  );

  const syncToUrl = useCallback(
    (prefs: LookAheadPagePreferences) => {
      lastUrlSyncRef.current = prefs;
      setSearchParams(
        (prev) => {
          const next = lookAheadPreferencesToSearchParams(prefs, prev);
          lastSyncedUrlRef.current = next.toString();
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  useEffect(() => {
    const urlKey = searchParams.toString();
    if (lastSyncedUrlRef.current === null) {
      lastSyncedUrlRef.current = urlKey;
      return;
    }
    if (lastSyncedUrlRef.current === urlKey) {
      return;
    }

    lastSyncedUrlRef.current = urlKey;
    const fromUrl = sanitizeLookAheadPagePreferences(
      parseLookAheadPreferencesFromSearchParams(searchParams, { canExec }),
      { canExec, canUsePublishedRange }
    );
    hasUserChangedRef.current = false;
    lastUrlSyncRef.current = fromUrl;
    setPreferencesState(fromUrl);
  }, [searchParams, canExec, canUsePublishedRange]);

  useEffect(() => {
    if (!hasUserChangedRef.current) return;

    saveLookAheadPagePreferences(preferences);

    const prev = lastUrlSyncRef.current;
    const onlySearchChanged =
      prev !== null &&
      prev.execMode === preferences.execMode &&
      prev.activeCuratedPreset === preferences.activeCuratedPreset &&
      prev.filtersExpanded === preferences.filtersExpanded &&
      stableSerializeLookAheadUrlFilterState(prev.filterState) ===
        stableSerializeLookAheadUrlFilterState(preferences.filterState) &&
      prev.searchKeyword !== preferences.searchKeyword;

    if (onlySearchChanged) {
      if (searchSyncTimeoutRef.current != null) {
        clearTimeout(searchSyncTimeoutRef.current);
      }
      searchSyncTimeoutRef.current = setTimeout(() => {
        searchSyncTimeoutRef.current = null;
        syncToUrl(preferencesRef.current);
      }, LOOK_AHEAD_SEARCH_SYNC_DEBOUNCE_MS);
    } else {
      if (searchSyncTimeoutRef.current != null) {
        clearTimeout(searchSyncTimeoutRef.current);
        searchSyncTimeoutRef.current = null;
      }
      syncToUrl(preferences);
    }

    return () => {
      if (searchSyncTimeoutRef.current != null) {
        clearTimeout(searchSyncTimeoutRef.current);
      }
    };
  }, [preferences, syncToUrl]);

  return { preferences, setPreferences };
}
