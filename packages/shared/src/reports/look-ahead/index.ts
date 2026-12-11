/**
 * Look Ahead feature module (shared).
 *
 * Public API for callers in calendar-service, calendar-ui, and shared print/PDF
 * code. Implementation files (resolver, policy constants) live alongside this
 * barrel; `report-config.schema` stays generic and never imports from here.
 */
export {
  LOOK_AHEAD_REPORT_NAME,
  EXEC_LOOK_AHEAD_REPORT_NAME,
  LOOK_AHEAD_SOURCE_REPORT_NAMES,
  type LookAheadSourceReportName,
} from './policy';
export {
  allowedLookAheadSectionKeysFromReports,
  isAllowedLookAheadSectionKey,
  resolveLookAheadSectionRows,
  type LookAheadSectionRow,
  type ResolveLookAheadSectionRowsOptions,
} from './resolveLookAheadSectionRows';
export {
  DEFAULT_LOOK_AHEAD_QUICK_PICK,
  defaultLookAheadDateRange,
  LOOK_AHEAD_QUICK_PICKS,
  lookAheadDateRangeFromTomorrow,
  lookAheadQuickPickFromRange,
  lookAheadQuickPickRange,
  lookAheadTodayRange,
  type LookAheadDateRange,
  type LookAheadForwardDayCount,
  type LookAheadQuickPick,
} from './lookAheadDateRange';
export {
  DEFAULT_LOOK_AHEAD_CURATED_PRESET,
  defaultLookAheadCuratedDateRange,
  LOOK_AHEAD_CURATED_PRESET_IDS,
  LOOK_AHEAD_CURATED_PRESET_META,
  lookAheadCuratedPresetFromRange,
  lookAheadCuratedPresetRange,
  type LookAheadCuratedDateRange,
  type LookAheadCuratedPresetId,
  type LookAheadCuratedPresetMeta,
} from './lookAheadCuratedDateRange';
export {
  pacificCalendarDateFromInstant,
  type CalendarDateString,
} from '../../datetime';
export {
  activityQualifiesForLongTermOutlookSection,
  LONG_TERM_LOOK_AHEAD_FILTER_KEY,
  LONG_TERM_OUTLOOK_WINDOW_DAYS,
  LOOK_AHEAD_AWARENESS_SECTION_KEY,
  LOOK_AHEAD_EVENTS_SECTION_KEY,
  LOOK_AHEAD_ISSUES_SECTION_KEY,
  resolveAutomaticLookAheadSection,
  type AutomaticLookAheadSection,
  type LookAheadSectionRule,
  type LookAheadSectionRuleInput,
} from '../../look-ahead/look-ahead-section-rules';
export {
  canSkipLookAheadAutomationLookups,
  mergeLookAheadSectionPersistence,
  type MergeLookAheadSectionPersistenceInput,
  type MergeLookAheadSectionPersistenceResult,
} from '../../look-ahead/merge-look-ahead-section-persistence';
export { isConfirmedStatusLabel } from '../../filters/confirmed-status-names';
export { mapLegacyHqSection } from '../../look-ahead/map-legacy-hq-section';
