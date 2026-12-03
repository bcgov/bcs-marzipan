import { toast } from 'sonner';
import { useCallback, useState } from 'react';

import type { SavedFilterResponse } from '@corpcal/shared/schemas';
import type { ActivityTableActiveSavedFilter } from '@/components/activity/ActivityTable';
import { useActivityTableFilterLookups } from '@/hooks/useActivityTableFilterLookups';
import { useSavedFilters } from '@/hooks/useSavedFilters';
import { buildValidFilterLookupsFromOptions } from '@/lib/activity-filter-lookups';
import type { LookAheadPagePreferences } from '@/lib/lookAheadPagePreferences';
import { projectSavedFilterOntoLookAhead } from '@/lib/projectLookAheadSavedFilter';
import type { OnApplySavedFilterRow } from '@/lib/savedFilterApply';
import { sanitizeSavedFilterPayload } from '@/lib/savedFilterSanitize';

export function useLookAheadSavedFilters(options: {
  canViewDeleted: boolean;
  setPreferences: (
    partial:
      | Partial<LookAheadPagePreferences>
      | ((prev: LookAheadPagePreferences) => LookAheadPagePreferences)
  ) => void;
}) {
  const { canViewDeleted, setPreferences } = options;
  const savedFiltersHook = useSavedFilters();
  const [activeSavedFilter, setActiveSavedFilter] =
    useState<ActivityTableActiveSavedFilter | null>(null);

  const lookups = useActivityTableFilterLookups(canViewDeleted);
  const validFilterLookups = buildValidFilterLookupsFromOptions({
    statusOptions: lookups.statusOptions,
    categoryOptions: lookups.categoryOptions,
    tagOptions: lookups.tagOptions,
    commsContactOptions: lookups.commsContactOptions,
    eventPlannerOptions: lookups.eventPlannerOptions,
    leadTeamOptions: lookups.leadTeamOptions,
    translationStatusOptions: lookups.translationStatusOptions,
    translationOptions: lookups.translationOptions,
  });

  const parseSavedFilterForDraft = useCallback(
    (sf: SavedFilterResponse) => {
      const { filterState, searchKeyword } = sanitizeSavedFilterPayload(
        { filterState: sf.filterState, searchKeyword: sf.searchKeyword },
        validFilterLookups
      );
      return projectSavedFilterOntoLookAhead({ filterState, searchKeyword });
    },
    [validFilterLookups]
  );

  const handleApplySavedFilter = useCallback<OnApplySavedFilterRow>(
    (filterState, searchKeyword, appliedFrom) => {
      const projected = projectSavedFilterOntoLookAhead({
        filterState,
        searchKeyword,
      });
      if (projected.droppedNonLookAheadCriteria) {
        toast.message(
          'Some saved filter criteria do not apply on Look Ahead and were not used.'
        );
      }
      setPreferences({
        activeCuratedPreset: null,
        searchKeyword: projected.searchKeyword,
        filterState: projected.filterState,
      });
      setActiveSavedFilter(appliedFrom);
    },
    [setPreferences]
  );

  const clearActiveSavedFilter = useCallback(() => {
    setActiveSavedFilter(null);
  }, []);

  return {
    savedFiltersHook,
    activeSavedFilter,
    clearActiveSavedFilter,
    handleApplySavedFilter,
    parseSavedFilterForDraft,
  };
}
