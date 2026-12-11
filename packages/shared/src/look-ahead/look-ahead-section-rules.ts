import { addCalendarDays } from '../datetime';

export const LOOK_AHEAD_ISSUES_SECTION_KEY = 'issues';
export const LOOK_AHEAD_EVENTS_SECTION_KEY = 'events';
export const LOOK_AHEAD_AWARENESS_SECTION_KEY = 'awareness';
/** Activity-list / report filter sentinel when filtering by the long-term flag. */
export const LONG_TERM_LOOK_AHEAD_FILTER_KEY = 'longTerm';
export const LONG_TERM_OUTLOOK_WINDOW_DAYS = 60;

export type LookAheadSectionRule =
  'confidential' | 'issue' | 'category' | 'none';

export interface LookAheadSectionRuleInput {
  isConfidential: boolean;
  isIssue: boolean;
  isDateConfirmed: boolean;
  categoryLookAheadSection: string | null;
  /** Current stored section; used when Confidential pauses automation. */
  currentSection: string | null;
}

export interface AutomaticLookAheadSection {
  section: string | null;
  rule: LookAheadSectionRule;
}

export function resolveAutomaticLookAheadSection(
  input: LookAheadSectionRuleInput
): AutomaticLookAheadSection {
  if (input.isConfidential) {
    return { section: input.currentSection, rule: 'confidential' };
  }

  const issueApplies =
    input.isIssue &&
    input.categoryLookAheadSection !== LOOK_AHEAD_EVENTS_SECTION_KEY;
  if (issueApplies) {
    return {
      section: LOOK_AHEAD_ISSUES_SECTION_KEY,
      rule: 'issue',
    };
  }

  if (input.isDateConfirmed && input.categoryLookAheadSection) {
    return {
      section: input.categoryLookAheadSection,
      rule: 'category',
    };
  }

  return { section: null, rule: 'none' };
}

/**
 * Whether an activity should appear in the Long-term outlook report section
 * for the given report window start date.
 */
export function activityQualifiesForLongTermOutlookSection(params: {
  isLongTermOutlook: boolean;
  lookAheadSection: string | null;
  startDate: string | null | undefined;
  reportWindowStart: string | null | undefined;
}): boolean {
  if (!params.isLongTermOutlook) return false;
  if (params.lookAheadSection === LOOK_AHEAD_AWARENESS_SECTION_KEY) {
    return false;
  }
  if (params.startDate == null || params.reportWindowStart == null) {
    return false;
  }
  const threshold = addCalendarDays(
    params.reportWindowStart,
    LONG_TERM_OUTLOOK_WINDOW_DAYS
  );
  return params.startDate > threshold;
}
