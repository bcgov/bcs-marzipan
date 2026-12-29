/** Align with activity list URL search debounce (calendar-ui preferences). */
export const ACTIVITY_LIST_TERMINAL_PROBE_DEBOUNCE_MS = 400;

export const TERMINAL_PROBE_MATCH_LIMIT = 25;

export type ActivityListSearchLookupIntent =
  | { kind: 'none' }
  | { kind: 'numericId'; activityId: number }
  | { kind: 'displayId'; displayId: string };

const DISPLAY_ID_PATTERN = /^([A-Za-z][A-Za-z0-9]*)-(\d+)$/;

/**
 * Detect high-confidence activity id / displayId lookup from keyword search.
 * Does not hardcode ministry prefixes (uses PREFIX-numeric shape).
 */
export function parseActivityListSearchLookupIntent(
  keyword: string
): ActivityListSearchLookupIntent {
  const trimmed = keyword.trim();
  if (trimmed === '') {
    return { kind: 'none' };
  }

  const displayMatch = DISPLAY_ID_PATTERN.exec(trimmed);
  if (displayMatch) {
    const prefix = displayMatch[1];
    const numericPart = displayMatch[2];
    const displayId = `${prefix.toUpperCase()}-${numericPart}`;
    return { kind: 'displayId', displayId };
  }

  if (/^\d+$/.test(trimmed)) {
    const activityId = Number.parseInt(trimmed, 10);
    if (Number.isSafeInteger(activityId) && activityId > 0) {
      return { kind: 'numericId', activityId };
    }
  }

  return { kind: 'none' };
}

export type ActivityListSearchTerminalBarVariant =
  | 'hidden'
  | 'offerShow'
  | 'autoShowing'
  /** User chose Show while active matches are also in the table. */
  | 'showingIncluded'
  | 'offerShowDeleted'
  | 'noMatchesAnywhere'
  | 'hiddenByStatusFilter'
  /** Historical import rows cannot match active panel filters (category, tag, etc.). */
  | 'legacyExcludedByFilters';

export interface ResolveActivityListSearchTerminalUiStateInput {
  debouncedSearchTrimmed: string;
  activeMatchCount: number;
  terminalMatchCount: number;
  terminalProbeCapped: boolean;
  userExpandedTerminal: boolean;
  userIncludeDeleted: boolean;
  barDismissedForCurrentSearch: boolean;
  canViewDeleted: boolean;
  deletedMatchCount: number;
  deletedMatchCountCapped: boolean;
  /** Probe found matches but panel status filter hides them after merge. */
  statusFilterHidesProbeMatches: boolean;
  /** All tab + past range would load legacy when filters allowed. */
  legacyWouldBeActive: boolean;
  /** Panel filters exclude legacy rows from the unified list. */
  legacyExcludedByFilters: boolean;
  /** Draft keyword differs from committed list search (debounce in flight). */
  searchPending?: boolean;
  /** List query data matches the current filter/search key. */
  listResultsReady?: boolean;
  /** Terminal probe data matches the current filter/search key. */
  probeResultsReady?: boolean;
}

export interface ActivityListSearchTerminalUiState {
  barVariant: ActivityListSearchTerminalBarVariant;
  shouldMergeTerminalRows: boolean;
  shouldMergeDeletedRows: boolean;
  /** Total terminal matches for copy (excluding deleted unless merged). */
  displayTerminalCount: number;
  terminalCountLabelCapped: boolean;
  /** Show archived/historical exclusion copy in the footer bar. */
  showLegacyExcludedFooter: boolean;
}

export function resolveActivityListSearchTerminalUiState(
  input: ResolveActivityListSearchTerminalUiStateInput
): ActivityListSearchTerminalUiState {
  const {
    debouncedSearchTrimmed,
    activeMatchCount,
    terminalMatchCount,
    terminalProbeCapped,
    userExpandedTerminal,
    userIncludeDeleted,
    barDismissedForCurrentSearch,
    canViewDeleted,
    deletedMatchCount,
    deletedMatchCountCapped,
    statusFilterHidesProbeMatches,
    legacyWouldBeActive,
    legacyExcludedByFilters,
    searchPending = false,
    listResultsReady = true,
    probeResultsReady = true,
  } = input;

  const emptySearch = debouncedSearchTrimmed === '';
  const searchTotalsReliable =
    !searchPending && listResultsReady && probeResultsReady;
  const showLegacyExcludedMessage =
    legacyWouldBeActive &&
    legacyExcludedByFilters &&
    !barDismissedForCurrentSearch;
  const displayTerminalCount = terminalMatchCount;
  const terminalCountLabelCapped = terminalProbeCapped;
  const hasTerminal = terminalMatchCount > 0;
  const hasDeleted =
    canViewDeleted &&
    (deletedMatchCount > 0 || deletedMatchCountCapped) &&
    !userIncludeDeleted;

  if (showLegacyExcludedMessage && emptySearch) {
    return {
      barVariant: 'legacyExcludedByFilters',
      shouldMergeTerminalRows: false,
      shouldMergeDeletedRows: false,
      displayTerminalCount: 0,
      terminalCountLabelCapped: false,
      showLegacyExcludedFooter: true,
    };
  }

  const legacyFooter = showLegacyExcludedMessage;

  const autoMerge =
    searchTotalsReliable &&
    !emptySearch &&
    hasTerminal &&
    activeMatchCount === 0 &&
    !statusFilterHidesProbeMatches;
  const shouldMergeTerminalRows =
    !emptySearch &&
    hasTerminal &&
    (userExpandedTerminal || autoMerge) &&
    !statusFilterHidesProbeMatches;
  const shouldMergeDeletedRows =
    shouldMergeTerminalRows && userIncludeDeleted && canViewDeleted;

  if (emptySearch) {
    return {
      barVariant: 'hidden',
      shouldMergeTerminalRows: false,
      shouldMergeDeletedRows: false,
      displayTerminalCount: 0,
      terminalCountLabelCapped: false,
      showLegacyExcludedFooter: legacyFooter,
    };
  }

  if (barDismissedForCurrentSearch) {
    return {
      barVariant: 'hidden',
      shouldMergeTerminalRows,
      shouldMergeDeletedRows,
      displayTerminalCount,
      terminalCountLabelCapped,
      showLegacyExcludedFooter: legacyFooter,
    };
  }

  if (statusFilterHidesProbeMatches && hasTerminal) {
    return {
      barVariant: 'hiddenByStatusFilter',
      shouldMergeTerminalRows: false,
      shouldMergeDeletedRows: false,
      displayTerminalCount,
      terminalCountLabelCapped,
      showLegacyExcludedFooter: legacyFooter,
    };
  }

  if (!hasTerminal && deletedMatchCount === 0 && !deletedMatchCountCapped) {
    if (
      searchTotalsReliable &&
      debouncedSearchTrimmed !== '' &&
      activeMatchCount === 0
    ) {
      return {
        barVariant: 'noMatchesAnywhere',
        shouldMergeTerminalRows: false,
        shouldMergeDeletedRows: false,
        displayTerminalCount: 0,
        terminalCountLabelCapped: false,
        showLegacyExcludedFooter: legacyFooter,
      };
    }
    return {
      barVariant: 'hidden',
      shouldMergeTerminalRows: false,
      shouldMergeDeletedRows: false,
      displayTerminalCount: 0,
      terminalCountLabelCapped: false,
      showLegacyExcludedFooter: legacyFooter,
    };
  }

  if (shouldMergeTerminalRows && autoMerge && !userExpandedTerminal) {
    return {
      barVariant: 'autoShowing',
      shouldMergeTerminalRows: true,
      shouldMergeDeletedRows,
      displayTerminalCount,
      terminalCountLabelCapped,
      showLegacyExcludedFooter: legacyFooter,
    };
  }

  if (shouldMergeTerminalRows && userExpandedTerminal) {
    const barVariant: ActivityListSearchTerminalBarVariant =
      activeMatchCount > 0 ? 'showingIncluded' : 'autoShowing';
    return {
      barVariant,
      shouldMergeTerminalRows: true,
      shouldMergeDeletedRows,
      displayTerminalCount,
      terminalCountLabelCapped,
      showLegacyExcludedFooter: legacyFooter,
    };
  }

  if (hasTerminal && activeMatchCount > 0) {
    const variant: ActivityListSearchTerminalBarVariant = hasDeleted
      ? 'offerShowDeleted'
      : 'offerShow';
    return {
      barVariant: variant,
      shouldMergeTerminalRows: false,
      shouldMergeDeletedRows: false,
      displayTerminalCount,
      terminalCountLabelCapped,
      showLegacyExcludedFooter: legacyFooter,
    };
  }

  if (hasDeleted) {
    return {
      barVariant: 'offerShowDeleted',
      shouldMergeTerminalRows: false,
      shouldMergeDeletedRows: false,
      displayTerminalCount,
      terminalCountLabelCapped,
      showLegacyExcludedFooter: legacyFooter,
    };
  }

  return {
    barVariant: 'hidden',
    shouldMergeTerminalRows,
    shouldMergeDeletedRows,
    displayTerminalCount,
    terminalCountLabelCapped,
    showLegacyExcludedFooter: legacyFooter,
  };
}

export function formatTerminalMatchCountForBar(
  count: number,
  capped: boolean
): string {
  if (capped && count >= TERMINAL_PROBE_MATCH_LIMIT) {
    return `${TERMINAL_PROBE_MATCH_LIMIT}+`;
  }
  return String(count);
}

/** Deleted match label for the terminal bar (exact count or "many" when capped). */
export function formatDeletedMatchCountForBar(
  count: number,
  capped: boolean
): string {
  if (capped) {
    return 'many';
  }
  return String(count);
}

export const ACTIVITY_LIST_LEGACY_EXCLUDED_FOOTER_MESSAGE =
  'Archived activities cannot be shown.';
