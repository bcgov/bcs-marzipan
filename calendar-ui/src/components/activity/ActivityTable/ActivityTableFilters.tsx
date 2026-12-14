import { Search, X } from 'lucide-react';
import { useCallback, useMemo, type ReactNode } from 'react';

import {
  EMPTY_BOUNDED_CALENDAR_DATE_RANGE,
  hasActivityFilterCriteria,
  isBoundedCalendarDateRangeActive,
  isCommitableActivityListDateRange,
  type ActivityFilterState,
} from '@corpcal/shared';
import { LONG_TERM_LOOK_AHEAD_FILTER_KEY } from '@corpcal/shared/reports/look-ahead';
import type { SavedFilterResponse } from '@corpcal/shared/schemas';
import {
  ResponsiveFilterRow,
  type ResponsiveFilterSlot,
} from '@/components/shared/ResponsiveFilterRow';
import { Input } from '@/components/ui/input';
import { FilterCheckboxDropdownPanel } from '@/components/users/FilterCheckboxDropdown';
import { useActivityListCommittedDateRange } from '@/hooks/useActivityListCommittedDateRange';
import {
  findLongTermOutlookSectionRow,
  getLookAheadSectionLabelFromRows,
  useLookAheadSectionRows,
} from '@/hooks/useLookAheadSectionRows';
import type { UseSavedFiltersReturn } from '@/hooks/useSavedFilters';
import { buildValidFilterLookupsFromOptions } from '@/lib/activity-filter-lookups';
import type { ActivityFilterSummaryContext } from '@/lib/activity-filter-summary';
import {
  sanitizeSavedFilterPayload,
  type ValidFilterLookups,
} from '@/lib/savedFilterSanitize';
import type { OptionItem } from '@/schemas/types';

import { AuditDateRangeFilterPanel } from './AuditDateRangeFilterPanel';
import {
  CategoriesFilterPanel,
  type CategoryFilterOption,
} from './CategoriesFilter';
import {
  IdSearchableFilterPanel,
  type IdSearchableFilterOption,
} from './IdSearchableFilterPanel';
import {
  LeadOrgFilterPanel,
  type LeadOrgFilterOption,
} from './LeadOrgFilterPanel';
import {
  LeadTeamFilterPanel,
  type LeadTeamFilterOption,
} from './LeadTeamFilterPanel';
import { LookAheadFilterPanel } from './LookAheadFilter';
import { ScheduledDateFilterPanel } from './ScheduledDateFilter';
import { scheduledDateFilterPopoverInteractOutside } from './scheduledDatePopoverOutside';
import { TagsFilterPanel, type TagFilterOption } from './TagsFilter';
import {
  TranslationsFilterPanel,
  type TranslationFilterOption,
  type TranslationStatusFilterOption,
} from './TranslationsFilter';

export type LeadFilterOption = IdSearchableFilterOption;

type IdArrayFilterStateKey = 'commsContactLeadUserIds' | 'eventPlannerLeadIds';

export function buildIdArrayFilterSlot(
  key: string,
  label: string,
  stateKey: IdArrayFilterStateKey,
  options: IdSearchableFilterOption[],
  filterState: ActivityFilterState,
  onFilterStateChange: (state: ActivityFilterState) => void,
  searchPlaceholder: string,
  searchAriaLabel: string
): ResponsiveFilterSlot {
  const selectedIds = filterState[stateKey];
  return {
    key,
    label,
    panel: (
      <IdSearchableFilterPanel
        options={options}
        selectedIds={selectedIds}
        onSelectedIdsChange={(ids) =>
          onFilterStateChange({ ...filterState, [stateKey]: ids })
        }
        searchPlaceholder={searchPlaceholder}
        searchAriaLabel={searchAriaLabel}
      />
    ),
    triggerProps: {
      active: selectedIds.length > 0,
      count: selectedIds.length,
      onClear: () => onFilterStateChange({ ...filterState, [stateKey]: [] }),
      clearAriaLabel: `Clear ${label} filter`,
    },
  };
}

export interface ActivityTableFiltersProps {
  filterState: ActivityFilterState;
  onFilterStateChange: (state: ActivityFilterState) => void;
  searchKeyword: string;
  onSearchKeywordChange: (value: string) => void;
  categoryOptions: CategoryFilterOption[];
  statusOptions: OptionItem[];
  tagOptions: TagFilterOption[];
  leadTeamOptions: LeadTeamFilterOption[];
  leadOrganizationOptions: LeadOrgFilterOption[];
  commsContactOptions: LeadFilterOption[];
  eventPlannerOptions: LeadFilterOption[];
  translationStatusOptions: TranslationStatusFilterOption[];
  translationOptions: TranslationFilterOption[];
  savedFilters?: UseSavedFiltersReturn;
  onApplySavedFilter?: (
    filterState: ActivityFilterState,
    searchKeyword: string,
    appliedFrom: { id: number; name: string }
  ) => void;
  activeSavedFilterId?: number | null;
  /** Overrides default saved-filter parsing (e.g. Look Ahead projection). */
  parseSavedFilterForDraft?: (savedFilter: SavedFilterResponse) => {
    filterState: ActivityFilterState;
    searchKeyword: string;
  };
  /** Resets search, saved filter selection, and filter state to the view baseline. */
  onResetAll?: () => void;
  /** When true, overflow filter trigger shows a clear-all control wired to `onResetAll`. */
  hasClearableFilters?: boolean;
  /** When false, omits the scheduled date filter slot (e.g. activity-list report modal). */
  includeScheduledDateFilter?: boolean;
  trailingContent?: ReactNode;
  reservedWidthForTrailing?: number;
}

/**
 * True when any filter criteria are present in `filterState`.
 */
export function hasAnyActivityTableFilterActive(
  filterState: ActivityFilterState
): boolean {
  return hasActivityFilterCriteria(filterState);
}

export function ActivityTableFilters({
  filterState,
  onFilterStateChange,
  searchKeyword,
  onSearchKeywordChange,
  categoryOptions,
  statusOptions,
  tagOptions,
  leadTeamOptions,
  leadOrganizationOptions,
  commsContactOptions,
  eventPlannerOptions,
  translationStatusOptions,
  translationOptions,
  savedFilters,
  onApplySavedFilter,
  activeSavedFilterId = null,
  parseSavedFilterForDraft: parseSavedFilterForDraftOverride,
  onResetAll,
  hasClearableFilters = false,
  includeScheduledDateFilter = true,
  trailingContent,
  reservedWidthForTrailing,
}: ActivityTableFiltersProps) {
  const { rows: lookAheadSectionRows } = useLookAheadSectionRows();
  const getLookAheadSectionLabel = useCallback(
    (value: string) => {
      if (value === LONG_TERM_LOOK_AHEAD_FILTER_KEY) {
        return (
          findLongTermOutlookSectionRow(lookAheadSectionRows)?.uiLabel ?? value
        );
      }
      return getLookAheadSectionLabelFromRows(lookAheadSectionRows, value);
    },
    [lookAheadSectionRows]
  );

  const summaryContext = useMemo((): ActivityFilterSummaryContext => {
    return {
      statusOptions,
      categoryOptions,
      tagOptions,
      leadTeamOptions,
      leadOrganizationOptions: leadOrganizationOptions.map((o) => ({
        value: String(o.value),
        label: o.label,
      })),
      commsContactOptions,
      eventPlannerOptions,
      translationStatusOptions,
      translationOptions,
      getLookAheadSectionLabel,
    };
  }, [
    statusOptions,
    categoryOptions,
    tagOptions,
    leadTeamOptions,
    leadOrganizationOptions,
    commsContactOptions,
    eventPlannerOptions,
    translationStatusOptions,
    translationOptions,
    getLookAheadSectionLabel,
  ]);

  const validFilterLookupsForPreview = useMemo(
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

  const parseSavedFilterForDraftDefault = useCallback(
    (sf: SavedFilterResponse) => {
      const { filterState: parsed, searchKeyword: sk } =
        sanitizeSavedFilterPayload(
          {
            filterState: sf.filterState,
            searchKeyword: sf.searchKeyword,
          },
          validFilterLookupsForPreview
        );
      return { filterState: parsed, searchKeyword: sk };
    },
    [validFilterLookupsForPreview]
  );

  const parseSavedFilterForDraft =
    parseSavedFilterForDraftOverride ?? parseSavedFilterForDraftDefault;

  const onCommitDateRange = useCallback(
    (dateRange: ActivityFilterState['dateRange']) => {
      onFilterStateChange({
        ...filterState,
        dateRange,
      });
    },
    [filterState, onFilterStateChange]
  );

  const scheduledDateRangeCommit = useActivityListCommittedDateRange(
    filterState.dateRange,
    onCommitDateRange
  );

  const scheduledDatePopoverHandlers = useMemo(
    () => ({
      onInteractOutside: scheduledDateFilterPopoverInteractOutside,
      onPointerDownOutside: scheduledDateFilterPopoverInteractOutside,
    }),
    []
  );

  const handleCategoryChange = useCallback(
    (categoryIds: number[]) => {
      onFilterStateChange({
        ...filterState,
        categoryIds,
      });
    },
    [filterState, onFilterStateChange]
  );

  const handleStatusChange = useCallback(
    (values: string[]) => {
      onFilterStateChange({
        ...filterState,
        activityStatusIds: values
          .map((v) => parseInt(v, 10))
          .filter((n) => !Number.isNaN(n)),
      });
    },
    [filterState, onFilterStateChange]
  );

  const handleTagIdsChange = useCallback(
    (tagIds: number[]) => {
      onFilterStateChange({
        ...filterState,
        tagIds,
      });
    },
    [filterState, onFilterStateChange]
  );

  const handleTranslationRequiredStatusIdsChange = useCallback(
    (translationRequiredStatusIds: number[]) => {
      onFilterStateChange({
        ...filterState,
        translationRequiredStatusIds,
      });
    },
    [filterState, onFilterStateChange]
  );

  const handleTranslationLanguageIdsChange = useCallback(
    (translationLanguageIds: number[]) => {
      onFilterStateChange({
        ...filterState,
        translationLanguageIds,
      });
    },
    [filterState, onFilterStateChange]
  );

  const categorySelectedIds = filterState.categoryIds;
  const statusSelectedValues = filterState.activityStatusIds.map(String);

  const scheduledDateSlot = useMemo<ResponsiveFilterSlot>(
    () => ({
      key: 'scheduledDate',
      label: 'Date',
      panel: (
        <ScheduledDateFilterPanel
          commitOnClose
          committedDateRange={filterState.dateRange}
          draftDateRange={scheduledDateRangeCommit.draftDateRange}
          onDraftDateRangeChange={scheduledDateRangeCommit.setDraftDateRange}
          filterState={filterState}
          onFilterStateChange={onFilterStateChange}
        />
      ),
      popoverControl: {
        open: scheduledDateRangeCommit.popoverOpen,
        onOpenChange: scheduledDateRangeCommit.onPopoverOpenChange,
      },
      popoverContentHandlers: scheduledDatePopoverHandlers,
      triggerProps: {
        active:
          isCommitableActivityListDateRange(filterState.dateRange) ||
          filterState.dateConfirmedFilter !== 'any' ||
          filterState.timeConfirmedFilter !== 'any',
        count:
          (isCommitableActivityListDateRange(filterState.dateRange) ? 1 : 0) +
          (filterState.dateConfirmedFilter !== 'any' ? 1 : 0) +
          (filterState.timeConfirmedFilter !== 'any' ? 1 : 0),
        onClear: () =>
          onFilterStateChange({
            ...filterState,
            dateRange: {
              startDate: '',
              endDate: '',
              noStartDate: false,
              noEndDate: false,
            },
            dateConfirmedFilter: 'any',
            timeConfirmedFilter: 'any',
          }),
        clearAriaLabel: 'Clear Datetime filter',
      },
    }),
    [
      filterState,
      onFilterStateChange,
      scheduledDateRangeCommit.draftDateRange,
      scheduledDateRangeCommit.onPopoverOpenChange,
      scheduledDateRangeCommit.popoverOpen,
      scheduledDateRangeCommit.setDraftDateRange,
      scheduledDatePopoverHandlers,
    ]
  );

  const filterSlots = useMemo<ResponsiveFilterSlot[]>(
    () => [
      ...(includeScheduledDateFilter ? [scheduledDateSlot] : []),
      {
        key: 'category',
        label: 'Category',
        panel: (
          <CategoriesFilterPanel
            categoryOptions={categoryOptions}
            selectedCategoryIds={categorySelectedIds}
            onCategoryIdsChange={handleCategoryChange}
          />
        ),
        triggerProps: {
          active: categorySelectedIds.length > 0,
          count: categorySelectedIds.length,
          onClear: () => handleCategoryChange([]),
          clearAriaLabel: 'Clear Category filter',
        },
      },
      {
        key: 'lead',
        label: 'Team/ministry',
        panel: (
          <LeadTeamFilterPanel
            teamOptions={leadTeamOptions}
            selectedTeamIds={filterState.leadTeamIds}
            onSelectedTeamIdsChange={(leadTeamIds) =>
              onFilterStateChange({ ...filterState, leadTeamIds })
            }
          />
        ),
        triggerProps: {
          active: filterState.leadTeamIds.length > 0,
          count: filterState.leadTeamIds.length,
          onClear: () =>
            onFilterStateChange({ ...filterState, leadTeamIds: [] }),
          clearAriaLabel: 'Clear Team/ministry filter',
        },
      },
      buildIdArrayFilterSlot(
        'commsContact',
        'Comms contact',
        'commsContactLeadUserIds',
        commsContactOptions,
        filterState,
        onFilterStateChange,
        'Search comms contacts...',
        'Search comms contacts'
      ),
      {
        key: 'status',
        label: 'Status',
        panel: (
          <FilterCheckboxDropdownPanel
            options={statusOptions}
            selectedValues={statusSelectedValues}
            onChange={handleStatusChange}
            emptyMessage="No results"
          />
        ),
        triggerProps: {
          active: statusSelectedValues.length > 0,
          count: statusSelectedValues.length,
          onClear: () => handleStatusChange([]),
          clearAriaLabel: 'Clear Status filter',
        },
      },
      {
        key: 'lookAhead',
        label: 'Look Ahead',
        panel: (
          <LookAheadFilterPanel
            filterState={filterState}
            onFilterStateChange={onFilterStateChange}
          />
        ),
        triggerProps: {
          active:
            filterState.lookAheadStatusValues.length > 0 ||
            filterState.lookAheadSectionValues.length > 0,
          count:
            filterState.lookAheadStatusValues.length +
            filterState.lookAheadSectionValues.length,
          onClear: () =>
            onFilterStateChange({
              ...filterState,
              lookAheadStatusValues: [],
              lookAheadSectionValues: [],
            }),
          clearAriaLabel: 'Clear Look Ahead filter',
        },
      },
      {
        key: 'tags',
        label: 'Tags',
        panel: (
          <TagsFilterPanel
            tagOptions={tagOptions}
            selectedTagIds={filterState.tagIds}
            onTagIdsChange={handleTagIdsChange}
          />
        ),
        triggerProps: {
          active: filterState.tagIds.length > 0,
          count: filterState.tagIds.length,
          onClear: () => handleTagIdsChange([]),
          clearAriaLabel: 'Clear Tags filter',
        },
      },
      {
        key: 'translations',
        label: 'Translations',
        panel: (
          <TranslationsFilterPanel
            translationStatusOptions={translationStatusOptions}
            translationOptions={translationOptions}
            selectedStatusIds={filterState.translationRequiredStatusIds}
            selectedLanguageIds={filterState.translationLanguageIds}
            onStatusIdsChange={handleTranslationRequiredStatusIdsChange}
            onLanguageIdsChange={handleTranslationLanguageIdsChange}
          />
        ),
        triggerProps: {
          active:
            filterState.translationRequiredStatusIds.length > 0 ||
            filterState.translationLanguageIds.length > 0,
          count:
            filterState.translationRequiredStatusIds.length +
            filterState.translationLanguageIds.length,
          onClear: () =>
            onFilterStateChange({
              ...filterState,
              translationRequiredStatusIds: [],
              translationLanguageIds: [],
            }),
          clearAriaLabel: 'Clear Translations filter',
        },
      },
      {
        key: 'leadOrganization',
        label: 'Lead org',
        panel: (
          <LeadOrgFilterPanel
            organizationOptions={leadOrganizationOptions}
            selectedIds={filterState.leadOrganizationIds}
            onSelectedIdsChange={(leadOrganizationIds) =>
              onFilterStateChange({ ...filterState, leadOrganizationIds })
            }
          />
        ),
        triggerProps: {
          active: filterState.leadOrganizationIds.length > 0,
          count: filterState.leadOrganizationIds.length,
          onClear: () =>
            onFilterStateChange({ ...filterState, leadOrganizationIds: [] }),
          clearAriaLabel: 'Clear Lead org filter',
        },
      },
      buildIdArrayFilterSlot(
        'eventPlanner',
        'Event planner',
        'eventPlannerLeadIds',
        eventPlannerOptions,
        filterState,
        onFilterStateChange,
        'Search event planners...',
        'Search event planners'
      ),
      {
        key: 'createdDate',
        label: 'Created',
        panel: (
          <AuditDateRangeFilterPanel
            title="Created date"
            value={filterState.createdDateRange}
            onChange={(createdDateRange) =>
              onFilterStateChange({ ...filterState, createdDateRange })
            }
          />
        ),
        triggerProps: {
          active: isBoundedCalendarDateRangeActive(
            filterState.createdDateRange
          ),
          count: isBoundedCalendarDateRangeActive(filterState.createdDateRange)
            ? 1
            : 0,
          onClear: () =>
            onFilterStateChange({
              ...filterState,
              createdDateRange: { ...EMPTY_BOUNDED_CALENDAR_DATE_RANGE },
            }),
          clearAriaLabel: 'Clear Created filter',
        },
      },
      {
        key: 'lastUpdatedDate',
        label: 'Last updated',
        panel: (
          <AuditDateRangeFilterPanel
            title="Last updated date"
            value={filterState.lastUpdatedDateRange}
            onChange={(lastUpdatedDateRange) =>
              onFilterStateChange({ ...filterState, lastUpdatedDateRange })
            }
          />
        ),
        triggerProps: {
          active: isBoundedCalendarDateRangeActive(
            filterState.lastUpdatedDateRange
          ),
          count: isBoundedCalendarDateRangeActive(
            filterState.lastUpdatedDateRange
          )
            ? 1
            : 0,
          onClear: () =>
            onFilterStateChange({
              ...filterState,
              lastUpdatedDateRange: { ...EMPTY_BOUNDED_CALENDAR_DATE_RANGE },
            }),
          clearAriaLabel: 'Clear Last updated filter',
        },
      },
    ],
    [
      filterState,
      onFilterStateChange,
      categoryOptions,
      categorySelectedIds,
      handleCategoryChange,
      includeScheduledDateFilter,
      scheduledDateSlot,
      handleStatusChange,
      handleTagIdsChange,
      handleTranslationRequiredStatusIdsChange,
      handleTranslationLanguageIdsChange,
      statusOptions,
      statusSelectedValues,
      tagOptions,
      translationStatusOptions,
      translationOptions,
      leadTeamOptions,
      leadOrganizationOptions,
      commsContactOptions,
      eventPlannerOptions,
    ]
  );

  return (
    <div
      className="flex flex-nowrap items-center gap-2"
      role="search"
      aria-label="Filter activities by date, category, team, comms contact, status, Look Ahead, tags, translations, lead org, event planner, created, last updated, and keyword"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="relative max-w-md min-w-[240px] shrink-0">
          <Search className="text-muted-foreground absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2" />
          <Input
            type="text"
            placeholder="Search activities..."
            value={searchKeyword}
            onChange={(e) => onSearchKeywordChange(e.target.value)}
            className="pr-8 pl-8 shadow-none"
            aria-label="Search activities"
          />
          {searchKeyword && (
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2"
              onClick={() => onSearchKeywordChange('')}
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <ResponsiveFilterRow
          slots={filterSlots}
          overflowTriggerClassName="h-10"
          onClearAll={hasClearableFilters ? onResetAll : undefined}
          savedFilters={savedFilters}
          filterState={filterState}
          searchKeyword={searchKeyword}
          onApplySavedFilter={onApplySavedFilter}
          activeSavedFilterId={activeSavedFilterId}
          filterSummaryContext={summaryContext}
          parseSavedFilterForDraft={parseSavedFilterForDraft}
          validFilterLookups={validFilterLookupsForPreview}
          trailingContent={trailingContent}
          reservedWidthForTrailing={reservedWidthForTrailing}
        />
      </div>
    </div>
  );
}
