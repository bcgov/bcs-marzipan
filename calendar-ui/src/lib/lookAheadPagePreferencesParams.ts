import {
  DEFAULT_ACTIVITY_FILTER_STATE,
  type ActivityFilterState,
} from '@corpcal/shared';
import type { LookAheadCuratedPresetId } from '@corpcal/shared/reports/look-ahead';
import { parseIdListFromQueryParam } from '@corpcal/shared/schemas';

import {
  buildDefaultLookAheadPagePreferences,
  LOOK_AHEAD_PAGE_PREFERENCES_KEY,
  sanitizeLookAheadPagePreferences,
  type LookAheadPagePreferences,
} from './lookAheadPagePreferences';

export const LOOK_AHEAD_SEARCH_SYNC_DEBOUNCE_MS = 400;

/** Stable compare for URL-synced filter fields (order-independent ID lists). */
export function stableSerializeLookAheadUrlFilterState(
  filterState: ActivityFilterState
): string {
  const { dateRange, categoryIds, leadTeamIds } = filterState;
  return JSON.stringify({
    dateRange: {
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      noStartDate: dateRange.noStartDate,
      noEndDate: dateRange.noEndDate,
    },
    categoryIds: [...categoryIds].sort((a, b) => a - b),
    leadTeamIds: [...leadTeamIds].sort((a, b) => a - b),
  });
}

const URL_PARAM_SEARCH = 'search';
const URL_PARAM_DATE_FROM = 'dateFrom';
const URL_PARAM_DATE_TO = 'dateTo';
const URL_PARAM_NO_START = 'noStart';
const URL_PARAM_NO_END = 'noEnd';
const URL_PARAM_CATEGORY = 'category';
const URL_PARAM_LEAD_TEAM = 'leadTeam';
const URL_PARAM_EXEC = 'exec';
const URL_PARAM_PRESET = 'preset';

const LOOK_AHEAD_KNOWN_PARAMS = [
  URL_PARAM_SEARCH,
  URL_PARAM_DATE_FROM,
  URL_PARAM_DATE_TO,
  URL_PARAM_NO_START,
  URL_PARAM_NO_END,
  URL_PARAM_CATEGORY,
  URL_PARAM_LEAD_TEAM,
  URL_PARAM_EXEC,
  URL_PARAM_PRESET,
] as const;

function hasAnyKnownLookAheadParam(searchParams: URLSearchParams): boolean {
  return LOOK_AHEAD_KNOWN_PARAMS.some((key) => searchParams.has(key));
}

function parseBool(value: string | null): boolean | null {
  if (value === null || value === '') return null;
  const lower = value.toLowerCase();
  if (lower === 'true' || lower === '1') return true;
  if (lower === 'false' || lower === '0') return false;
  return null;
}

function parsePreset(
  value: string | null
): LookAheadCuratedPresetId | null | undefined {
  if (value === null || value === '') return undefined;
  if (
    value === 'today' ||
    value === 'published_range' ||
    value === 'inclusive7' ||
    value === 'inclusive14' ||
    value === 'inclusive30'
  ) {
    return value;
  }
  return undefined;
}

export function parseLookAheadPreferencesFromSearchParams(
  searchParams: URLSearchParams,
  flags: { canExec: boolean }
): LookAheadPagePreferences {
  const defaults = buildDefaultLookAheadPagePreferences();
  const searchKeyword = searchParams.get(URL_PARAM_SEARCH)?.trim() ?? '';
  const categoryIds = parseIdListFromQueryParam(
    searchParams.get(URL_PARAM_CATEGORY)
  );
  const leadTeamIds = parseIdListFromQueryParam(
    searchParams.get(URL_PARAM_LEAD_TEAM)
  );
  const dateFrom = searchParams.get(URL_PARAM_DATE_FROM);
  const dateTo = searchParams.get(URL_PARAM_DATE_TO);
  const noStart = parseBool(searchParams.get(URL_PARAM_NO_START));
  const noEnd = parseBool(searchParams.get(URL_PARAM_NO_END));
  const execParsed = parseBool(searchParams.get(URL_PARAM_EXEC));
  const execMode = execParsed !== null ? execParsed && flags.canExec : false;
  const presetParsed = parsePreset(searchParams.get(URL_PARAM_PRESET));

  const dateRange = { ...defaults.filterState.dateRange };
  if (dateFrom) dateRange.startDate = dateFrom;
  if (dateTo) dateRange.endDate = dateTo;
  if (noStart !== null) dateRange.noStartDate = noStart;
  if (noEnd !== null) dateRange.noEndDate = noEnd;

  const prefs: LookAheadPagePreferences = {
    ...defaults,
    searchKeyword,
    execMode: flags.canExec ? execMode : false,
    activeCuratedPreset:
      presetParsed !== undefined ? presetParsed : defaults.activeCuratedPreset,
    filterState: {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      dateRange,
      categoryIds,
      leadTeamIds,
    },
  };

  return prefs;
}

export function lookAheadPreferencesToSearchParams(
  prefs: LookAheadPagePreferences,
  prev: URLSearchParams
): URLSearchParams {
  const next = new URLSearchParams(prev);
  for (const key of LOOK_AHEAD_KNOWN_PARAMS) {
    next.delete(key);
  }

  const f = prefs.filterState;
  if (prefs.searchKeyword.trim()) {
    next.set(URL_PARAM_SEARCH, prefs.searchKeyword.trim());
  }
  if (f.dateRange.startDate) {
    next.set(URL_PARAM_DATE_FROM, f.dateRange.startDate);
  }
  if (f.dateRange.endDate) {
    next.set(URL_PARAM_DATE_TO, f.dateRange.endDate);
  }
  if (f.dateRange.noStartDate) {
    next.set(URL_PARAM_NO_START, 'true');
  }
  if (f.dateRange.noEndDate) {
    next.set(URL_PARAM_NO_END, 'true');
  }
  if (f.categoryIds.length > 0) {
    next.set(URL_PARAM_CATEGORY, f.categoryIds.join(','));
  }
  if (f.leadTeamIds.length > 0) {
    next.set(URL_PARAM_LEAD_TEAM, f.leadTeamIds.join(','));
  }
  if (prefs.execMode) {
    next.set(URL_PARAM_EXEC, 'true');
  }
  if (prefs.activeCuratedPreset) {
    next.set(URL_PARAM_PRESET, prefs.activeCuratedPreset);
  }

  return next;
}

function loadLookAheadFromSessionStorage(): LookAheadPagePreferences | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(LOOK_AHEAD_PAGE_PREFERENCES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LookAheadPagePreferences>;
    const defaults = buildDefaultLookAheadPagePreferences();
    return {
      ...defaults,
      ...parsed,
      filterState: {
        ...defaults.filterState,
        ...parsed.filterState,
        dateRange: {
          ...defaults.filterState.dateRange,
          ...parsed.filterState?.dateRange,
        },
      },
    };
  } catch {
    return null;
  }
}

export function getInitialLookAheadPagePreferences(flags: {
  canExec: boolean;
  canUsePublishedRange: boolean;
  searchParams: URLSearchParams;
}): LookAheadPagePreferences {
  if (hasAnyKnownLookAheadParam(flags.searchParams)) {
    return sanitizeLookAheadPagePreferences(
      parseLookAheadPreferencesFromSearchParams(flags.searchParams, {
        canExec: flags.canExec,
      }),
      flags
    );
  }

  const stored = loadLookAheadFromSessionStorage();
  if (stored) {
    return sanitizeLookAheadPagePreferences(stored, flags);
  }

  const defaults = buildDefaultLookAheadPagePreferences();
  return sanitizeLookAheadPagePreferences(
    {
      ...defaults,
      execMode: flags.canExec ? true : false,
    },
    flags
  );
}
