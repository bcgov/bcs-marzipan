import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX,
  ACTIVITY_LIST_TERMINAL_PROBE_DEBOUNCE_MS,
  activityFilterStateToQueryParams,
  DEFAULT_ACTIVITY_FILTER_STATE,
  filterStateExcludesLegacyRows,
  isCommitableActivityListDateRange,
  PERMISSIONS,
  resolveActivityArchiveQueryFlags,
  resolveActivityListSearchTerminalUiState,
  shouldRunActivityListDebouncedSearch,
  shouldShowCompletedHiddenByStatusHint,
  statusFilterIncludesAnyTerminal,
  type UserColourKey,
} from '@corpcal/shared';
import { fetchActivityListMatchingIds } from '@/api/activitiesApi';
import { hasAnyActivityTableFilterActive } from '@/components/activity/ActivityTable/ActivityTableFilters';
import {
  mapActivityToTableRow,
  mapLegacyActivityToTableRow,
  type ActivityTableRow,
} from '@/components/activity/ActivityTable/activityTableRow';
import {
  compareActivityRowsByLevels,
  resolveActivityTableSortLevels,
} from '@/components/activity/ActivityTable/activityTableSort';
import {
  ACTIVITY_SORT_COLUMNS,
  DEFAULT_SORT_DIRECTION,
  DEFAULT_SORT_KEY,
} from '@/components/activity/ActivityTable/activityTableSortColumns';
import type { BooleanFilter } from '@/components/table/TableSummaryBar';
import { useActivityListScrollRestore } from '@/hooks/useActivityListScrollRestore';
import { useActivityListTerminalSearchProbe } from '@/hooks/useActivityListTerminalSearchProbe';
import { useActivityTableFilterLookups } from '@/hooks/useActivityTableFilterLookups';
import { useActivityTablePreferences } from '@/hooks/useActivityTablePreferences';
import { useAuth } from '@/hooks/useAuth';
import {
  useActivityList,
  useBulkUnshareActivities,
  useBulkUpdateActivities,
  useSyncActivityFlags,
} from '@/hooks/useCalendar';
import { useFavourites } from '@/hooks/useFavourites';
import {
  useLiveActivityRowHighlights,
  useLiveActivitySyncContext,
} from '@/hooks/useLiveActivitySyncContext';
import { useCategories, useTags, useTeams, useUsers } from '@/hooks/useLookups';
import { useSavedFilters } from '@/hooks/useSavedFilters';
import { buildValidFilterLookupsFromOptions } from '@/lib/activity-filter-lookups';
import { COMPLETED_HIDDEN_BY_STATUS_FILTER_NOTE } from '@/lib/activity-list-filter-messages';
import {
  activityListQueryResetKey,
  filterActivityRowsByKeyword,
  isActivityListServerKeywordSearchAuthoritative,
  type ActivityListQueryParams,
} from '@/lib/activity-query-utils';
import { buildActivityTableFilterSummaryDetails } from '@/lib/activity-table-summary-bar-state';
import {
  bulkDialogEligibleIds,
  resolveActivityBulkMenu,
} from '@/lib/activityBulkActions';
import {
  ARCHIVE_SCOPE_DEBOUNCE_MS,
  hasAnyKnownParam,
} from '@/lib/activityTablePreferencesParams';
import { getFriendlyErrorMessage } from '@/lib/error-toast';
import {
  auditFiltersReachPast,
  dateRangeReachesPast,
} from '@/lib/legacy-date-gate';
import { hasMinistryTabLeadTeamFilterConflict } from '@/lib/ministry-tab-lead-filter-conflict';
import { getSavedFilterAutoApplyDecision } from '@/lib/savedFilterAutoApplyDecision';
import {
  sanitizeSavedFilterPayload,
  type ValidFilterLookups,
} from '@/lib/savedFilterSanitize';
import {
  getUnshareableTeamsForBulk,
  resolveUnsharePermissions,
} from '@/lib/unshare-helpers';

/** Active saved-filter preset shown in the summary bar and Saved filters menu. */
export type ActivityTableActiveSavedFilter = {
  id: number;
  name: string;
};

export type ActivityBulkDialog =
  'review' | 'issue' | 'tags' | 'sharing' | 'flag' | 'delete' | null;

export interface ActivityTableCoreOptions {
  /** When set, only activities with any of these lead teams are shown (e.g. ministry tab). */
  leadTeamIds?: number[];
  /** When set, only activities where any of these users is comms contact lead are shown. */
  commsContactLeadUserIds?: number[];
  /** When set, only activities shared with any of these teams are shown. */
  sharedWithTeamIds?: number[];
  /** When set, only activities whose IDs are in this list are shown (favourites tab). */
  favouriteActivityIds?: number[];
  /** Favourites tab watchlist exceeds query-string id cap. */
  watchlistScopeBlocked?: boolean;
  /** IDs currently in the user's watchlist; used to show the watchlist indicator. */
  watchlistActivityIds?: number[];
  /** When set, only activities flag-assigned to any of these users are shown. */
  flagAssigneeUserIds?: number[];
  /** Merge read-only legacy records into the list when the date range reaches the past. */
  includeLegacy?: boolean;
  /**
   * When used with `onActiveSavedFilterChange`, the parent owns which saved filter
   * is considered applied (e.g. a single table across activity list tabs).
   */
  activeSavedFilter?: ActivityTableActiveSavedFilter | null;
  onActiveSavedFilterChange?: (
    value: ActivityTableActiveSavedFilter | null
  ) => void;
}

const MAX_BULK_SELECTION = 100;

/**
 * Shared orchestration for every activity grid layout: permissions, filters,
 * saved filters, server-side paginated list fetch (sort and committed search),
 * draft keyword filtering on the current page, terminal overlay row sort when
 * merged, pagination, bulk selection and actions, watchlist, and flags.
 *
 * Grid layouts supply only their column definitions and table markup; all
 * behaviour below stays identical across layouts.
 */
export function useActivityTableCore({
  leadTeamIds,
  commsContactLeadUserIds,
  sharedWithTeamIds,
  favouriteActivityIds,
  watchlistScopeBlocked = false,
  watchlistActivityIds,
  flagAssigneeUserIds,
  includeLegacy = false,
  activeSavedFilter: activeSavedFilterFromParent,
  onActiveSavedFilterChange,
}: ActivityTableCoreOptions = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const isActivityListRoute = location.pathname === '/';
  const { user, hasPermission } = useAuth();
  const userTeamIds = useMemo(() => user?.teamIds ?? [], [user?.teamIds]);

  const unsharePermissions = resolveUnsharePermissions(
    hasPermission,
    user?.roleName
  );
  const canUnshare =
    unsharePermissions.hasUnshare || unsharePermissions.hasUnshareAll;
  const canViewDeleted = hasPermission(PERMISSIONS.ACTIVITIES.VIEW_DELETED);
  const showReviewHighlights = hasPermission(PERMISSIONS.ACTIVITIES.REVIEW);
  const canFlag = hasPermission(PERMISSIONS.ACTIVITIES.FLAG);

  const {
    statusArchiveIds,
    statusOptions,
    tagOptions,
    leadTeamOptions,
    leadOrganizationOptions,
    commsContactOptions,
    eventPlannerOptions,
    translationOptions,
    translationStatusOptions,
    filterSummaryContext: filterSummaryContextForBar,
    hasActivityStatuses,
  } = useActivityTableFilterLookups(canViewDeleted);

  const tableScrollRef = useRef<HTMLDivElement>(null);
  const { preferences, setPreferences } = useActivityTablePreferences();
  const savedFiltersHook = useSavedFilters();
  const [currentSearchParams] = useSearchParams();
  const defaultAppliedRef = useRef(false);
  const defaultSuppressedByClearRef = useRef(false);
  const [internalActiveSavedFilter, setInternalActiveSavedFilter] =
    useState<ActivityTableActiveSavedFilter | null>(null);

  const savedFilterSelectionControlled = onActiveSavedFilterChange != null;
  const activeSavedFilter = savedFilterSelectionControlled
    ? (activeSavedFilterFromParent ?? null)
    : internalActiveSavedFilter;

  const setActiveSavedFilter = useCallback(
    (value: ActivityTableActiveSavedFilter | null) => {
      if (savedFilterSelectionControlled) {
        onActiveSavedFilterChange?.(value);
      } else {
        setInternalActiveSavedFilter(value);
      }
    },
    [savedFilterSelectionControlled, onActiveSavedFilterChange]
  );

  useEffect(() => {
    if (activeSavedFilter == null) return;
    const stillThere = savedFiltersHook.savedFilters.some(
      (f) => f.id === activeSavedFilter.id
    );
    if (!stillThere) setActiveSavedFilter(null);
  }, [activeSavedFilter, savedFiltersHook.savedFilters, setActiveSavedFilter]);

  const sortKey = preferences.sortKey;
  const sortDirection = preferences.sortDirection;
  const searchKeyword = preferences.searchKeyword;
  const filterState = preferences.filterState;

  const [searchTerminalExpanded, setSearchTerminalExpanded] = useState(false);
  const [searchTerminalIncludeDeleted, setSearchTerminalIncludeDeleted] =
    useState(false);
  const [searchTerminalBarDismissed, setSearchTerminalBarDismissed] =
    useState(false);

  useEffect(() => {
    setSearchTerminalExpanded(false);
    setSearchTerminalIncludeDeleted(false);
    setSearchTerminalBarDismissed(false);
  }, [searchKeyword]);

  const [debouncedDateRange, setDebouncedDateRange] = useState(
    filterState.dateRange
  );
  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedDateRange(filterState.dateRange);
    }, ARCHIVE_SCOPE_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [filterState.dateRange]);

  const [pageIndex, setPageIndex] = useState(0);
  const [selectedActivityIds, setSelectedActivityIds] = useState<Set<number>>(
    new Set()
  );
  const [bulkDialog, setBulkDialog] = useState<ActivityBulkDialog>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [selectedTeamIds, setSelectedTeamIds] = useState<number[]>([]);
  const [selectedFlagTeamId, setSelectedFlagTeamId] = useState('');
  const [selectedAssigneeIds, setSelectedAssigneeIds] = useState<number[]>([]);
  const [deleteReason, setDeleteReason] = useState('');
  const [unshareModalOpen, setUnshareModalOpen] = useState(false);

  const bulkUpdateActivitiesMutation = useBulkUpdateActivities();
  const bulkUnshareMutation = useBulkUnshareActivities();
  const {
    favouriteActivityIds: watchlistIds,
    toggle: toggleFavourite,
    isToggling: isFavouriteToggling,
  } = useFavourites();

  const { data: categoriesForFilter = [] } = useCategories();
  const { data: tags = [] } = useTags();
  const { data: teams = [] } = useTeams();

  const categoryOptions = useMemo(
    () =>
      categoriesForFilter
        .filter((c) => c.isActive)
        .map((c) => ({
          value: String(c.id),
          label: c.displayName ?? c.name,
        })),
    [categoriesForFilter]
  );

  const validFilterLookupsForDefaultApply = useMemo(
    (): ValidFilterLookups =>
      buildValidFilterLookupsFromOptions({
        statusOptions,
        categoryOptions,
        tagOptions,
        commsContactOptions,
        eventPlannerOptions,
        leadTeamOptions,
        leadOrganizationOptions: leadOrganizationOptions.map((o) => ({
          value: String(o.value),
          label: o.label,
        })),
        translationStatusOptions,
        translationOptions,
      }),
    [
      statusOptions,
      categoryOptions,
      tagOptions,
      commsContactOptions,
      eventPlannerOptions,
      leadTeamOptions,
      leadOrganizationOptions,
      translationStatusOptions,
      translationOptions,
    ]
  );

  const ministryTabLeadTeamId =
    leadTeamIds?.length === 1 ? leadTeamIds[0] : undefined;

  const leadFilterConflictsWithMinistryTab = useMemo(
    () =>
      hasMinistryTabLeadTeamFilterConflict(
        ministryTabLeadTeamId,
        filterState.leadTeamIds
      ),
    [ministryTabLeadTeamId, filterState.leadTeamIds]
  );

  const savedFilterDefaultLookupsReady =
    hasActivityStatuses && !savedFiltersHook.isLoading;

  useEffect(() => {
    const decision = getSavedFilterAutoApplyDecision({
      lookupsReady: savedFilterDefaultLookupsReady,
      defaultAlreadyApplied: defaultAppliedRef.current,
      suppressedByClear: defaultSuppressedByClearRef.current,
      hasKnownUrlParams: hasAnyKnownParam(currentSearchParams),
      hasRestoredActivePreferences:
        hasAnyActivityTableFilterActive(filterState) ||
        searchKeyword.trim().length > 0,
      hasDefaultFilter: savedFiltersHook.defaultFilter != null,
    });

    if (decision.shouldMarkContextApplied) {
      defaultAppliedRef.current = true;
    }

    if (decision.shouldClearActiveSavedFilter) {
      setActiveSavedFilter(null);
    }

    if (!decision.shouldApplyDefault) {
      return;
    }

    const defaultFilter = savedFiltersHook.defaultFilter;
    if (!defaultFilter) {
      return;
    }
    const {
      filterState: sanitized,
      searchKeyword: kw,
      hadInvalidValues,
    } = sanitizeSavedFilterPayload(
      defaultFilter,
      validFilterLookupsForDefaultApply
    );
    setPreferences({ filterState: sanitized, searchKeyword: kw });
    setActiveSavedFilter({
      id: defaultFilter.id,
      name: defaultFilter.name,
    });
    if (hadInvalidValues) {
      toast.warning(
        'Some filter values are no longer available and were skipped.'
      );
    }
  }, [
    savedFiltersHook.defaultFilter,
    savedFiltersHook.isLoading,
    currentSearchParams,
    filterState,
    searchKeyword,
    setPreferences,
    setActiveSavedFilter,
    validFilterLookupsForDefaultApply,
    savedFilterDefaultLookupsReady,
  ]);

  const committableDebouncedDateRange = useMemo(
    () =>
      isCommitableActivityListDateRange(debouncedDateRange)
        ? debouncedDateRange
        : DEFAULT_ACTIVITY_FILTER_STATE.dateRange,
    [debouncedDateRange]
  );

  const filterStateForArchiveFetch = useMemo(
    () => ({ ...filterState, dateRange: committableDebouncedDateRange }),
    [filterState, committableDebouncedDateRange]
  );

  const { includeCompleted } = useMemo(
    () =>
      resolveActivityArchiveQueryFlags({
        filterState: filterStateForArchiveFetch,
        statusArchiveIds,
        canViewDeleted,
      }),
    [filterStateForArchiveFetch, statusArchiveIds, canViewDeleted]
  );

  const pagination = useMemo(
    () => ({ pageIndex, pageSize: preferences.pageSize }),
    [pageIndex, preferences.pageSize]
  );

  const [committedSearch, setCommittedSearch] = useState(searchKeyword.trim());
  useEffect(() => {
    const timeout = setTimeout(() => {
      setCommittedSearch(searchKeyword.trim());
    }, ACTIVITY_LIST_TERMINAL_PROBE_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [searchKeyword]);

  const legacyDateRange = isCommitableActivityListDateRange(
    filterState.dateRange
  )
    ? filterState.dateRange
    : DEFAULT_ACTIVITY_FILTER_STATE.dateRange;
  const legacyWouldBeActive =
    includeLegacy &&
    (dateRangeReachesPast(legacyDateRange) ||
      auditFiltersReachPast(filterState));
  const legacyExcludedByFilters = filterStateExcludesLegacyRows(filterState);

  const activityFilters = useMemo((): ActivityListQueryParams => {
    const panel = activityFilterStateToQueryParams(
      { filterState: filterStateForArchiveFetch },
      statusArchiveIds,
      canViewDeleted
    );
    const serverSearch = shouldRunActivityListDebouncedSearch(committedSearch)
      ? committedSearch
      : undefined;
    const effectiveSortKey = (sortKey ??
      DEFAULT_SORT_KEY) as ActivityListQueryParams['sortKey'];
    return {
      ...panel,
      page: pageIndex + 1,
      limit: preferences.pageSize,
      sortKey: effectiveSortKey ?? 'startDate',
      sortDirection: sortKey !== null ? sortDirection : DEFAULT_SORT_DIRECTION,
      ...(serverSearch !== undefined ? { search: serverSearch } : {}),
      ...(legacyWouldBeActive &&
        !legacyExcludedByFilters && { includeLegacy: true }),
      ...(leadTeamIds !== undefined &&
        leadTeamIds.length > 0 && { leadTeamIds }),
      ...(commsContactLeadUserIds !== undefined &&
        commsContactLeadUserIds.length > 0 && { commsContactLeadUserIds }),
      ...(sharedWithTeamIds !== undefined &&
        sharedWithTeamIds.length > 0 && { sharedWithTeamIds }),
      ...(flagAssigneeUserIds !== undefined &&
        flagAssigneeUserIds.length > 0 && { flagAssigneeUserIds }),
      ...(favouriteActivityIds !== undefined && {
        activityIds: favouriteActivityIds,
      }),
    };
  }, [
    filterStateForArchiveFetch,
    statusArchiveIds,
    canViewDeleted,
    committedSearch,
    pageIndex,
    preferences.pageSize,
    sortKey,
    sortDirection,
    legacyWouldBeActive,
    legacyExcludedByFilters,
    leadTeamIds,
    commsContactLeadUserIds,
    sharedWithTeamIds,
    flagAssigneeUserIds,
    favouriteActivityIds,
  ]);

  const listQueryResetKey = useMemo(
    () => activityListQueryResetKey(activityFilters),
    [activityFilters]
  );
  const listQueryResetKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (listQueryResetKeyRef.current === null) {
      listQueryResetKeyRef.current = listQueryResetKey;
      return;
    }
    if (listQueryResetKeyRef.current !== listQueryResetKey) {
      listQueryResetKeyRef.current = listQueryResetKey;
      setPageIndex(0);
    }
  }, [listQueryResetKey]);

  const { isSocketConnected } = useLiveActivitySyncContext();

  const activitiesQuery = useActivityList(activityFilters, {
    suppressPollingWhileLive: isSocketConnected,
    enabled: !watchlistScopeBlocked,
  });

  const remoteHighlightIds = useLiveActivityRowHighlights(
    activitiesQuery.isFetching
  );

  const usersQuery = useUsers();

  const syncFlagsMutation = useSyncActivityFlags();

  const onPaginationChange = useCallback(
    (
      updaterOrValue:
        ((prev: typeof pagination) => typeof pagination) | typeof pagination
    ) => {
      const prev = pagination;
      const next =
        typeof updaterOrValue === 'function'
          ? updaterOrValue(prev)
          : updaterOrValue;
      if (next.pageSize !== prev.pageSize) {
        setPreferences({ pageSize: next.pageSize });
        setPageIndex(0);
      } else {
        setPageIndex(next.pageIndex);
      }
    },
    [pagination, setPreferences]
  );

  const userMap = useMemo(() => {
    const map = new Map<
      string,
      { name: string; jobTitle?: string | null; userColourKey: UserColourKey }
    >();
    const users = usersQuery.data ?? [];
    users.forEach((u) => {
      map.set(String(u.id), {
        name: u.name || String(u.id),
        jobTitle: u.jobTitle ?? null,
        userColourKey: u.userColourKey,
      });
    });
    return map;
  }, [usersQuery.data]);

  const listTotalItems = activitiesQuery.data?.totalItems ?? 0;

  useEffect(() => {
    if (listTotalItems <= 0) return;
    const maxPageIndex = Math.max(
      0,
      Math.ceil(listTotalItems / preferences.pageSize) - 1
    );
    if (pageIndex > maxPageIndex) {
      setPageIndex(maxPageIndex);
    }
  }, [listTotalItems, pageIndex, preferences.pageSize]);

  const searchPending = useMemo(() => {
    const draft = searchKeyword.trim();
    const committed = committedSearch.trim();
    return draft !== committed && shouldRunActivityListDebouncedSearch(draft);
  }, [searchKeyword, committedSearch]);

  const terminalSearchTabScope = useMemo(
    () => ({
      ...(leadTeamIds !== undefined &&
        leadTeamIds.length > 0 && { leadTeamIds }),
      ...(commsContactLeadUserIds !== undefined &&
        commsContactLeadUserIds.length > 0 && { commsContactLeadUserIds }),
      ...(sharedWithTeamIds !== undefined &&
        sharedWithTeamIds.length > 0 && { sharedWithTeamIds }),
      ...(flagAssigneeUserIds !== undefined &&
        flagAssigneeUserIds.length > 0 && { flagAssigneeUserIds }),
      ...(favouriteActivityIds !== undefined && {
        activityIds: favouriteActivityIds,
      }),
    }),
    [
      leadTeamIds,
      commsContactLeadUserIds,
      sharedWithTeamIds,
      flagAssigneeUserIds,
      favouriteActivityIds,
    ]
  );

  const terminalSearchProbe = useActivityListTerminalSearchProbe({
    searchKeyword,
    enabled: !leadFilterConflictsWithMinistryTab,
    includeCompleted,
    includeLegacy,
    includeDeleted: searchTerminalIncludeDeleted,
    canViewDeleted,
    statusArchiveIds,
    filterState: filterStateForArchiveFetch,
    tabScope: terminalSearchTabScope,
  });

  const serverRows = useMemo(
    () => (activitiesQuery.data?.items ?? []).map(mapActivityToTableRow),
    [activitiesQuery.data?.items]
  );

  const data = serverRows;

  const loading = activitiesQuery.isPending && !activitiesQuery.data;
  const error = activitiesQuery.isError ? activitiesQuery.error : null;

  const applyHybridKeyword = useCallback(
    (rows: ActivityTableRow[]) => {
      if (searchKeyword.trim() === '') {
        return rows;
      }
      if (
        isActivityListServerKeywordSearchAuthoritative(
          searchKeyword,
          committedSearch,
          activitiesQuery.isPlaceholderData
        )
      ) {
        return rows;
      }
      return filterActivityRowsByKeyword(rows, searchKeyword);
    },
    [searchKeyword, committedSearch, activitiesQuery.isPlaceholderData]
  );

  const baseFilteredData = useMemo(
    () => applyHybridKeyword(serverRows),
    [serverRows, applyHybridKeyword]
  );

  const activityListResultCount = useMemo(() => {
    if (activitiesQuery.data == null) return null;
    const draft = searchKeyword.trim();
    if (draft === '') {
      return activitiesQuery.data.totalItems;
    }
    if (
      isActivityListServerKeywordSearchAuthoritative(
        searchKeyword,
        committedSearch,
        activitiesQuery.isPlaceholderData
      )
    ) {
      return activitiesQuery.data.totalItems;
    }
    return baseFilteredData.length;
  }, [
    activitiesQuery.data,
    searchKeyword,
    committedSearch,
    activitiesQuery.isPlaceholderData,
    baseFilteredData.length,
  ]);

  const activeMatchCount = listTotalItems;

  const statusFilterHidesProbeMatches = useMemo(() => {
    if (terminalSearchProbe.terminalMatchCount === 0) return false;
    if (filterState.activityStatusIds.length === 0) return false;
    return !statusFilterIncludesAnyTerminal(
      filterState.activityStatusIds,
      statusArchiveIds
    );
  }, [
    terminalSearchProbe.terminalMatchCount,
    filterState.activityStatusIds,
    statusArchiveIds,
  ]);

  const searchTerminalUi = useMemo(
    () =>
      resolveActivityListSearchTerminalUiState({
        debouncedSearchTrimmed: terminalSearchProbe.debouncedSearch,
        activeMatchCount,
        terminalMatchCount: terminalSearchProbe.terminalMatchCount,
        terminalProbeCapped: terminalSearchProbe.terminalProbeCapped,
        userExpandedTerminal: searchTerminalExpanded,
        userIncludeDeleted: searchTerminalIncludeDeleted,
        barDismissedForCurrentSearch: searchTerminalBarDismissed,
        canViewDeleted,
        deletedMatchCount: terminalSearchProbe.deletedMatchCount,
        deletedMatchCountCapped: terminalSearchProbe.deletedMatchCountCapped,
        statusFilterHidesProbeMatches,
        legacyWouldBeActive,
        legacyExcludedByFilters,
        searchPending,
        listResultsReady:
          !activitiesQuery.isPlaceholderData &&
          !(activitiesQuery.isPending && activitiesQuery.data == null),
        probeResultsReady: terminalSearchProbe.probeResultsReady,
      }),
    [
      terminalSearchProbe.debouncedSearch,
      terminalSearchProbe.terminalMatchCount,
      terminalSearchProbe.terminalProbeCapped,
      terminalSearchProbe.deletedMatchCount,
      terminalSearchProbe.deletedMatchCountCapped,
      activeMatchCount,
      searchTerminalExpanded,
      searchTerminalIncludeDeleted,
      searchTerminalBarDismissed,
      canViewDeleted,
      statusFilterHidesProbeMatches,
      legacyWouldBeActive,
      legacyExcludedByFilters,
      searchPending,
      activitiesQuery.isPlaceholderData,
      activitiesQuery.isPending,
      activitiesQuery.data,
      terminalSearchProbe.probeResultsReady,
    ]
  );

  const terminalOverlayRows = useMemo((): ActivityTableRow[] => {
    if (
      !searchTerminalUi.shouldMergeTerminalRows ||
      !terminalSearchProbe.probeData
    ) {
      return [];
    }
    const currentIds = new Set(data.map((row) => row.id));
    const fromCurrent = terminalSearchProbe.probeData.matches
      .filter((item) => !currentIds.has(item.id))
      .map(mapActivityToTableRow);
    const legacyRows = terminalSearchProbe.probeData.legacyMatches.map(
      mapLegacyActivityToTableRow
    );
    return [...fromCurrent, ...legacyRows];
  }, [
    searchTerminalUi.shouldMergeTerminalRows,
    terminalSearchProbe.probeData,
    data,
  ]);

  const filteredData = useMemo(() => {
    if (terminalOverlayRows.length === 0) {
      return baseFilteredData;
    }

    const merged = [...data];
    const seen = new Set(data.map((r) => r.id));
    for (const row of terminalOverlayRows) {
      if (!seen.has(row.id)) {
        merged.push(row);
        seen.add(row.id);
      }
    }
    return applyHybridKeyword(merged);
  }, [baseFilteredData, terminalOverlayRows, data, applyHybridKeyword]);

  const effectiveSortKey = sortKey ?? DEFAULT_SORT_KEY;
  const effectiveSortDirection =
    sortKey !== null ? sortDirection : DEFAULT_SORT_DIRECTION;

  const sortedData = useMemo(() => {
    if (terminalOverlayRows.length === 0) {
      return filteredData;
    }
    const levels = resolveActivityTableSortLevels(
      effectiveSortKey,
      effectiveSortDirection
    );
    return [...filteredData].sort((a, b) =>
      compareActivityRowsByLevels(a, b, levels)
    );
  }, [
    filteredData,
    terminalOverlayRows.length,
    effectiveSortKey,
    effectiveSortDirection,
  ]);

  const sortedActivityIds = useMemo(
    () => sortedData.map((row) => row.id),
    [sortedData]
  );

  const selectedActivityCount = selectedActivityIds.size;
  const bulkActionPending =
    bulkUpdateActivitiesMutation.isPending || bulkUnshareMutation.isPending;

  const selectedActivities = useMemo(
    () => sortedData.filter((row) => selectedActivityIds.has(row.id)),
    [sortedData, selectedActivityIds]
  );

  const bulkMenu = useMemo(
    () =>
      resolveActivityBulkMenu({
        hasPermission,
        userId: user?.id,
        teamIds: userTeamIds,
        roleName: user?.roleName,
        canUnshare,
        selectedRows: selectedActivities,
        watchlistIds,
      }),
    [
      hasPermission,
      user?.id,
      userTeamIds,
      user?.roleName,
      canUnshare,
      selectedActivities,
      watchlistIds,
    ]
  );

  const eligibleBulkUnshareTeams = useMemo(
    () =>
      getUnshareableTeamsForBulk(
        selectedActivities.map((row) => ({
          sharedWithTeamIds: row.sharedWithTeamIds,
          visibility: row.visibility,
        })),
        teams.map((team) => ({
          id: team.id,
          name: team.name,
          displayName: team.name,
        })),
        user?.teamIds ?? [],
        unsharePermissions.hasUnshare,
        unsharePermissions.hasUnshareAll,
        unsharePermissions.isAdminOrSysAdmin
      ),
    [selectedActivities, teams, user?.teamIds, unsharePermissions]
  );

  const handleBulkUnshareConfirm = useCallback(
    async (teamId: number) => {
      const activityIds = [...selectedActivityIds];
      if (activityIds.length === 0) return;
      try {
        const result = await bulkUnshareMutation.mutateAsync({
          activityIds,
          teamId,
        });
        setSelectedActivityIds(new Set());
        setUnshareModalOpen(false);
        toast.success(
          `${result.summary.updated} activit${result.summary.updated === 1 ? 'y' : 'ies'} unshared.`
        );
        if (result.summary.skipped > 0) {
          toast.info(
            `${result.summary.skipped} activit${result.summary.skipped === 1 ? 'y was' : 'ies were'} skipped.`
          );
        }
      } catch (error) {
        toast.error(getFriendlyErrorMessage(error));
      }
    },
    [bulkUnshareMutation, selectedActivityIds]
  );

  const toggleActivitySelected = useCallback(
    (activityId: number, selected: boolean) => {
      setSelectedActivityIds((current) => {
        const next = new Set(current);
        if (selected) {
          next.add(activityId);
        } else {
          next.delete(activityId);
        }
        return next;
      });
    },
    []
  );

  const selectActivityIds = useCallback((ids: number[]) => {
    // Legacy rows have negative ids and cannot take part in bulk actions.
    const activityIds = ids.filter((id) => id > 0);
    const nextIds = activityIds.slice(0, MAX_BULK_SELECTION);
    setSelectedActivityIds(new Set(nextIds));
    if (activityIds.length > MAX_BULK_SELECTION) {
      toast.warning(
        `Bulk actions are limited to ${MAX_BULK_SELECTION} activities at a time.`
      );
    }
  }, []);

  const selectAllMatchingActivities = useCallback(async () => {
    if (listTotalItems > ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX) {
      toast.error(
        `Too many activities match (${listTotalItems}). Narrow filters to ${ACTIVITY_LIST_ACTIVITY_IDS_SCOPE_MAX} or fewer.`
      );
      return;
    }
    try {
      const result = await fetchActivityListMatchingIds(activityFilters);
      selectActivityIds(result.ids);
      if (result.capped) {
        toast.warning(
          `Selected the first ${result.ids.length} of ${result.totalItems} matching activities.`
        );
      }
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error));
    }
  }, [activityFilters, listTotalItems, selectActivityIds]);

  const clearSelection = useCallback(() => {
    setSelectedActivityIds(new Set());
  }, []);

  const handleBulkReview = useCallback(async () => {
    const activityIds = bulkDialogEligibleIds(
      'review',
      bulkMenu,
      selectedActivityIds
    );
    if (activityIds.length === 0) {
      toast.error('No selected activities can be marked reviewed.');
      return;
    }
    try {
      await bulkUpdateActivitiesMutation.mutateAsync({
        activityIds,
        operation: 'review',
      });
      setSelectedActivityIds(new Set());
      setBulkDialog(null);
      toast.success(
        `${activityIds.length} activit${activityIds.length === 1 ? 'y was' : 'ies were'} marked reviewed.`
      );
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error));
    }
  }, [bulkMenu, bulkUpdateActivitiesMutation, selectedActivityIds]);

  const handleBulkOperation = useCallback(async () => {
    if (!bulkDialog) return;
    const activityIds = bulkDialogEligibleIds(
      bulkDialog,
      bulkMenu,
      selectedActivityIds
    );
    if (activityIds.length === 0) {
      toast.error('No selected activities are eligible for this batch action.');
      return;
    }
    if (bulkDialog === 'review') {
      await handleBulkReview();
      return;
    }
    const operation = bulkDialog === 'sharing' ? 'sharedWith' : bulkDialog;
    try {
      await bulkUpdateActivitiesMutation.mutateAsync({
        activityIds,
        operation,
        ...(bulkDialog === 'tags' && { tagIds: selectedTagIds }),
        ...(bulkDialog === 'sharing' && { teamIds: selectedTeamIds }),
        ...(bulkDialog === 'flag' && {
          flagTeamId: Number(selectedFlagTeamId),
          assigneeIds: selectedAssigneeIds,
        }),
        ...(bulkDialog === 'delete' && { deleteReason }),
      });
      setSelectedActivityIds(new Set());
      setBulkDialog(null);
      toast.success(
        `Updated ${activityIds.length} selected activit${activityIds.length === 1 ? 'y' : 'ies'}.`
      );
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error));
    }
  }, [
    bulkDialog,
    bulkMenu,
    bulkUpdateActivitiesMutation,
    deleteReason,
    handleBulkReview,
    selectedActivityIds,
    selectedAssigneeIds,
    selectedFlagTeamId,
    selectedTagIds,
    selectedTeamIds,
  ]);

  const { openActivityWithScroll } = useActivityListScrollRestore({
    enabled: isActivityListRoute,
    location,
    navigate,
    scrollRef: tableScrollRef,
    pageIndex,
    setPageIndex,
    pageSize: pagination.pageSize,
    loading,
    sortedActivityIds,
  });

  const watchlistActivityIdSet = useMemo(
    () => new Set(watchlistActivityIds ?? []),
    [watchlistActivityIds]
  );

  // Track which row ids we have seen so we can animate only newly arrived rows on refetch
  const seenIdsRef = useRef<Set<number>>(new Set());
  const [newRowIds, setNewRowIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    const currentIds = data.map((r) => r.id);
    const currentSet = new Set(currentIds);
    const newlyAdded = currentIds.filter((id) => !seenIdsRef.current.has(id));
    seenIdsRef.current = currentSet;
    if (newlyAdded.length > 0) {
      setNewRowIds((prev) => new Set([...prev, ...newlyAdded]));
      const timeout = window.setTimeout(() => {
        setNewRowIds((prev) => {
          const next = new Set(prev);
          newlyAdded.forEach((id) => next.delete(id));
          return next;
        });
      }, 400);
      return () => window.clearTimeout(timeout);
    }
  }, [data]);

  const handleSortChange = useCallback(
    (key: string | null, direction: 'asc' | 'desc') => {
      setPreferences({
        sortKey: key ?? DEFAULT_SORT_KEY,
        sortDirection: direction,
      });
    },
    [setPreferences]
  );

  const handleHeaderSort = useCallback(
    (columnSortKeyOrKeys: string | string[]) => {
      const keys = Array.isArray(columnSortKeyOrKeys)
        ? columnSortKeyOrKeys
        : [columnSortKeyOrKeys];
      const isActive = keys.includes(effectiveSortKey);
      if (isActive) {
        handleSortChange(
          effectiveSortKey,
          effectiveSortDirection === 'asc' ? 'desc' : 'asc'
        );
      } else {
        const primaryKey = keys[0];
        const col = ACTIVITY_SORT_COLUMNS.find((c) => c.id === primaryKey);
        handleSortChange(primaryKey, col?.defaultDirection ?? 'asc');
      }
    },
    [effectiveSortKey, effectiveSortDirection, handleSortChange]
  );

  const handleFilterStateChange = useCallback(
    (nextFilterState: typeof filterState) => {
      setActiveSavedFilter(null);
      setPreferences({ filterState: nextFilterState });
    },
    [setPreferences, setActiveSavedFilter]
  );

  const handleSearchKeywordChange = useCallback(
    (value: string) => {
      setActiveSavedFilter(null);
      setPreferences({ searchKeyword: value });
    },
    [setPreferences, setActiveSavedFilter]
  );

  const handleApplySavedFilter = useCallback(
    (
      nextFilterState: typeof filterState,
      nextSearchKeyword: string,
      appliedFrom: ActivityTableActiveSavedFilter | null
    ) => {
      setActiveSavedFilter(appliedFrom);
      setPreferences({
        filterState: nextFilterState,
        searchKeyword: nextSearchKeyword,
      });
    },
    [setPreferences, setActiveSavedFilter]
  );

  const appliedSavedFilterName = useMemo(() => {
    if (activeSavedFilter == null) return null;
    const fromList = savedFiltersHook.savedFilters.find(
      (f) => f.id === activeSavedFilter.id
    );
    return fromList?.name ?? activeSavedFilter.name;
  }, [activeSavedFilter, savedFiltersHook.savedFilters]);

  const { appliedFilterTypeLabels, filterDetailLines, hasActiveCriteria } =
    useMemo(
      () =>
        buildActivityTableFilterSummaryDetails({
          filterState,
          searchKeyword,
          filterSummaryContext: filterSummaryContextForBar,
          statusArchiveIds,
        }),
      [filterState, searchKeyword, filterSummaryContextForBar, statusArchiveIds]
    );

  const completedHiddenByStatusFilterNote = useMemo(
    () =>
      shouldShowCompletedHiddenByStatusHint(filterState, statusArchiveIds)
        ? COMPLETED_HIDDEN_BY_STATUS_FILTER_NOTE
        : undefined,
    [filterState, statusArchiveIds]
  );

  const booleanFilters = useMemo((): BooleanFilter[] => [], []);

  const handleClearAllCriteria = useCallback(() => {
    defaultSuppressedByClearRef.current = true;
    defaultAppliedRef.current = false;
    setActiveSavedFilter(null);
    setPreferences({
      filterState: DEFAULT_ACTIVITY_FILTER_STATE,
      searchKeyword: '',
    });
  }, [setPreferences, setActiveSavedFilter]);

  const refetchActivities = useCallback(() => {
    void activitiesQuery.refetch();
  }, [activitiesQuery]);

  return {
    // Permissions and visibility
    user,
    canBulkSelect: bulkMenu.canBulkSelect,
    bulkMenu,
    canUnshare,
    canViewDeleted,
    canFlag,
    showReviewHighlights,
    // Query state
    loading,
    error,
    refetchActivities,

    // Data
    data,
    filteredData,
    sortedData,
    sortedActivityIds,
    userMap,

    // Sorting
    sortKey,
    sortDirection,
    effectiveSortKey,
    effectiveSortDirection,
    handleSortChange,
    handleHeaderSort,

    // Pagination and scrolling
    pagination,
    onPaginationChange,
    tableScrollRef,
    openActivityWithScroll,

    // Selection and bulk actions
    selectedActivityIds,
    selectedActivityCount,
    selectedActivities,
    toggleActivitySelected,
    selectActivityIds,
    selectAllMatchingActivities,
    clearSelection,
    watchlistScopeBlocked,
    bulkDialog,
    setBulkDialog,
    bulkActionPending,
    handleBulkOperation,
    selectedTagIds,
    setSelectedTagIds,
    selectedTeamIds,
    setSelectedTeamIds,
    selectedFlagTeamId,
    setSelectedFlagTeamId,
    selectedAssigneeIds,
    setSelectedAssigneeIds,
    deleteReason,
    setDeleteReason,
    unshareModalOpen,
    setUnshareModalOpen,
    eligibleBulkUnshareTeams,
    handleBulkUnshareConfirm,
    bulkUnsharePending: bulkUnshareMutation.isPending,

    // Watchlist and flags
    watchlistActivityIdSet,
    watchlistIds,
    toggleFavourite,
    isFavouriteToggling,
    syncFlagsMutation,

    // Row decoration
    newRowIds,
    remoteHighlightIds,

    // Filter bar and summary inputs
    filterState,
    searchKeyword,
    handleFilterStateChange,
    handleSearchKeywordChange,
    handleApplySavedFilter,
    handleClearAllCriteria,
    savedFiltersHook,
    activeSavedFilter,
    appliedSavedFilterName,
    appliedFilterTypeLabels,
    filterDetailLines,
    hasActiveCriteria,
    booleanFilters,
    completedHiddenByStatusFilterNote,
    leadFilterConflictsWithMinistryTab,
    favouriteActivityIds,

    searchTerminalUi,
    listTotalItems,
    activityListResultCount,
    searchTerminalDeletedMatchCount: terminalSearchProbe.deletedMatchCount,
    searchTerminalDeletedMatchCountCapped:
      terminalSearchProbe.deletedMatchCountCapped,
    onSearchTerminalShow: () => setSearchTerminalExpanded(true),
    onSearchTerminalShowDeleted: () => {
      setSearchTerminalIncludeDeleted(true);
      setSearchTerminalExpanded(true);
    },
    onSearchTerminalBarDismiss: () => setSearchTerminalBarDismissed(true),

    // Lookup options used by the filter bar and bulk dialogs
    categoryOptions,
    statusOptions,
    tagOptions,
    leadTeamOptions,
    leadOrganizationOptions,
    commsContactOptions,
    eventPlannerOptions,
    translationOptions,
    translationStatusOptions,
    tags,
    teams,
  };
}

export type ActivityTableCore = ReturnType<typeof useActivityTableCore>;

export type { ActivityTableRow };
