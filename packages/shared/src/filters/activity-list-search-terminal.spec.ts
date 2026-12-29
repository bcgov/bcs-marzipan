import { describe, expect, it } from 'vitest';

import {
  formatTerminalMatchCountForBar,
  parseActivityListSearchLookupIntent,
  resolveActivityListSearchTerminalUiState,
  TERMINAL_PROBE_MATCH_LIMIT,
} from './activity-list-search-terminal';

describe('parseActivityListSearchLookupIntent', () => {
  it('parses displayId with variable prefix', () => {
    expect(parseActivityListSearchLookupIntent('gcpe-000123')).toEqual({
      kind: 'displayId',
      displayId: 'GCPE-000123',
    });
  });

  it('parses numeric activity id', () => {
    expect(parseActivityListSearchLookupIntent('42')).toEqual({
      kind: 'numericId',
      activityId: 42,
    });
  });

  it('returns none for general text', () => {
    expect(parseActivityListSearchLookupIntent('Victoria summit')).toEqual({
      kind: 'none',
    });
  });
});

describe('resolveActivityListSearchTerminalUiState', () => {
  const base = {
    debouncedSearchTrimmed: 'gcpe-1',
    terminalProbeCapped: false,
    userExpandedTerminal: false,
    userIncludeDeleted: false,
    barDismissedForCurrentSearch: false,
    canViewDeleted: false,
    deletedMatchCount: 0,
    deletedMatchCountCapped: false,
    statusFilterHidesProbeMatches: false,
    legacyWouldBeActive: false,
    legacyExcludedByFilters: false,
  };

  it('offers show when active and terminal both match', () => {
    const state = resolveActivityListSearchTerminalUiState({
      ...base,
      activeMatchCount: 2,
      terminalMatchCount: 1,
    });
    expect(state.barVariant).toBe('offerShow');
    expect(state.shouldMergeTerminalRows).toBe(false);
  });

  it('auto-merges when no active matches', () => {
    const state = resolveActivityListSearchTerminalUiState({
      ...base,
      activeMatchCount: 0,
      terminalMatchCount: 1,
    });
    expect(state.barVariant).toBe('autoShowing');
    expect(state.shouldMergeTerminalRows).toBe(true);
  });

  it('does not auto-merge or show no-matches while search is pending', () => {
    const pending = resolveActivityListSearchTerminalUiState({
      ...base,
      activeMatchCount: 0,
      terminalMatchCount: 1,
      searchPending: true,
    });
    expect(pending.shouldMergeTerminalRows).toBe(false);
    expect(pending.barVariant).toBe('hidden');

    const noMatchesPending = resolveActivityListSearchTerminalUiState({
      ...base,
      activeMatchCount: 0,
      terminalMatchCount: 0,
      searchPending: true,
    });
    expect(noMatchesPending.barVariant).not.toBe('noMatchesAnywhere');
  });

  it('shows included copy when user expanded with active matches', () => {
    const state = resolveActivityListSearchTerminalUiState({
      ...base,
      activeMatchCount: 2,
      terminalMatchCount: 1,
      userExpandedTerminal: true,
    });
    expect(state.barVariant).toBe('showingIncluded');
    expect(state.shouldMergeTerminalRows).toBe(true);
  });

  it('hides bar when dismissed but keeps auto-merge rows', () => {
    const state = resolveActivityListSearchTerminalUiState({
      ...base,
      activeMatchCount: 0,
      terminalMatchCount: 3,
      barDismissedForCurrentSearch: true,
    });
    expect(state.barVariant).toBe('hidden');
    expect(state.shouldMergeTerminalRows).toBe(true);
  });

  it('hides bar when dismissed without merging on offerShow', () => {
    const state = resolveActivityListSearchTerminalUiState({
      ...base,
      activeMatchCount: 2,
      terminalMatchCount: 1,
      barDismissedForCurrentSearch: true,
    });
    expect(state.barVariant).toBe('hidden');
    expect(state.shouldMergeTerminalRows).toBe(false);
  });
});

describe('formatTerminalMatchCountForBar', () => {
  it('shows plus when capped at limit', () => {
    expect(
      formatTerminalMatchCountForBar(TERMINAL_PROBE_MATCH_LIMIT, true)
    ).toBe(`${TERMINAL_PROBE_MATCH_LIMIT}+`);
  });
});

describe('legacyExcludedByFilters bar', () => {
  it('shows legacy excluded when past range but incompatible filters', () => {
    const state = resolveActivityListSearchTerminalUiState({
      debouncedSearchTrimmed: '',
      activeMatchCount: 0,
      terminalMatchCount: 0,
      terminalProbeCapped: false,
      userExpandedTerminal: false,
      userIncludeDeleted: false,
      barDismissedForCurrentSearch: false,
      canViewDeleted: false,
      deletedMatchCount: 0,
      deletedMatchCountCapped: false,
      statusFilterHidesProbeMatches: false,
      legacyWouldBeActive: true,
      legacyExcludedByFilters: true,
    });
    expect(state.barVariant).toBe('legacyExcludedByFilters');
    expect(state.showLegacyExcludedFooter).toBe(true);
  });
});
