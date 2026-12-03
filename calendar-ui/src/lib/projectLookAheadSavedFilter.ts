import {
  DEFAULT_ACTIVITY_FILTER_STATE,
  type ActivityFilterState,
} from '@corpcal/shared';

export function projectSavedFilterOntoLookAhead(payload: {
  filterState: ActivityFilterState;
  searchKeyword: string;
}): {
  filterState: ActivityFilterState;
  searchKeyword: string;
  droppedNonLookAheadCriteria: boolean;
} {
  const { filterState, searchKeyword } = payload;
  const defaults = DEFAULT_ACTIVITY_FILTER_STATE;
  const hadExtra =
    filterState.activityStatusIds.length > 0 ||
    filterState.lookAheadStatusValues.length > 0 ||
    filterState.lookAheadSectionValues.length > 0 ||
    filterState.tagIds.length > 0 ||
    filterState.commsContactLeadUserIds.length > 0 ||
    filterState.eventPlannerLeadIds.length > 0 ||
    filterState.translationLanguageIds.length > 0 ||
    filterState.translationRequiredStatusIds.length > 0 ||
    filterState.dateConfirmedFilter !== defaults.dateConfirmedFilter ||
    filterState.timeConfirmedFilter !== defaults.timeConfirmedFilter;

  return {
    searchKeyword,
    droppedNonLookAheadCriteria: hadExtra,
    filterState: {
      ...defaults,
      dateRange: filterState.dateRange,
      categoryIds: [...filterState.categoryIds],
      leadTeamIds: [...filterState.leadTeamIds],
    },
  };
}
