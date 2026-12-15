import { arrayMove } from '@dnd-kit/sortable';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Link } from 'react-router-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { PERMISSIONS } from '@corpcal/shared';
import type { TeamListItem } from '@corpcal/shared/api/types';
import { fetchTeamsList, reorderTeams } from '@/api/teamsApi';
import { LookupReorderMenu } from '@/components/admin/LookupReorderMenu';
import { ActiveInactiveBadge } from '@/components/shared/ActiveInactiveBadge';
import { ContentSection } from '@/components/table/ContentSection';
import { FilterSection } from '@/components/table/FilterSection';
import { GenericDataTable } from '@/components/table/GenericDataTable';
import { ManagementTableViewport } from '@/components/table/ManagementTableViewport';
import { TableScrollContainer } from '@/components/table/TableScrollContainer';
import {
  TableContentSummary,
  TableFilterSummary,
  TableSummaryBooleanFilters,
} from '@/components/table/TableSummaryBar';
import { TeamManagementFilters } from '@/components/teams/TeamManagementFilters';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useLookupReorderInteraction } from '@/hooks/useLookupReorderInteraction';
import { useReorderRowHighlight } from '@/hooks/useReorderRowHighlight';
import { showErrorToast } from '@/lib/error-toast';
import { lookupQueryKeys } from '@/lib/lookupQueryKeys';
import {
  buildTeamAppliedFilterTypeLabels,
  buildTeamFilterDetailLines,
  hasTeamClearableFilters,
} from '@/lib/management-filter-summary';

const SKELETON_ROW_COUNT = 8;
const SKELETON_DELAY_MS = 300;

const DEFAULT_SORT_KEY = 'sortOrder';
const DEFAULT_SORT_DIRECTION = 'asc' as const;

type TeamSortKey = 'sortOrder' | 'displayName' | 'members';

function compareTeams(
  a: TeamListItem,
  b: TeamListItem,
  sortKey: TeamSortKey,
  direction: 'asc' | 'desc'
): number {
  const mult = direction === 'asc' ? 1 : -1;
  switch (sortKey) {
    case 'sortOrder':
      return (
        mult *
        (a.sortOrder - b.sortOrder ||
          (a.displayName ?? a.name ?? '')
            .toLowerCase()
            .localeCompare((b.displayName ?? b.name ?? '').toLowerCase()))
      );
    case 'displayName': {
      const na = (a.displayName ?? a.name ?? '').toLowerCase();
      const nb = (b.displayName ?? b.name ?? '').toLowerCase();
      return mult * na.localeCompare(nb);
    }
    case 'members':
      return mult * (a.memberCount - b.memberCount);
    default:
      return 0;
  }
}

export function TeamsTabContent() {
  const { hasPermission } = useAuth();
  const canEditTeams = hasPermission(PERMISSIONS.TEAMS.EDIT);
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [sortKey, setSortKey] = useState<TeamSortKey | null>(DEFAULT_SORT_KEY);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>(
    DEFAULT_SORT_DIRECTION
  );
  const [showInactive, setShowInactive] = useState(false);
  const [reorderInteraction, setReorderInteraction] =
    useLookupReorderInteraction();
  const tableScrollRef = useRef<HTMLDivElement>(null);

  const listQueryKey = lookupQueryKeys.teamsList(showInactive);

  const {
    data: teams = [],
    isLoading,
    isFetchedAfterMount,
  } = useQuery({
    queryKey: listQueryKey,
    queryFn: () => fetchTeamsList(!showInactive),
  });

  const {
    highlightedRowIds,
    highlightTicks,
    flashReorderedRows,
    clearHighlight,
  } = useReorderRowHighlight();

  const reorderMutation = useMutation({
    mutationFn: reorderTeams,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: lookupQueryKeys.teams() });
      void queryClient.invalidateQueries({
        queryKey: lookupQueryKeys.activityTeamSharing(),
      });
      void queryClient.invalidateQueries({
        queryKey: lookupQueryKeys.teamsLeadOptions(),
      });
    },
    onError: (error: unknown) => {
      clearHighlight();
      void queryClient.invalidateQueries({ queryKey: listQueryKey });
      showErrorToast(error);
    },
  });

  const [showSkeleton, setShowSkeleton] = useState(false);
  useEffect(() => {
    if (!isLoading) {
      setShowSkeleton(false);
      return;
    }
    const id = window.setTimeout(
      () => setShowSkeleton(true),
      SKELETON_DELAY_MS
    );
    return () => window.clearTimeout(id);
  }, [isLoading]);

  const filteredTeams = useMemo(() => {
    if (!keyword.trim()) return teams;
    const q = keyword.trim().toLowerCase();
    return teams.filter((team) => {
      const displayName = (team.displayName ?? '').toLowerCase();
      const name = (team.name ?? '').toLowerCase();
      const description = (team.description ?? '').toLowerCase();
      const abbrev = (team.abbreviation ?? '').toLowerCase();
      return (
        displayName.includes(q) ||
        name.includes(q) ||
        description.includes(q) ||
        abbrev.includes(q)
      );
    });
  }, [teams, keyword]);

  const sortedTeams = useMemo(() => {
    const key = sortKey ?? DEFAULT_SORT_KEY;
    const dir = sortKey !== null ? sortDirection : DEFAULT_SORT_DIRECTION;
    return [...filteredTeams].sort((a, b) => compareTeams(a, b, key, dir));
  }, [filteredTeams, sortKey, sortDirection]);

  const canReorder =
    canEditTeams &&
    keyword.trim() === '' &&
    (sortKey ?? DEFAULT_SORT_KEY) === 'sortOrder';

  const orderControlsReady =
    isFetchedAfterMount && !reorderMutation.isPending && !isLoading;

  const saveOrder = (orderedIds: number[]) => {
    const beforeIds = sortedTeams.map((item) => item.id);
    flashReorderedRows(beforeIds, orderedIds);
    const position = new Map(orderedIds.map((id, index) => [id, index + 1]));
    queryClient.setQueryData<TeamListItem[]>(listQueryKey, (old) =>
      old?.map((item) => ({
        ...item,
        sortOrder: position.get(item.id) ?? item.sortOrder,
      }))
    );
    reorderMutation.mutate(orderedIds);
  };

  const handleReorder = (activeId: string, overId: string) => {
    if (!orderControlsReady || !canReorder) return;
    const from = sortedTeams.findIndex((i) => String(i.id) === activeId);
    const to = sortedTeams.findIndex((i) => String(i.id) === overId);
    if (from < 0 || to < 0) return;
    saveOrder(arrayMove(sortedTeams, from, to).map((i) => i.id));
  };

  const handleMoveRow = (rowId: string, direction: 'up' | 'down') => {
    if (!orderControlsReady || !canReorder) return;
    const index = sortedTeams.findIndex((i) => String(i.id) === rowId);
    if (index < 0) return;
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= sortedTeams.length) return;
    saveOrder(arrayMove(sortedTeams, index, target).map((i) => i.id));
  };

  const teamColumns = useMemo<ColumnDef<TeamListItem>[]>(
    () => [
      {
        accessorKey: 'displayName',
        header: 'Display name',
        enableSorting: false,
        meta: {
          colClassName: 'w-[14%]',
          tdClassName: 'max-w-0 overflow-hidden',
        },
        cell: ({ row }) => {
          const team = row.original;
          const teamLabel = team.displayName ?? team.name ?? '-';
          return (
            <Link
              to={`/teams/${team.id}`}
              className="block truncate font-medium text-slate-900 hover:underline"
              onClick={(e) => e.stopPropagation()}
              title={teamLabel}
            >
              {teamLabel}
            </Link>
          );
        },
      },
      {
        accessorKey: 'abbreviation',
        header: 'Abbr',
        enableSorting: false,
        meta: {
          colClassName: 'w-[10ch]',
          tdClassName: 'whitespace-nowrap',
        },
        cell: ({ row }) => (
          <span className="text-slate-600 tabular-nums">
            {row.original.abbreviation}
          </span>
        ),
      },
      {
        id: 'ministry',
        header: 'Ministry',
        enableSorting: false,
        meta: {
          colClassName: 'w-[18%]',
        },
        cell: ({ row }) => (
          <span className="block truncate text-slate-600">
            {row.original.primaryOrganizationName ?? '-'}
          </span>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Description',
        enableSorting: false,
        meta: {
          tdClassName: 'max-w-0 overflow-hidden',
        },
        cell: ({ row }) => {
          const text = row.original.description?.trim() || '-';
          return (
            <span
              className="block truncate text-slate-600"
              title={text !== '-' ? text : undefined}
            >
              {text}
            </span>
          );
        },
      },
      {
        id: 'members',
        header: 'Members',
        enableSorting: false,
        meta: {
          colClassName: 'w-32',
          tdClassName: 'whitespace-nowrap',
        },
        cell: ({ row }) => {
          const count = row.original.memberCount;
          return (
            <span className="text-slate-600">
              {count} {count === 1 ? 'member' : 'members'}
            </span>
          );
        },
      },
      {
        accessorKey: 'isActive',
        header: 'Status',
        enableSorting: false,
        meta: {
          colClassName: 'w-28',
        },
        cell: ({ row }) => (
          <ActiveInactiveBadge isActive={row.original.isActive} />
        ),
      },
    ],
    []
  );

  const handleSortChange = (key: string | null, direction: 'asc' | 'desc') => {
    setSortKey(key as TeamSortKey | null);
    setSortDirection(direction);
  };

  const appliedFilterTypeLabels = useMemo(
    () => buildTeamAppliedFilterTypeLabels({ keyword }),
    [keyword]
  );

  const filterDetailLines = useMemo(
    () => buildTeamFilterDetailLines({ keyword }),
    [keyword]
  );

  const showClearFilters = hasTeamClearableFilters({ keyword });

  const clearAllFilters = useCallback(() => {
    setKeyword('');
  }, []);

  return (
    <ManagementTableViewport>
      <FilterSection>
        <TeamManagementFilters
          keyword={keyword}
          onKeywordChange={setKeyword}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={handleSortChange}
          defaultSortKey={DEFAULT_SORT_KEY}
          defaultSortDirection={DEFAULT_SORT_DIRECTION}
        />
        <TableFilterSummary
          appliedFilterTypeLabels={appliedFilterTypeLabels}
          filterDetailLines={filterDetailLines}
          onClearFilters={showClearFilters ? clearAllFilters : undefined}
        />
      </FilterSection>

      <ContentSection className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-4">
          <TableContentSummary
            className="min-w-0 flex-1 gap-2"
            count={sortedTeams.length}
            singularLabel="team"
            pluralLabel="teams"
          />
          <div className="inline-flex shrink-0 flex-wrap items-center gap-4">
            <TableSummaryBooleanFilters
              filters={[
                {
                  id: 'show-inactive',
                  label: 'Show inactive',
                  checked: showInactive,
                  onCheckedChange: setShowInactive,
                },
              ]}
            />
            {canReorder ? (
              <LookupReorderMenu
                dragEnabled={reorderInteraction === 'drag'}
                disabled={!orderControlsReady}
                onDragEnabledChange={(drag) =>
                  setReorderInteraction(drag ? 'drag' : 'step')
                }
              />
            ) : null}
          </div>
        </div>
        <TableScrollContainer ref={tableScrollRef} layout="fill">
          {isLoading && showSkeleton ? (
            <table className="w-full min-w-[720px]" role="grid">
              <tbody>
                {Array.from({ length: SKELETON_ROW_COUNT }, (_, i) => (
                  <tr key={i} aria-hidden>
                    <td className="p-3">
                      <Skeleton className="h-5 w-32" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : sortedTeams.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              {keyword.trim()
                ? 'No teams match your search'
                : showInactive
                  ? 'No teams found'
                  : 'No active teams. Show inactive to see all.'}
            </div>
          ) : (
            <GenericDataTable
              data={sortedTeams}
              columns={teamColumns}
              getRowId={(row) => String(row.id)}
              tableClassName="min-w-[720px]"
              showOrderColumn
              getOrderDisplayValue={(row) => row.sortOrder}
              orderColumnClassName="w-24 min-w-24 max-w-24"
              reorderInteraction={reorderInteraction}
              onReorder={canReorder ? handleReorder : undefined}
              reorderDisabled={!orderControlsReady}
              onMoveUp={
                canReorder ? (rowId) => handleMoveRow(rowId, 'up') : undefined
              }
              onMoveDown={
                canReorder ? (rowId) => handleMoveRow(rowId, 'down') : undefined
              }
              highlightedRowIds={highlightedRowIds}
              highlightTicks={highlightTicks}
            />
          )}
        </TableScrollContainer>
      </ContentSection>
    </ManagementTableViewport>
  );
}
