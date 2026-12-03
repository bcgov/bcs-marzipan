import {
  activityMatchesSearchKeyword,
  activityResponseToLookAheadCorporateSearchableInput,
  activityResponseToSearchableInput,
} from '@corpcal/shared';
import type { ActivityListItem } from '@corpcal/shared/api/types';

export type FilterActivitySearchOptions = {
  /** When true, keyword search must not match exec-only narrative fields. */
  lookAheadCorporateAudience?: boolean;
};

/**
 * Report-only keyword filter on API activities.
 * Delegates to the shared keyword matcher so the searchable field set stays in
 * sync with the Activity List client search (see packages/shared filters).
 */
export function filterActivityResponsesBySearchKeyword(
  activities: ActivityListItem[],
  keyword: string | undefined,
  options?: FilterActivitySearchOptions
): ActivityListItem[] {
  if ((keyword ?? '').trim() === '') return activities;
  const toSearchableInput =
    options?.lookAheadCorporateAudience === true
      ? activityResponseToLookAheadCorporateSearchableInput
      : activityResponseToSearchableInput;
  return activities.filter((activity) =>
    activityMatchesSearchKeyword(toSearchableInput(activity), keyword)
  );
}
