import { pacificDayKey } from '../../../datetime';
import { newsReleaseOriginReportLine } from '../../../news-release-origin/news-release-origin-report-line';
import {
  commsMaterialReleasesForLookAheadReportColumn,
  formatLookAheadReleaseTypesLine,
} from '../../../releases/format-look-ahead-release-types';
import type { ActivityListItem } from '../../../schemas/activity-list-item.schema';
import { isActivityRichTextEffectivelyEmpty } from '../../../utils/activity-rich-text';
import { trimTrailingSlashes } from '../../../utils/trimTrailingSlashes';
import { getCommsContactLeadDisplayName } from '../../reportTypeConfig';
import {
  formatLastUpdated,
  formatLookAheadActivityDate,
  formatShortDate,
  formatTime12h,
} from './dateFormatters';
import {
  resolveTranslationLanguageDisplayLabel,
  type TranslationLanguageLabelResolver,
} from './translationLanguageDisplayLabels';

/** Kind of print report row to render; different columns include different narrative blocks. */
export type PrintReportVariant =
  /** Corporate Look Ahead: executive summary, compact chrome. */
  | 'lookAhead'
  /** 30/60/90: title + summary, classic chrome. */
  | 'thirtySixtyNinety'
  /** Exec Look Ahead: title + inline summary, significance, venue; distinct PDF template slug. */
  | 'execLookAhead'
  /** Planning Report: landscape layout; significance in dedicated column. */
  | 'planning';

/** How activity start/end dates render in rollup table column 1. */
export type PrintDateCellStyle = 'shortWithYear' | 'shortNoYear';

/** Look Ahead status badge variants. `'none'` is normalised to `null`. */
export type LookAheadBadge = 'new' | 'changed' | null;

/** Structural flags shown at the top of column 3. */
export interface ColumnFlags {
  isIssue: boolean;
  isConfidential: boolean;
  isFyi: boolean;
}

export interface VenueBlock {
  city: string | null;
  name: string | null;
  address: string | null;
}

export interface LeadBlock {
  /** Ministry abbreviation (preferred) → full ministry → team display name → `null`. */
  ministryOrTeam: string | null;
  /** Lead organisation text (already resolved by the API). */
  org: string | null;
}

export interface DateTimeBlock {
  /** Pre-formatted date or range, e.g. `Apr 27, 2026` or Look Ahead `Jan 1–31`. Empty when no start date. */
  startDate: string;
  /** Pre-formatted end date for legacy two-part ranges; empty when using a combined Look Ahead label. */
  endDate: string;
  dateStatus: string;
  startTime: string;
  timeStatus: string;
  lookAheadStatus: LookAheadBadge;
}

export interface ActivityIdBlock {
  /** User-facing id (e.g. `ECC-000123`) or internal numeric id fallback. */
  label: string;
  /** Absolute URL to the activity page; omitted when not linkable in-app. */
  href?: string;
}

export type PrintActivityLinkMode = 'permissionAware' | 'alwaysLinked';

/** Plain-text executive summary placeholder when corporate LA copy is empty. */
export function lookAheadExecutiveSummaryPlaceholder(
  leadOrg: string | null,
  ministryOrTeam: string | null
): string {
  const label = leadOrg?.trim() || ministryOrTeam?.trim() || '';
  return label ? `Placeholder for ${label}.` : 'Placeholder only.';
}

/**
 * Splits a display id (`PREFIX-NUMERIC`) for Look Ahead print: team abbreviation
 * (with trailing hyphen) on the first line, numeric segment on the second.
 */
export function splitActivityDisplayIdForPrint(label: string): {
  abbreviation: string;
  idForLink: string;
} {
  const trimmed = label.trim();
  const dash = trimmed.indexOf('-');
  if (dash <= 0) {
    return { abbreviation: '', idForLink: trimmed };
  }
  return {
    abbreviation: trimmed.slice(0, dash + 1),
    idForLink: trimmed.slice(dash + 1),
  };
}

export interface ReleaseBlock {
  /** Short report origin token (BCGov, Fed, …). */
  originLine: string | null;
  /** Sister-app release type abbrevs (max 2 +N). */
  releaseTypesLine: string;
  /**
   * Release column text after origin and types.
   * Look Ahead / Exec / 30/60/90: language shortcodes or `TBD` / `none` /
   * truncated `+N more` — no `Translations:` prefix (Languages icon in {@link PrintRow}).
   * Other variants: full {@link buildTranslationsLine} string including `Translations:`.
   */
  translationsLine: string;
  /**
   * In-app print preview: native tooltip listing each language display name (one per line).
   */
  translationsHoverTitle: string | null;
  /** @deprecated Use {@link originLine}. Kept for custom report paths during migration. */
  newsReleaseOrigin: string | null;
}

/** Look Ahead print: pending review with no languages — shown with Languages icon in UI. */
export const LOOK_AHEAD_TRANSLATIONS_PENDING_LINE = 'TBD';

export interface PrintRowViewModel {
  activityId: number;
  dateTime: DateTimeBlock;
  lead: LeadBlock;
  activityLink: ActivityIdBlock;
  lastUpdated: string;
  flags: ColumnFlags;
  venue: VenueBlock;
  /** Plain-text title used on Exec Look Ahead / 30/60/90 print rows. */
  title: string;
  /** Rich summary stored value (TipTap JSON or legacy markdown). */
  summaryStored: string | null;
  /** Rich executive summary (Corporate Look Ahead column 3). */
  executiveSummaryStored: string | null;
  /** Rich significance (Exec Look Ahead activity details). */
  significanceStored: string | null;
  /** Comms material labels for 30/60/90 comms materials column. */
  commsMaterials: readonly string[];
  /** Comms contact marked lead (`event_lead` / 30/60/90 Activity column). */
  commsContactLead: string | null;
  /** Plain-text scheduling notes for Planning Report date column. */
  schedulingNotesStored: string | null;
  /** Premier requested lookup display name for Planning Report date column. */
  premierRequested: string | null;
  release: ReleaseBlock;
  eventPlannerLead: string | null;
}

/** Exec Look Ahead, 30/60/90, and Planning share date/details/activity-id chrome. */
export function isExecLikeRollupVariant(
  variant: PrintReportVariant | undefined
): boolean {
  return (
    variant === 'execLookAhead' ||
    variant === 'thirtySixtyNinety' ||
    variant === 'planning'
  );
}

/** Threshold at and above which translations collapse to a count line (non–Look Ahead reports). */
export const TRANSLATIONS_COLLAPSE_AT = 4;

/** Look Ahead family: show this many language labels before `+N more`. */
export const LOOK_AHEAD_TRANSLATIONS_MAX_VISIBLE = 3;

function normaliseLookAheadStatus(
  status: string | null | undefined
): LookAheadBadge {
  if (!status || status === 'none') return null;
  return status === 'new' ? 'new' : 'changed';
}

function joinActivityUrl(baseUrl: string, activityId: number): string {
  const trimmed = trimTrailingSlashes(baseUrl);
  return `${trimmed}/activity/${activityId}`;
}

function toNonEmpty(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toNonEmptyRichText(value: string | null | undefined): string | null {
  return isActivityRichTextEffectivelyEmpty(value) ? null : (value ?? null);
}

const norm = (s: string | null | undefined) => s?.trim().toLowerCase() ?? '';

/**
 * Builds the `Translations: …` block content:
 *  - `null` when the list is empty,
 *  - a comma-joined list when `length < TRANSLATIONS_COLLAPSE_AT`,
 *  - a `Translations: N languages` count otherwise.
 */
export function buildTranslationsLine(
  translations: readonly string[] | null | undefined
): string {
  if (!translations || translations.length === 0) return 'Translations: none';
  if (translations.length < TRANSLATIONS_COLLAPSE_AT) {
    return `Translations: ${translations.join(', ')}`;
  }
  return `Translations: ${translations.length} languages`;
}

function activityAllowsTranslationReleaseComms(
  activity: ActivityListItem
): boolean {
  return commsMaterialReleasesForLookAheadReportColumn(
    activity.commsMaterialReleases
  ).some((r) => r.allowsTranslation);
}

/**
 * Look Ahead / Exec Look Ahead: show translations when a release-type comms
 * material allows translation.
 */
export function lookAheadShowsTranslationsLine(
  activity: ActivityListItem
): boolean {
  if (activityAllowsTranslationReleaseComms(activity)) {
    return true;
  }
  const langs = activity.translationsRequired ?? [];
  if (langs.length > 0) {
    return true;
  }
  return isTranslationsPendingReviewDisplay(
    activity.translationsRequiredStatus
  );
}

function isTranslationsPendingReviewDisplay(
  status: string | null | undefined
): boolean {
  const n = norm(status);
  return (
    n === 'pending review' ||
    n === 'pending' ||
    n === 'tbd' ||
    n.includes('translations tbd')
  );
}

/**
 * Translations line for Look Ahead release column: pending review with empty
 * language list uses {@link LOOK_AHEAD_TRANSLATIONS_PENDING_LINE} instead of
 * `none`. No `Translations:` prefix — {@link PrintRow} renders a Languages icon.
 */
/** Native `title` tooltip: every required language, one display name per line. */
export function buildLookAheadTranslationsHoverTitle(
  codes: readonly string[],
  resolveLabel?: TranslationLanguageLabelResolver
): string | null {
  const trimmedCodes = codes
    .map((code) => code.trim())
    .filter((code) => code.length > 0);
  if (trimmedCodes.length === 0) {
    return null;
  }
  return trimmedCodes
    .map((code) => resolveTranslationLanguageDisplayLabel(code, resolveLabel))
    .join('\n');
}

export function buildLookAheadReleaseTranslationsLine(
  activity: ActivityListItem,
  resolveLabel?: TranslationLanguageLabelResolver
): string {
  return buildLookAheadReleaseTranslationsDisplay(activity, resolveLabel).line;
}

export function buildLookAheadReleaseTranslationsDisplay(
  activity: ActivityListItem,
  resolveLabel?: TranslationLanguageLabelResolver
): { line: string; hoverTitle: string | null } {
  const langs = activity.translationsRequired ?? [];
  if (
    isTranslationsPendingReviewDisplay(activity.translationsRequiredStatus) &&
    langs.length === 0
  ) {
    return { line: LOOK_AHEAD_TRANSLATIONS_PENDING_LINE, hoverTitle: null };
  }
  if (!langs || langs.length === 0) {
    return { line: 'none', hoverTitle: null };
  }
  const shortcodes = langs
    .map((code) => code.trim())
    .filter((code) => code.length > 0)
    .map((code) => code.toUpperCase());
  const hoverTitle = buildLookAheadTranslationsHoverTitle(langs, resolveLabel);
  if (shortcodes.length <= LOOK_AHEAD_TRANSLATIONS_MAX_VISIBLE) {
    return {
      line: shortcodes.join(', '),
      hoverTitle,
    };
  }
  const visible = shortcodes.slice(0, LOOK_AHEAD_TRANSLATIONS_MAX_VISIBLE);
  const extra = shortcodes.length - LOOK_AHEAD_TRANSLATIONS_MAX_VISIBLE;
  return {
    line: `${visible.join(', ')} +${extra} more`,
    hoverTitle,
  };
}

function pickLeadMinistryOrTeam(activity: ActivityListItem): string | null {
  const abbrev = activity.leadMinistryAbbreviation?.trim();
  if (abbrev) return abbrev;
  const ministry = activity.leadMinistry?.trim();
  if (ministry) return ministry;
  const team = activity.leadTeamDisplayName?.trim();
  return team ? team : null;
}

function buildVenueAddressLine(
  venue: ActivityListItem['venueAddress']
): string | null {
  if (!venue) return null;
  const parts = [venue.addressLine1, venue.addressLine2, venue.provinceOrState]
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0);
  return parts.length > 0 ? parts.join(', ') : null;
}

function pickEventPlannerLead(activity: ActivityListItem): string | null {
  const lead = activity.eventPlannerDetails?.find((p) => p.isLead);
  const name = lead?.name?.trim();
  return name && name.length > 0 ? name : null;
}

/**
 * Whether `leadOrg` should appear in the Lead column. Hidden when the org
 * string matches the ministry, team, or ministry abbreviation the activity
 * already uses as its primary lead label.
 */
export function resolveLeadOrgForPrint(
  activity: ActivityListItem
): string | null {
  const org = toNonEmpty(activity.leadOrg);
  if (!org) return null;
  const o = norm(org);
  if (o && o === norm(activity.leadMinistry)) return null;
  if (o && o === norm(activity.leadTeamDisplayName)) return null;
  if (o && o === norm(activity.leadMinistryAbbreviation)) return null;
  return org;
}

function isConfirmedStatusDisplay(value: string): boolean {
  return value.trim().toLowerCase() === 'confirmed';
}

function formatUnconfirmedDateStatus(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'not confirmed' ||
    normalized === 'tbd' ||
    normalized === 'date tbd'
  ) {
    return 'Date TBD';
  }
  return value;
}

function formatUnconfirmedTimeStatus(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'not confirmed' ||
    normalized === 'tbd' ||
    normalized === 'time tbd'
  ) {
    return 'Time TBD';
  }
  return value;
}

/**
 * Look Ahead / Exec Look Ahead print: when a date/time is shown, preserve an
 * explicit non-Confirmed status; omit Confirmed and missing statuses.
 */
function lookAheadDateStatusForPrint(
  raw: string,
  hasStartDate: boolean
): string {
  if (!hasStartDate) return '';
  const t = raw.trim();
  if (!t || isConfirmedStatusDisplay(t)) return '';
  return formatUnconfirmedDateStatus(t);
}

function lookAheadTimeStatusForPrint(
  raw: string,
  hasTimeDisplay: boolean
): string {
  if (!hasTimeDisplay) return '';
  const t = raw.trim();
  if (!t || isConfirmedStatusDisplay(t)) return '';
  return formatUnconfirmedTimeStatus(t);
}

function shouldUseLookAheadDateTimeStatusRules(
  variant: PrintReportVariant | undefined
): boolean {
  return (
    variant === 'lookAhead' ||
    variant === 'execLookAhead' ||
    variant === 'thirtySixtyNinety' ||
    variant === 'planning'
  );
}

function buildActivityIdBlock(
  activity: ActivityListItem,
  options: {
    activityBaseUrl: string;
    linkMode?: PrintActivityLinkMode;
  }
): ActivityIdBlock {
  const label = activity.displayId?.trim() || `ACT-${activity.id}`;
  const permissionAware = options.linkMode === 'permissionAware';
  const linkable = !permissionAware || activity.canOpenActivity !== false;
  const block: ActivityIdBlock = { label };
  if (linkable) {
    block.href = joinActivityUrl(options.activityBaseUrl, activity.id);
  }
  return block;
}

/**
 * Shape an `ActivityListItem` into the pure row view-model consumed by the
 * print React row. All data massaging (date formatting, url assembly,
 * translations collapsing) lives here so the React layer stays declarative.
 *
 * `@default dateCellStyle` — `'shortWithYear'` keeps legacy callers/tests stable;
 * rollup `{@link PrintReportDocument}` passes `'shortNoYear'` (Look Ahead date rules).
 *
 * When `variant` is a rollup report, Confirmed date/time status is omitted;
 * any other non-empty status is displayed when a date/time value is present.
 */
export function toPrintRowViewModel(
  activity: ActivityListItem,
  options: {
    activityBaseUrl: string;
    /** @default `'shortWithYear'` */
    dateCellStyle?: PrintDateCellStyle;
    /**
     * Rollup print variant. When `lookAhead` or `execLookAhead`, date/time
     * status labels follow look-ahead print rules; otherwise raw API strings.
     */
    variant?: PrintReportVariant;
    /** Maps `translationsRequired` shortcodes to lookup display names for Look Ahead print. */
    resolveTranslationLanguageLabel?: TranslationLanguageLabelResolver;
    /** In-app preview may omit links when activity is not openable. */
    linkMode?: PrintActivityLinkMode;
  }
): PrintRowViewModel {
  const useLookAheadDateFormat = options.dateCellStyle === 'shortNoYear';
  const startDateLabel = useLookAheadDateFormat
    ? formatLookAheadActivityDate(activity.startDate, activity.endDate)
    : formatShortDate(activity.startDate);
  const endDateLabel = useLookAheadDateFormat
    ? ''
    : formatShortDate(activity.endDate);

  const rawDateStatus = activity.dateStatus?.trim() ?? '';
  const rawTimeStatus = activity.timeStatus?.trim() ?? '';
  const useLaRules = shouldUseLookAheadDateTimeStatusRules(options.variant);
  const useLookAheadReleaseRules =
    options.variant === 'lookAhead' || options.variant === 'execLookAhead';
  const useThirtySixtyNinetyTranslations =
    options.variant === 'thirtySixtyNinety';
  const hasStartDate = Boolean(startDateLabel);
  const startTime =
    activity.isAllDay === true
      ? 'All day'
      : formatTime12h(null, activity.startTime);
  const hasTimeDisplay = Boolean(startTime);

  return {
    activityId: activity.id,
    dateTime: {
      startDate: startDateLabel,
      endDate:
        endDateLabel && endDateLabel !== startDateLabel ? endDateLabel : '',
      dateStatus: useLaRules
        ? lookAheadDateStatusForPrint(rawDateStatus, hasStartDate)
        : rawDateStatus,
      startTime,
      timeStatus: useLaRules
        ? lookAheadTimeStatusForPrint(rawTimeStatus, hasTimeDisplay)
        : rawTimeStatus,
      lookAheadStatus: normaliseLookAheadStatus(activity.lookAheadStatus),
    },
    lead: {
      ministryOrTeam: pickLeadMinistryOrTeam(activity),
      org: resolveLeadOrgForPrint(activity),
    },
    activityLink: buildActivityIdBlock(activity, options),
    lastUpdated: formatLastUpdated(activity.publicLastUpdatedDateTime),
    flags: {
      isIssue: activity.isIssue === true,
      isConfidential: activity.isConfidential === true,
      isFyi: Array.isArray(activity.category)
        ? activity.category.includes('FYI')
        : false,
    },
    venue: {
      city: toNonEmpty(activity.venueAddress?.city ?? null),
      name: toNonEmpty(activity.venueAddress?.venueName ?? null),
      address: buildVenueAddressLine(activity.venueAddress ?? null),
    },
    title: activity.title?.trim() ?? '',
    summaryStored: toNonEmptyRichText(activity.summary),
    executiveSummaryStored: toNonEmptyRichText(activity.executiveSummary),
    significanceStored: toNonEmpty(activity.significance),
    commsMaterials: activity.commsMaterials ?? [],
    commsContactLead: getCommsContactLeadDisplayName(activity),
    schedulingNotesStored: toNonEmpty(activity.schedulingNotes),
    premierRequested: toNonEmpty(activity.premierRequested),
    release: (() => {
      const originLine = newsReleaseOriginReportLine(
        activity.newsReleaseOriginId,
        activity.newsReleaseOrigin
      );
      const base = {
        originLine,
        releaseTypesLine: formatLookAheadReleaseTypesLine(
          activity.commsMaterialReleases
        ),
        newsReleaseOrigin: originLine,
        translationsLine: '',
        translationsHoverTitle: null as string | null,
      };

      if (options.variant === 'planning') {
        return base;
      }

      if (useThirtySixtyNinetyTranslations) {
        const display = buildLookAheadReleaseTranslationsDisplay(
          activity,
          options.resolveTranslationLanguageLabel
        );
        return {
          ...base,
          translationsLine: display.line,
          translationsHoverTitle: display.hoverTitle,
        };
      }

      if (useLookAheadReleaseRules) {
        if (!lookAheadShowsTranslationsLine(activity)) {
          return base;
        }
        const display = buildLookAheadReleaseTranslationsDisplay(
          activity,
          options.resolveTranslationLanguageLabel
        );
        return {
          ...base,
          translationsLine: display.line,
          translationsHoverTitle: display.hoverTitle,
        };
      }

      return {
        ...base,
        translationsLine: buildTranslationsLine(activity.translationsRequired),
      };
    })(),
    eventPlannerLead: pickEventPlannerLead(activity),
  };
}

export type CompareActivitiesForPrintOptions = {
  /** When true, sort by Pacific calendar day before start time and title. */
  sortByDayKey?: boolean;
};

/**
 * Stable activity sort for print and month sections: by `startTime`, then
 * `title`; optionally by Pacific calendar day first when bucketing spans days.
 */
export function createCompareActivitiesForPrint(
  options: CompareActivitiesForPrintOptions = {}
): (a: ActivityListItem, b: ActivityListItem) => number {
  const { sortByDayKey = false } = options;
  return (a, b) => {
    if (sortByDayKey) {
      const dayA = pacificDayKey(a.startDate) ?? '';
      const dayB = pacificDayKey(b.startDate) ?? '';
      if (dayA !== dayB) return dayA.localeCompare(dayB);
    }
    const ta = a.startTime ?? '';
    const tb = b.startTime ?? '';
    if (ta !== tb) return ta.localeCompare(tb);
    return (a.title ?? '').localeCompare(b.title ?? '');
  };
}

/** Default print sort: by `startTime`, then by `title`. */
export const compareActivitiesForPrint = createCompareActivitiesForPrint();
