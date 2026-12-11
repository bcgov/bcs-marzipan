import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ACTIVITY_FILTER_STATE,
  isDateRangeActive,
} from '@corpcal/shared';
import { snapshotPreferencesForReportDialog } from '@/lib/activity-list-report-params';
import type { ActivityTablePreferences } from '@/lib/activityTablePreferencesParams';
import { buildDefaultPreferencesForReport } from '@/lib/report-preferences-defaults';

import {
  activityListReportFilterBadgeCount,
  buildActivityListReportFilterSummary,
  buildReportDialogCommitPayload,
  isReportDialogDirty,
} from './activity-list-report-dialog-state';

const emptyContext = {
  categoryOptions: [],
  statusOptions: [],
  tagOptions: [],
  leadTeamOptions: [],
  leadOrganizationOptions: [],
  commsContactOptions: [],
  eventPlannerOptions: [],
  translationOptions: [],
  translationStatusOptions: [],
};

const baseListPrefs: ActivityTablePreferences = {
  sortKey: 'startDate',
  sortDirection: 'desc',
  pageSize: 10,
  searchKeyword: '',
  filterState: DEFAULT_ACTIVITY_FILTER_STATE,
};

describe('activityListReportFilterBadgeCount', () => {
  it('counts search once via applied filter type labels', () => {
    expect(activityListReportFilterBadgeCount(['Search'])).toBe(1);
    expect(activityListReportFilterBadgeCount(['Search', 'Category'])).toBe(2);
  });
});

describe('buildActivityListReportFilterSummary', () => {
  it('omits scheduled date dimensions from labels', () => {
    const filterState =
      buildDefaultPreferencesForReport('planning').filterState;
    const summary = buildActivityListReportFilterSummary({
      filterState,
      searchKeyword: '',
      filterSummaryContext: emptyContext,
    });
    expect(summary.appliedFilterTypeLabels).not.toContain('Date');
    expect(summary.filterDetailLines.map((l) => l.label)).not.toContain('Date');
  });

  it('includes category when set', () => {
    const filterState = {
      ...DEFAULT_ACTIVITY_FILTER_STATE,
      categoryIds: [1],
    };
    const summary = buildActivityListReportFilterSummary({
      filterState,
      searchKeyword: 'x',
      filterSummaryContext: emptyContext,
    });
    expect(summary.hasActiveCriteria).toBe(true);
    expect(summary.appliedFilterTypeLabels).toContain('Category');
  });
});

describe('buildReportDialogCommitPayload', () => {
  it('strips injected report default dates when list had no date and title unchanged', () => {
    const ephemeral = snapshotPreferencesForReportDialog(
      baseListPrefs,
      'planning'
    );
    expect(isDateRangeActive(ephemeral.filterState.dateRange)).toBe(true);

    const commit = buildReportDialogCommitPayload({
      openListPreferences: baseListPrefs,
      ephemeralPreferences: ephemeral,
      dateTouchedInTitle: false,
      openActiveSavedFilter: null,
      activeSavedFilter: null,
    });

    expect(isDateRangeActive(commit.preferences.filterState.dateRange)).toBe(
      false
    );
  });

  it('persists ephemeral date when user changed title control', () => {
    const ephemeral = snapshotPreferencesForReportDialog(
      baseListPrefs,
      'planning'
    );
    ephemeral.filterState.dateRange = {
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      noStartDate: false,
      noEndDate: false,
    };

    const commit = buildReportDialogCommitPayload({
      openListPreferences: baseListPrefs,
      ephemeralPreferences: ephemeral,
      dateTouchedInTitle: true,
      openActiveSavedFilter: null,
      activeSavedFilter: null,
    });

    expect(commit.preferences.filterState.dateRange.startDate).toBe(
      '2026-01-01'
    );
  });
});

describe('isReportDialogDirty', () => {
  it('is false when only snapshot default date differs from list', () => {
    const ephemeral = snapshotPreferencesForReportDialog(
      baseListPrefs,
      'planning'
    );
    expect(
      isReportDialogDirty({
        openListPreferences: baseListPrefs,
        openActiveSavedFilter: null,
        ephemeralPreferences: ephemeral,
        activeSavedFilter: null,
        dateTouchedInTitle: false,
      })
    ).toBe(false);
  });

  it('is true when keyword changes', () => {
    const ephemeral = {
      ...snapshotPreferencesForReportDialog(baseListPrefs, 'planning'),
      searchKeyword: 'changed',
    };
    expect(
      isReportDialogDirty({
        openListPreferences: baseListPrefs,
        openActiveSavedFilter: null,
        ephemeralPreferences: ephemeral,
        activeSavedFilter: null,
        dateTouchedInTitle: false,
      })
    ).toBe(true);
  });
});
