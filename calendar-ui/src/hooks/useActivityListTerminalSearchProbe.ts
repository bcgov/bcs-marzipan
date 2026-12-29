import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import {
  ACTIVITY_LIST_TERMINAL_PROBE_DEBOUNCE_MS,
  activityFilterStateToQueryParams,
  shouldRunActivityListDebouncedSearch,
  type ActivityFilterState,
  type ActivityStatusArchiveIds,
} from '@corpcal/shared';
import type { ActivityTerminalSearchProbeQueryParams } from '@corpcal/shared/schemas';
import { fetchActivityTerminalSearchProbe } from '@/api/activitiesApi';

export type ActivityListTerminalSearchTabScope = Partial<
  Pick<
    ActivityTerminalSearchProbeQueryParams,
    | 'leadTeamIds'
    | 'commsContactLeadUserIds'
    | 'sharedWithTeamIds'
    | 'flagAssigneeUserIds'
    | 'activityIds'
  >
>;

export function useActivityListTerminalSearchProbe(options: {
  searchKeyword: string;
  enabled: boolean;
  includeCompleted: boolean;
  includeLegacy: boolean;
  includeDeleted: boolean;
  canViewDeleted: boolean;
  statusArchiveIds: ActivityStatusArchiveIds;
  filterState: ActivityFilterState;
  tabScope: ActivityListTerminalSearchTabScope;
}) {
  const [debouncedSearch, setDebouncedSearch] = useState(
    options.searchKeyword.trim()
  );

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedSearch(options.searchKeyword.trim());
    }, ACTIVITY_LIST_TERMINAL_PROBE_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [options.searchKeyword]);

  const probeParams =
    useMemo((): Partial<ActivityTerminalSearchProbeQueryParams> | null => {
      const search = debouncedSearch;
      if (search === '') return null;
      if (!shouldRunActivityListDebouncedSearch(search)) return null;
      const panel = activityFilterStateToQueryParams(
        { filterState: options.filterState },
        options.statusArchiveIds,
        options.canViewDeleted
      );
      return {
        ...panel,
        ...options.tabScope,
        search,
        includeLegacy: options.includeLegacy,
        includeDeleted:
          options.includeDeleted && options.canViewDeleted ? true : undefined,
      };
    }, [
      debouncedSearch,
      options.filterState,
      options.statusArchiveIds,
      options.canViewDeleted,
      options.tabScope,
      options.includeLegacy,
      options.includeDeleted,
    ]);

  const probeQueryKey = useMemo(
    () => ['activities', 'terminal-search-probe', probeParams] as const,
    [probeParams]
  );

  const probeEnabled =
    options.enabled && !options.includeCompleted && probeParams != null;

  const probeQuery = useQuery({
    queryKey: probeQueryKey,
    queryFn: ({ signal }) =>
      fetchActivityTerminalSearchProbe(probeParams!, signal),
    enabled: probeEnabled,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const probeStale =
    probeEnabled &&
    (probeQuery.isPlaceholderData ||
      (probeQuery.fetchStatus === 'fetching' && probeQuery.data != null));
  const probeData = probeStale ? undefined : probeQuery.data;
  const probeResultsReady =
    !probeEnabled || (!probeStale && probeQuery.fetchStatus === 'idle');

  const terminalMatchCount = probeData?.terminalMatchCount ?? 0;
  const terminalProbeCapped = probeData?.capped ?? false;
  const deletedMatchCount = probeData?.deletedMatchCount ?? 0;
  const deletedMatchCountCapped = probeData?.deletedMatchCountCapped ?? false;

  return {
    debouncedSearch,
    probeQuery,
    probeData,
    probeResultsReady,
    terminalMatchCount,
    terminalProbeCapped,
    deletedMatchCount,
    deletedMatchCountCapped,
    isProbePending: probeQuery.isPending && probeData == null,
  };
}
