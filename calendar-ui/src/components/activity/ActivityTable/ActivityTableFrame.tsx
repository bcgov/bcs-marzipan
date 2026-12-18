import { ChevronDown, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { UnshareActivityModal } from '@/components/activity/activities/UnshareActivityModal';
import { ErrorState } from '@/components/shared';
import { ContentSection } from '@/components/table/ContentSection';
import { FilterSection } from '@/components/table/FilterSection';
import { ManagementTableViewport } from '@/components/table/ManagementTableViewport';
import { TablePagination } from '@/components/table/TablePagination';
import {
  TableContentSummary,
  TableFilterSummary,
} from '@/components/table/TableSummaryBar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { ActivityTableCore } from '@/hooks/useActivityTableCore';
import { bulkDialogTargetCount } from '@/lib/activityBulkActions';
import { getFriendlyErrorMessage } from '@/lib/error-toast';
import { MINISTRY_TAB_LEAD_FILTER_CONFLICT_NOTE } from '@/lib/ministry-tab-lead-filter-conflict';

import { ActivityTableEmptyState } from './ActivityTableEmptyState';
import { ActivityTableFilters } from './ActivityTableFilters';
import { ActivityTableLayout } from './ActivityTableLayout';
import { ActivityTableSearchTerminalBar } from './ActivityTableSearchTerminalBar';

export interface ActivityTableFrameProps {
  core: ActivityTableCore;
  /** The grid's table element; rendered only when there are rows to show. */
  children: ReactNode;
  /** Optional column visibility control shown on the count row. */
  columnsMenu?: ReactNode;
}

/**
 * Shared chrome for every activity grid layout: filter bar, summary bar, bulk
 * actions, scroll container, pagination, and bulk action dialogs. Grid layouts
 * supply only the table element as children.
 */
export function ActivityTableFrame({
  core,
  children,
  columnsMenu,
}: ActivityTableFrameProps) {
  const {
    canBulkSelect,
    bulkMenu,
    loading,
    error,
    refetchActivities,
    data,
    filteredData,
    sortedData,
    pagination,
    onPaginationChange,
    tableScrollRef,
    selectedActivityIds,
    selectedActivityCount,
    selectedActivities,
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
    bulkUnsharePending,
    watchlistIds,
    toggleFavourite,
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
    searchTerminalDeletedMatchCount,
    onSearchTerminalShow,
    onSearchTerminalShowDeleted,
    onSearchTerminalBarDismiss,
    canViewDeleted,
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
    user,
  } = core;

  const tableSummaryOnClearFilters = hasActiveCriteria
    ? handleClearAllCriteria
    : undefined;

  const filterBar = (
    <ActivityTableFilters
      filterState={filterState}
      onFilterStateChange={handleFilterStateChange}
      searchKeyword={searchKeyword}
      onSearchKeywordChange={handleSearchKeywordChange}
      categoryOptions={categoryOptions}
      statusOptions={statusOptions}
      tagOptions={tagOptions}
      translationStatusOptions={translationStatusOptions}
      translationOptions={translationOptions}
      leadTeamOptions={leadTeamOptions}
      leadOrganizationOptions={leadOrganizationOptions}
      commsContactOptions={commsContactOptions}
      eventPlannerOptions={eventPlannerOptions}
      savedFilters={savedFiltersHook}
      activeSavedFilterId={activeSavedFilter?.id ?? null}
      onApplySavedFilter={handleApplySavedFilter}
      onResetAll={handleClearAllCriteria}
      hasClearableFilters={hasActiveCriteria}
    />
  );

  const filterSummary = (
    <TableFilterSummary
      appliedSavedFilterName={appliedSavedFilterName}
      appliedFilterTypeLabels={appliedFilterTypeLabels}
      filterDetailLines={filterDetailLines}
      onClearFilters={tableSummaryOnClearFilters}
      collapseSummaryOnNarrow
      className="min-w-0"
    />
  );

  const filterSection = <FilterSection>{filterBar}</FilterSection>;

  const bulkTargetCount =
    bulkDialog != null
      ? bulkDialogTargetCount(bulkDialog, bulkMenu, selectedActivityCount)
      : selectedActivityCount;

  const showBulkWorkflowItems =
    bulkMenu.issue.show ||
    bulkMenu.tags.show ||
    bulkMenu.sharing.show ||
    bulkMenu.flag.show ||
    bulkMenu.unshare.show ||
    bulkMenu.review.show ||
    bulkMenu.delete.show;

  const bulkSelectionLeading =
    canBulkSelect && selectedActivityCount > 0 ? (
      <span className="inline-flex flex-wrap items-center gap-5">
        <span className="font-medium">
          {selectedActivityCount} of {sortedData.length} activities selected
        </span>
        {bulkMenu.hasBatchActionsMenu ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={bulkActionPending}
              >
                Batch actions <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52">
              {bulkMenu.watchlistAdd ? (
                <DropdownMenuItem
                  onSelect={() => {
                    [...selectedActivityIds]
                      .filter((id) => !watchlistIds.includes(id))
                      .forEach((id) => toggleFavourite(id));
                  }}
                >
                  Add to watchlist
                </DropdownMenuItem>
              ) : null}
              {bulkMenu.watchlistRemove ? (
                <DropdownMenuItem
                  onSelect={() => {
                    [...selectedActivityIds]
                      .filter((id) => watchlistIds.includes(id))
                      .forEach((id) => toggleFavourite(id));
                  }}
                >
                  Remove from watchlist
                </DropdownMenuItem>
              ) : null}
              {showBulkWorkflowItems &&
              (bulkMenu.watchlistAdd || bulkMenu.watchlistRemove) ? (
                <DropdownMenuSeparator />
              ) : null}
              {bulkMenu.flag.show ? (
                <DropdownMenuItem onSelect={() => setBulkDialog('flag')}>
                  Flag
                </DropdownMenuItem>
              ) : null}
              {bulkMenu.issue.show ? (
                <DropdownMenuItem onSelect={() => setBulkDialog('issue')}>
                  Issue
                </DropdownMenuItem>
              ) : null}
              {bulkMenu.sharing.show ? (
                <DropdownMenuItem onSelect={() => setBulkDialog('sharing')}>
                  Shared with
                </DropdownMenuItem>
              ) : null}
              {bulkMenu.unshare.show ? (
                <DropdownMenuItem
                  onSelect={() => setUnshareModalOpen(true)}
                  disabled={eligibleBulkUnshareTeams.length === 0}
                >
                  Unshare
                </DropdownMenuItem>
              ) : null}
              {bulkMenu.tags.show ? (
                <DropdownMenuItem onSelect={() => setBulkDialog('tags')}>
                  Tags
                </DropdownMenuItem>
              ) : null}
              {(bulkMenu.review.show || bulkMenu.delete.show) &&
              (showBulkWorkflowItems ||
                bulkMenu.watchlistAdd ||
                bulkMenu.watchlistRemove) ? (
                <DropdownMenuSeparator />
              ) : null}
              {bulkMenu.review.show ? (
                <DropdownMenuItem onSelect={() => setBulkDialog('review')}>
                  Review
                </DropdownMenuItem>
              ) : null}
              {bulkMenu.delete.show ? (
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setBulkDialog('delete')}
                >
                  Delete
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </span>
    ) : null;

  const activityListFooter = (
    <TableContentSummary
      count={sortedData.length}
      singularLabel="activity"
      pluralLabel="activities"
      showCount={false}
      leading={
        <span className="inline-flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          {bulkSelectionLeading ?? (
            <span className="shrink-0 leading-normal font-medium">
              Showing {sortedData.length} activities
            </span>
          )}
          {filterSummary}
        </span>
      }
      filters={booleanFilters}
      actions={columnsMenu}
    />
  );

  const renderTableShell = (shellChildren: ReactNode) => (
    <ManagementTableViewport>
      {filterSection}
      <ContentSection className="flex min-h-0 flex-1 flex-col">
        {activityListFooter}
        <ActivityTableLayout scrollRef={tableScrollRef}>
          {shellChildren}
        </ActivityTableLayout>
      </ContentSection>
    </ManagementTableViewport>
  );

  if (loading) {
    return renderTableShell(
      <div className="flex flex-col items-center justify-center gap-3 py-12">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
        <span className="text-sm text-slate-600">Loading activities...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-10">
        <ErrorState
          title="Failed to load activities"
          message={getFriendlyErrorMessage(error)}
          onRetry={refetchActivities}
        />
      </div>
    );
  }

  if (data.length === 0) {
    return renderTableShell(
      <div className="flex min-h-0 flex-1 flex-col">
        <ActivityTableEmptyState
          variant={
            favouriteActivityIds !== undefined
              ? 'no-favourites'
              : hasActiveCriteria
                ? 'no-filter-match'
                : 'no-data'
          }
          onClearFilters={
            hasActiveCriteria && favouriteActivityIds === undefined
              ? handleClearAllCriteria
              : undefined
          }
        />
        {searchKeyword.trim() !== '' ? (
          <ActivityTableSearchTerminalBar
            ui={searchTerminalUi}
            deletedMatchCount={searchTerminalDeletedMatchCount}
            canViewDeleted={canViewDeleted}
            onShow={onSearchTerminalShow}
            onShowDeleted={onSearchTerminalShowDeleted}
            onDismiss={onSearchTerminalBarDismiss}
          />
        ) : null}
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={400}>
      <ManagementTableViewport>
        {filterSection}
        <ContentSection className="flex min-h-0 flex-1 flex-col">
          {activityListFooter}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <ActivityTableLayout scrollRef={tableScrollRef}>
              {filteredData.length === 0 ? (
                <ActivityTableEmptyState
                  variant={
                    favouriteActivityIds !== undefined
                      ? 'no-favourites'
                      : leadFilterConflictsWithMinistryTab ||
                          (hasActiveCriteria && searchKeyword.trim() === '')
                        ? 'no-filter-match'
                        : searchKeyword.trim() !== ''
                          ? searchTerminalUi.barVariant === 'noMatchesAnywhere'
                            ? 'no-search-match'
                            : 'no-search-match'
                          : hasActiveCriteria
                            ? 'no-filter-match'
                            : 'no-data'
                  }
                  conflictNote={
                    leadFilterConflictsWithMinistryTab
                      ? MINISTRY_TAB_LEAD_FILTER_CONFLICT_NOTE
                      : searchTerminalUi.barVariant === 'hiddenByStatusFilter'
                        ? 'Completed or archived activities may match your search but are hidden by your status filter.'
                        : completedHiddenByStatusFilterNote
                  }
                  onClearFilters={
                    hasActiveCriteria && favouriteActivityIds === undefined
                      ? handleClearAllCriteria
                      : undefined
                  }
                />
              ) : (
                children
              )}
            </ActivityTableLayout>
            {searchKeyword.trim() !== '' ? (
              <ActivityTableSearchTerminalBar
                ui={searchTerminalUi}
                deletedMatchCount={searchTerminalDeletedMatchCount}
                canViewDeleted={canViewDeleted}
                onShow={onSearchTerminalShow}
                onShowDeleted={onSearchTerminalShowDeleted}
                onDismiss={onSearchTerminalBarDismiss}
              />
            ) : null}
          </div>
          {filteredData.length > 0 && (
            <TablePagination
              totalItems={sortedData.length}
              page={pagination.pageIndex + 1}
              pageSize={pagination.pageSize}
              onPageChange={(page) =>
                onPaginationChange((prev) => ({ ...prev, pageIndex: page - 1 }))
              }
              onPageSizeChange={(pageSize) =>
                onPaginationChange((prev) => ({
                  ...prev,
                  pageSize,
                  pageIndex: 0,
                }))
              }
              scrollContainerRef={tableScrollRef}
              className="py-1"
            />
          )}
        </ContentSection>

        <Dialog
          open={bulkDialog !== null}
          onOpenChange={(open) => !open && setBulkDialog(null)}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {bulkDialog === 'review' &&
                  'Mark selected activities reviewed?'}
                {bulkDialog === 'issue' &&
                  'Mark selected activities as issues?'}
                {bulkDialog === 'tags' && 'Replace tags'}
                {bulkDialog === 'sharing' && 'Add shared-with teams'}
                {bulkDialog === 'flag' && 'Flag selected activities'}
                {bulkDialog === 'delete' && 'Delete selected activities?'}
              </DialogTitle>
              <DialogDescription>
                {bulkDialog === 'sharing' ? (
                  bulkTargetCount < selectedActivityCount ? (
                    <>
                      Adds teams to the Shared with list for {bulkTargetCount}{' '}
                      of {selectedActivityCount} selected activit
                      {selectedActivityCount === 1 ? 'y' : 'ies'} without
                      removing existing shares. Activities you cannot edit are
                      skipped.
                    </>
                  ) : (
                    <>
                      Adds teams to the Shared with list for {bulkTargetCount}{' '}
                      selected activit
                      {bulkTargetCount === 1 ? 'y' : 'ies'} without removing
                      existing shares.
                    </>
                  )
                ) : bulkTargetCount < selectedActivityCount ? (
                  <>
                    This updates {bulkTargetCount} of {selectedActivityCount}{' '}
                    selected activit
                    {selectedActivityCount === 1 ? 'y' : 'ies'}. Activities you
                    cannot edit are skipped.
                  </>
                ) : (
                  <>
                    This updates {bulkTargetCount} selected activit
                    {bulkTargetCount === 1 ? 'y' : 'ies'}.
                  </>
                )}
              </DialogDescription>
            </DialogHeader>
            {bulkDialog === 'tags' && (
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {tags.map((tag) => (
                  <label
                    key={tag.id}
                    className="flex items-center gap-2 text-sm"
                  >
                    <Checkbox
                      checked={selectedTagIds.includes(tag.id)}
                      onCheckedChange={(checked) =>
                        setSelectedTagIds((current) =>
                          checked === true
                            ? [...current, tag.id]
                            : current.filter((id) => id !== tag.id)
                        )
                      }
                    />
                    {tag.displayName ?? tag.label ?? String(tag.id)}
                  </label>
                ))}
              </div>
            )}
            {bulkDialog === 'sharing' && (
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {teams.map((team) => (
                  <label
                    key={team.id}
                    className="flex items-center gap-2 text-sm"
                  >
                    <Checkbox
                      checked={selectedTeamIds.includes(team.id)}
                      onCheckedChange={(checked) =>
                        setSelectedTeamIds((current) =>
                          checked === true
                            ? [...current, team.id]
                            : current.filter((id) => id !== team.id)
                        )
                      }
                    />
                    {team.name}
                  </label>
                ))}
              </div>
            )}
            {bulkDialog === 'flag' && (
              <div className="space-y-3">
                <Select
                  value={selectedFlagTeamId}
                  onValueChange={(value) => {
                    setSelectedFlagTeamId(value);
                    setSelectedAssigneeIds([]);
                  }}
                >
                  <SelectTrigger aria-label="Flag team">
                    <SelectValue placeholder="Choose one of your teams" />
                  </SelectTrigger>
                  <SelectContent>
                    {teams
                      .filter((team) => (user?.teamIds ?? []).includes(team.id))
                      .map((team) => (
                        <SelectItem key={team.id} value={String(team.id)}>
                          {team.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {selectedFlagTeamId && user && (
                  <div className="max-h-48 space-y-2 overflow-y-auto">
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={selectedAssigneeIds.includes(user.id)}
                        onCheckedChange={(checked) =>
                          setSelectedAssigneeIds(
                            checked === true ? [user.id] : []
                          )
                        }
                      />
                      Flag me ({user.displayName})
                    </label>
                  </div>
                )}
              </div>
            )}
            {bulkDialog === 'delete' && (
              <Textarea
                value={deleteReason}
                onChange={(event) => setDeleteReason(event.target.value)}
                placeholder="Provide a reason for deleting these activities"
                maxLength={1000}
              />
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={bulkActionPending}
                onClick={() => setBulkDialog(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={
                  bulkActionPending ||
                  (bulkDialog != null && bulkTargetCount === 0) ||
                  (bulkDialog === 'sharing' && selectedTeamIds.length === 0) ||
                  (bulkDialog === 'flag' &&
                    (!selectedFlagTeamId ||
                      selectedAssigneeIds.length === 0)) ||
                  (bulkDialog === 'delete' && deleteReason.trim().length < 10)
                }
                onClick={() => void handleBulkOperation()}
              >
                {bulkActionPending ? 'Updating...' : 'Confirm'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <UnshareActivityModal
          open={unshareModalOpen}
          onOpenChange={setUnshareModalOpen}
          mode="bulk"
          activityIds={[...selectedActivityIds]}
          activities={selectedActivities.map((row) => ({
            sharedWithTeamIds: row.sharedWithTeamIds,
            visibility: row.visibility,
          }))}
          eligibleTeams={eligibleBulkUnshareTeams}
          onConfirm={(teamId) => void handleBulkUnshareConfirm(teamId)}
          isPending={bulkUnsharePending}
        />
      </ManagementTableViewport>
    </TooltipProvider>
  );
}
