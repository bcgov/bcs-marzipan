import { isDeepEqual } from './utils/isDeepEqual';

/** Scheduled panel date range bounds (ISO date strings or empty). */
export interface DateRangeValue {
  startDate: string;
  endDate: string;
  noStartDate: boolean;
  noEndDate: boolean;
}

/**
 * Simple inclusive calendar-date bounds for audit filters (created / last updated).
 * Empty `startDate` or `endDate` means no bound on that side.
 */
export interface BoundedCalendarDateRange {
  startDate: string;
  endDate: string;
}

export const EMPTY_BOUNDED_CALENDAR_DATE_RANGE: BoundedCalendarDateRange = {
  startDate: '',
  endDate: '',
};

export interface ActivityFilterState {
  dateRange: DateRangeValue;
  categoryIds: number[];
  activityStatusIds: number[];
  lookAheadStatusValues: string[];
  lookAheadSectionValues: string[];
  dateConfirmedFilter: 'any' | 'confirmed' | 'tbd';
  timeConfirmedFilter: 'any' | 'confirmed' | 'tbd';
  tagIds: number[];
  /** Activity lead team IDs (OR within; AND with other dimensions). */
  leadTeamIds: number[];
  commsContactLeadUserIds: number[];
  eventPlannerLeadIds: number[];
  translationRequiredStatusIds: number[];
  translationLanguageIds: number[];
  /** Lead organization catalog ids; includes {@link LEAD_ORG_FILTER_OTHER_ID} for freeform. */
  leadOrganizationIds: number[];
  createdDateRange: BoundedCalendarDateRange;
  lastUpdatedDateRange: BoundedCalendarDateRange;
}

export type ConfirmedFilterValue = ActivityFilterState['dateConfirmedFilter'];

/** Canonical keys for `ActivityFilterState` (used to reject unknown JSON keys). */
export const ACTIVITY_FILTER_STATE_KEYS = [
  'dateRange',
  'categoryIds',
  'activityStatusIds',
  'lookAheadStatusValues',
  'lookAheadSectionValues',
  'dateConfirmedFilter',
  'timeConfirmedFilter',
  'tagIds',
  'leadTeamIds',
  'commsContactLeadUserIds',
  'eventPlannerLeadIds',
  'translationRequiredStatusIds',
  'translationLanguageIds',
  'leadOrganizationIds',
  'createdDateRange',
  'lastUpdatedDateRange',
] as const satisfies readonly (keyof ActivityFilterState)[];

/** Keys of {@link ActivityFilterState} whose values are multi-select arrays. */
export type ActivityFilterArrayStateKey = {
  [
    K in keyof ActivityFilterState
  ]: ActivityFilterState[K] extends readonly unknown[] ? K : never;
}[keyof ActivityFilterState];

const NON_ARRAY_ACTIVITY_FILTER_STATE_KEYS = new Set<keyof ActivityFilterState>(
  [
    'dateRange',
    'dateConfirmedFilter',
    'timeConfirmedFilter',
    'createdDateRange',
    'lastUpdatedDateRange',
  ]
);

/** Array-valued filter keys derived from {@link ACTIVITY_FILTER_STATE_KEYS}. */
export const ACTIVITY_FILTER_ARRAY_STATE_KEYS =
  ACTIVITY_FILTER_STATE_KEYS.filter(
    (key): key is ActivityFilterArrayStateKey =>
      !NON_ARRAY_ACTIVITY_FILTER_STATE_KEYS.has(key)
  );

const ALLOWED_FILTER_STATE_KEY_SET = new Set<string>(
  ACTIVITY_FILTER_STATE_KEYS
);

export const DEFAULT_ACTIVITY_FILTER_STATE: ActivityFilterState = {
  dateRange: {
    startDate: '',
    endDate: '',
    noStartDate: false,
    noEndDate: false,
  },
  categoryIds: [],
  activityStatusIds: [],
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
  leadOrganizationIds: [],
  createdDateRange: { ...EMPTY_BOUNDED_CALENDAR_DATE_RANGE },
  lastUpdatedDateRange: { ...EMPTY_BOUNDED_CALENDAR_DATE_RANGE },
};

/**
 * True when `state` matches the default activity table filter (no criteria).
 */
export function activityFilterStateIsDefault(
  state: ActivityFilterState
): boolean {
  return isDeepEqual(state, DEFAULT_ACTIVITY_FILTER_STATE);
}

/**
 * True when `raw` is a non-array object containing a property outside
 * `ACTIVITY_FILTER_STATE_KEYS` (fail-safe for forward compatibility).
 */
export function hasDisallowedActivityFilterStateKeys(raw: unknown): boolean {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    return false;
  }
  for (const k of Object.keys(raw)) {
    if (!ALLOWED_FILTER_STATE_KEY_SET.has(k)) return true;
  }
  return false;
}

function sanitizeIdArrayNoLookup(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[]).filter(
    (n): n is number => typeof n === 'number' && Number.isFinite(n)
  );
}

function sanitizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[]).filter(
    (s): s is string => typeof s === 'string' && s.length > 0
  );
}

function sanitizeBoundedCalendarDateRange(
  raw: unknown
): BoundedCalendarDateRange {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...EMPTY_BOUNDED_CALENDAR_DATE_RANGE };
  }
  const rec = raw as Record<string, unknown>;
  return {
    startDate: typeof rec.startDate === 'string' ? rec.startDate : '',
    endDate: typeof rec.endDate === 'string' ? rec.endDate : '',
  };
}

/**
 * Coerces persisted or API JSON into `ActivityFilterState` using the same
 * structural rules as calendar-ui `sanitizeSavedFilterPayload` when no lookup
 * validation is applied.
 */
export function coerceActivityFilterStateFromRecord(
  raw: Record<string, unknown>
): ActivityFilterState {
  const dr = raw.dateRange as Record<string, unknown> | undefined;
  const dateRange: DateRangeValue = {
    startDate: dr && typeof dr.startDate === 'string' ? dr.startDate : '',
    endDate: dr && typeof dr.endDate === 'string' ? dr.endDate : '',
    noStartDate: dr?.noStartDate === true,
    noEndDate: dr?.noEndDate === true,
  };

  const categoryIds = sanitizeIdArrayNoLookup(raw.categoryIds);
  const activityStatusIds = sanitizeIdArrayNoLookup(raw.activityStatusIds);

  const lookAheadStatusValues = sanitizeStringArray(raw.lookAheadStatusValues);
  const lookAheadSectionValues = sanitizeStringArray(
    raw.lookAheadSectionValues
  );

  const rawDateConfirmed = raw.dateConfirmedFilter;
  const dateConfirmedFilter: ActivityFilterState['dateConfirmedFilter'] =
    rawDateConfirmed === 'confirmed' || rawDateConfirmed === 'tbd'
      ? rawDateConfirmed
      : 'any';

  const rawTimeConfirmed = raw.timeConfirmedFilter;
  const timeConfirmedFilter: ActivityFilterState['timeConfirmedFilter'] =
    rawTimeConfirmed === 'confirmed' || rawTimeConfirmed === 'tbd'
      ? rawTimeConfirmed
      : 'any';

  return {
    dateRange,
    categoryIds,
    activityStatusIds,
    lookAheadStatusValues,
    lookAheadSectionValues,
    dateConfirmedFilter,
    timeConfirmedFilter,
    tagIds: sanitizeIdArrayNoLookup(raw.tagIds),
    leadTeamIds: sanitizeIdArrayNoLookup(raw.leadTeamIds),
    commsContactLeadUserIds: sanitizeIdArrayNoLookup(
      raw.commsContactLeadUserIds
    ),
    eventPlannerLeadIds: sanitizeIdArrayNoLookup(raw.eventPlannerLeadIds),
    translationRequiredStatusIds: sanitizeIdArrayNoLookup(
      raw.translationRequiredStatusIds
    ),
    translationLanguageIds: sanitizeIdArrayNoLookup(raw.translationLanguageIds),
    leadOrganizationIds: sanitizeIdArrayNoLookup(raw.leadOrganizationIds),
    createdDateRange: sanitizeBoundedCalendarDateRange(raw.createdDateRange),
    lastUpdatedDateRange: sanitizeBoundedCalendarDateRange(
      raw.lastUpdatedDateRange
    ),
  };
}
