import { parseActivityListSearchLookupIntent } from './activity-list-search-terminal';

/** Minimum generic keyword length before debounced server search / terminal probe. */
export const ACTIVITY_LIST_SEARCH_MIN_CHARS = 3;

/**
 * True when a trimmed keyword should trigger debounced server search or terminal probe.
 * Lookup intents (numeric id, display id) bypass the minimum length.
 */
export function shouldRunActivityListDebouncedSearch(
  trimmedKeyword: string
): boolean {
  if (trimmedKeyword === '') {
    return false;
  }
  const intent = parseActivityListSearchLookupIntent(trimmedKeyword);
  if (intent.kind !== 'none') {
    return true;
  }
  return trimmedKeyword.length >= ACTIVITY_LIST_SEARCH_MIN_CHARS;
}
