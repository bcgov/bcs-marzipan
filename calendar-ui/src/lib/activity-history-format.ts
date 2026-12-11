import type { HistoryChange } from '@corpcal/shared/api/types';
import type { ActivityFormData } from '@corpcal/shared/schemas';
import {
  canonicalizeActivityFormData,
  formatReleaseSchedulingModeLabel,
  formatReleaseTimeOffsetLabel,
  getActivityFieldLabel as getSharedFieldLabel,
  isDeepEqual,
  plainTextFromActivityRichField,
} from '@corpcal/shared/utils';
import { getHistoryActionLabel } from '@/components/history/history-action-labels';
import { formatTime12h } from '@/lib/datetime-utils';

/**
 * Shared formatting utilities for displaying activity history changes.
 * Used by both the ActivityHistory drawer and confirmation modals.
 */

export function getActionText(actionType: string): string {
  return getHistoryActionLabel(actionType);
}

/**
 * Label for a field in history/changelog. Uses shared activity field labels.
 */
export function getHistoryFieldLabel(field: string): string {
  if (field === 'flag.assigneeName') return 'Flagged for review';
  return getSharedFieldLabel(field);
}

export type StatusLookupMap = Map<number | string, string>;

export interface LookupMaps {
  dateStatusMap?: StatusLookupMap;
  venueStatusMap?: StatusLookupMap;
  activityStatusMap?: StatusLookupMap;
  timeStatusMap?: StatusLookupMap;
  translationsRequiredStatusMap?: StatusLookupMap;
  newsReleaseOriginMap?: StatusLookupMap;
  newsReleaseDistributionMap?: StatusLookupMap;
  premierRequestedMap?: StatusLookupMap;
  /** Resolves lastUpdatedBy / createdBy user IDs → display names */
  usersMap?: StatusLookupMap;
  /** Resolves event planner lookup IDs → display names */
  eventPlannersMap?: StatusLookupMap;
  /** Resolves category IDs → names */
  categoriesMap?: StatusLookupMap;
  /** Resolves tag IDs → names */
  tagsMap?: StatusLookupMap;
  /** Resolves comms-material IDs → names */
  commsMaterialsMap?: StatusLookupMap;
  /** Resolves translation-language IDs → names */
  translationLanguagesMap?: StatusLookupMap;
  /** Resolves shared-with team IDs → names */
  sharedWithTeamsMap?: StatusLookupMap;
  /** Resolves government representative IDs → display names */
  governmentRepresentativesMap?: StatusLookupMap;
  /** Resolves leadTeamId → team display name */
  teamsMap?: StatusLookupMap;
  /** Resolves ministry org IDs → ministry display name (legacy history) */
  ministriesMap?: StatusLookupMap;
  /** Resolves organization lookup IDs → display names */
  organizationsMap?: StatusLookupMap;
}

/** Resolve an array of numeric IDs to a comma-separated list of display names. */
function resolveIdArray(
  ids: (number | string)[],
  map?: StatusLookupMap
): string {
  if (ids.length === 0) return '(none)';
  if (!map) return `${ids.length} item(s)`;
  return ids.map((id) => map.get(id) ?? `#${id}`).join(', ');
}

export function formatHistoryFieldValue(
  field: string,
  value: unknown,
  lookupMaps?: LookupMaps
): string {
  if (value === null || value === undefined || value === '') {
    return '(empty)';
  }

  if (
    (field === 'startTime' || field === 'endTime') &&
    typeof value === 'string'
  ) {
    const formatted = formatTime12h(value);
    return formatted === '' ? '(empty)' : formatted;
  }

  if (field === 'releaseSchedulingMode') {
    if (value === 'relative' || value === 'on_signal') {
      return formatReleaseSchedulingModeLabel(value);
    }
    return formatReleaseSchedulingModeLabel(null);
  }

  if (field === 'releaseTimeOffsetMinutes' && typeof value === 'number') {
    return formatReleaseTimeOffsetLabel(value);
  }

  if (
    (field === 'summary' ||
      field === 'executiveSummary' ||
      field === 'significance') &&
    typeof value === 'string'
  ) {
    const t = plainTextFromActivityRichField(value);
    if (t === '') return '(empty)';
    return t;
  }

  // Resolve user FK fields (lastUpdatedBy, createdBy) to display names
  if (
    (field === 'lastUpdatedBy' || field === 'createdBy') &&
    typeof value === 'number' &&
    lookupMaps?.usersMap
  ) {
    return lookupMaps.usersMap.get(value) || String(value);
  }

  if (
    field === 'dateStatusId' &&
    typeof value === 'number' &&
    lookupMaps?.dateStatusMap
  ) {
    return lookupMaps.dateStatusMap.get(value) || String(value);
  }

  if (
    field === 'venueStatusId' &&
    typeof value === 'number' &&
    lookupMaps?.venueStatusMap
  ) {
    return lookupMaps.venueStatusMap.get(value) || String(value);
  }

  if (
    field === 'activityStatusId' &&
    typeof value === 'number' &&
    lookupMaps?.activityStatusMap
  ) {
    return lookupMaps.activityStatusMap.get(value) || String(value);
  }

  if (
    field === 'timeStatusId' &&
    typeof value === 'number' &&
    lookupMaps?.timeStatusMap
  ) {
    return lookupMaps.timeStatusMap.get(value) || String(value);
  }

  if (
    field === 'translationsRequiredStatusId' &&
    typeof value === 'number' &&
    lookupMaps?.translationsRequiredStatusMap
  ) {
    return lookupMaps.translationsRequiredStatusMap.get(value) || String(value);
  }

  if (
    field === 'newsReleaseOriginId' &&
    typeof value === 'number' &&
    lookupMaps?.newsReleaseOriginMap
  ) {
    return lookupMaps.newsReleaseOriginMap.get(value) || String(value);
  }

  if (
    field === 'newsReleaseDistributionId' &&
    typeof value === 'number' &&
    lookupMaps?.newsReleaseDistributionMap
  ) {
    return lookupMaps.newsReleaseDistributionMap.get(value) || String(value);
  }

  if (
    field === 'premierRequestedId' &&
    typeof value === 'number' &&
    lookupMaps?.premierRequestedMap
  ) {
    return lookupMaps.premierRequestedMap.get(value) || String(value);
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (
    field === 'leadTeamId' &&
    typeof value === 'number' &&
    lookupMaps?.teamsMap
  ) {
    return lookupMaps.teamsMap.get(value) || String(value);
  }

  if (
    field === 'leadMinistryId' &&
    typeof value === 'number' &&
    lookupMaps?.ministriesMap
  ) {
    return lookupMaps.ministriesMap.get(value) || String(value);
  }

  if (field === 'organizations' && Array.isArray(value)) {
    const orgs = value as Array<{
      organizationId?: number;
      organizationName?: string;
      isLead?: boolean;
    }>;
    if (orgs.length === 0) return '(none)';
    const labels = orgs.map((o) => {
      const fromName = o.organizationName?.trim();
      if (fromName) return o.isLead ? `${fromName} (lead)` : fromName;
      if (typeof o.organizationId === 'number') {
        const resolved =
          lookupMaps?.organizationsMap?.get(o.organizationId) ??
          String(o.organizationId);
        return o.isLead ? `${resolved} (lead)` : resolved;
      }
      return o.isLead ? '(unknown) (lead)' : '(unknown)';
    });
    return labels.join(', ');
  }

  if (field === 'visibility' && typeof value === 'string') {
    const VISIBILITY_LABELS: Record<string, string> = {
      global: 'Global',
      team: 'Team only',
    };
    return VISIBILITY_LABELS[value] ?? value;
  }

  if (field === 'lookAheadStatus' && typeof value === 'string') {
    const LOOK_AHEAD_STATUS_LABELS: Record<string, string> = {
      none: 'None',
      new: 'New',
      changed: 'Changed',
    };
    return LOOK_AHEAD_STATUS_LABELS[value] ?? value;
  }

  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }

  if (typeof value !== 'object') {
    return JSON.stringify(value);
  }

  // Resolve ID arrays to display names when lookup maps are available
  if (field === 'categoryIds' && Array.isArray(value)) {
    return resolveIdArray(
      value as (number | string)[],
      lookupMaps?.categoriesMap
    );
  }

  if (field === 'tagIds' && Array.isArray(value)) {
    return resolveIdArray(value as (number | string)[], lookupMaps?.tagsMap);
  }

  if (field === 'commsMaterialIds' && Array.isArray(value)) {
    return resolveIdArray(
      value as (number | string)[],
      lookupMaps?.commsMaterialsMap
    );
  }

  if (field === 'translationLanguageIds' && Array.isArray(value)) {
    return resolveIdArray(
      value as (number | string)[],
      lookupMaps?.translationLanguagesMap
    );
  }

  if (field === 'sharedWithTeamIds' && Array.isArray(value)) {
    return resolveIdArray(
      value as (number | string)[],
      lookupMaps?.sharedWithTeamsMap
    );
  }

  if (field === 'venueAddress') {
    const addr = value as Record<string, unknown>;
    const parts = [];
    if (typeof addr.venueName === 'string') parts.push(addr.venueName);
    if (typeof addr.addressLine1 === 'string') parts.push(addr.addressLine1);
    if (typeof addr.addressLine2 === 'string') parts.push(addr.addressLine2);
    if (typeof addr.city === 'string') parts.push(addr.city);
    if (typeof addr.provinceOrState === 'string')
      parts.push(addr.provinceOrState);
    if (typeof addr.country === 'string') parts.push(addr.country);
    return parts.length > 0 ? parts.join(', ') : '(address set)';
  }

  if (field === 'eventPlanners') {
    if (Array.isArray(value)) {
      const planners = value as Array<{
        eventPlannerId?: number;
        eventPlannerName?: string;
        isLead?: boolean;
      }>;
      const names = planners
        .map((p) => {
          if (p.eventPlannerName) return p.eventPlannerName;
          if (
            typeof p.eventPlannerId === 'number' &&
            lookupMaps?.eventPlannersMap
          ) {
            return (
              lookupMaps.eventPlannersMap.get(p.eventPlannerId) ??
              `ID ${p.eventPlannerId}`
            );
          }
          return `ID ${p.eventPlannerId}`;
        })
        .join(', ');
      return names || '(no event planners)';
    }
  }

  if (field === 'representatives') {
    if (Array.isArray(value)) {
      const reps = value as Array<{
        representativeId?: number;
        representativeName?: string;
      }>;
      const names = reps
        .map((r) => {
          if (r.representativeId) {
            return (
              lookupMaps?.governmentRepresentativesMap?.get(
                r.representativeId
              ) ??
              r.representativeName ??
              `Rep ${r.representativeId}`
            );
          }
          return r.representativeName || `Rep ${r.representativeId}`;
        })
        .join(', ');
      return names || '(no representatives)';
    }
  }

  if (field === 'commsContacts') {
    if (Array.isArray(value)) {
      if (value.length === 0) return '(no contacts)';
      // New shape (server-resolved): { userName: string; isLead: boolean }[]
      const first = value[0] as Record<string, unknown>;
      if (typeof first?.userName === 'string') {
        const resolved = value as Array<{ userName: string; isLead: boolean }>;
        return resolved
          .map((c) => (c.isLead ? `${c.userName} (lead)` : c.userName))
          .join(', ');
      }
      // Legacy shape (unresolved): { userId?: number; isLead?: boolean }[]
      const contacts = value as Array<{ userId?: number; isLead?: boolean }>;
      const leadCount = contacts.filter((c) => c.isLead).length;
      return `${contacts.length} contact(s)${leadCount > 0 ? ` (${leadCount} lead)` : ''}`;
    }
  }

  if (Array.isArray(value)) {
    return `${value.length} item(s)`;
  }

  return JSON.stringify(value);
}

/**
 * Keys intentionally excluded from form comparison.
 * activityHistoryNotes is edit metadata (the "reason for change" note),
 * not a user-editable data field.
 * markAsReviewed / markAsCompleted are submit flags; status is compared via activityStatusId.
 * commsContactLeadId is legacy UI convenience; lead is represented via commsContacts.
 */
type ExcludedFromCompare =
  | 'activityHistoryNotes'
  | 'markAsReviewed'
  | 'markAsCompleted'
  | 'commsContactLeadId';

const FIELDS_TO_COMPARE = [
  'title',
  'summary',
  'significance',
  'schedulingNotes',
  'dateStatusId',
  'timeStatusId',
  'venueStatusId',
  'activityStatusId',
  'isIssue',
  'isAllDay',
  'isConfidential',
  'visibility',
  'startDate',
  'endDate',
  'startTime',
  'endTime',
  'notes',
  'executiveSummary',
  'translationsRequiredStatusId',
  'lookAheadStatus',
  'lookAheadSection',
  'lookAheadSectionIsManual',
  'isLongTermOutlook',
  'organizations',
  'leadTeamId',
  'eventPlanners',
  'newsReleaseDistributionId',
  'premierRequestedId',
  'newsReleaseOriginId',
  'categoryIds',
  'tagIds',
  'commsMaterialIds',
  'releaseSchedulingMode',
  'releaseTimeOffsetMinutes',
  'translationLanguageIds',
  'sharedWithTeamIds',
  'venueAddress',
  'representatives',
  'commsContacts',
] as const satisfies readonly (keyof ActivityFormData)[];

type ComparableFormKey = Exclude<keyof ActivityFormData, ExcludedFromCompare>;
type CompareKey = (typeof FIELDS_TO_COMPARE)[number];
type _AssertNoMissingKeys =
  Exclude<ComparableFormKey, CompareKey> extends never
    ? true
    : { missingFromCompare: Exclude<ComparableFormKey, CompareKey> };
const _exhaustiveFieldCheck: _AssertNoMissingKeys = true;

/**
 * Computes form-level changes between initial and current ActivityFormData.
 * Returns an array of HistoryChange for display in the edit confirmation modal.
 */
export function computeFormChanges(
  initial: ActivityFormData,
  current: ActivityFormData
): HistoryChange[] {
  const changes: HistoryChange[] = [];
  const initialC = canonicalizeActivityFormData(initial);
  const currentC = canonicalizeActivityFormData(current);

  for (const field of FIELDS_TO_COMPARE) {
    const oldVal = initialC[field];
    const newVal = currentC[field];
    if (!isDeepEqual(oldVal, newVal)) {
      changes.push({
        field,
        oldValue: oldVal ?? null,
        newValue: newVal ?? null,
      });
    }
  }

  return changes;
}
