import { describe, expect, it } from 'vitest';

import {
  activityQualifiesForLongTermOutlookSection,
  LOOK_AHEAD_EVENTS_SECTION_KEY,
  LOOK_AHEAD_ISSUES_SECTION_KEY,
  resolveAutomaticLookAheadSection,
} from './look-ahead-section-rules';

describe('resolveAutomaticLookAheadSection', () => {
  it('pauses automation when confidential and keeps current section', () => {
    expect(
      resolveAutomaticLookAheadSection({
        isConfidential: true,
        isIssue: true,
        isDateConfirmed: true,
        categoryLookAheadSection: 'news',
        currentSection: 'events',
      })
    ).toEqual({ section: 'events', rule: 'confidential' });
  });

  it('sets issues when issue is checked and category is not events', () => {
    expect(
      resolveAutomaticLookAheadSection({
        isConfidential: false,
        isIssue: true,
        isDateConfirmed: false,
        categoryLookAheadSection: 'news',
        currentSection: null,
      })
    ).toEqual({ section: LOOK_AHEAD_ISSUES_SECTION_KEY, rule: 'issue' });
  });

  it('does not apply issue rule for events-mapped categories', () => {
    expect(
      resolveAutomaticLookAheadSection({
        isConfidential: false,
        isIssue: true,
        isDateConfirmed: false,
        categoryLookAheadSection: LOOK_AHEAD_EVENTS_SECTION_KEY,
        currentSection: null,
      })
    ).toEqual({ section: null, rule: 'none' });
  });

  it('applies category mapping only when date is confirmed', () => {
    expect(
      resolveAutomaticLookAheadSection({
        isConfidential: false,
        isIssue: false,
        isDateConfirmed: true,
        categoryLookAheadSection: 'news',
        currentSection: null,
      })
    ).toEqual({ section: 'news', rule: 'category' });
  });

  it('returns none when date is not confirmed and no other rule applies', () => {
    expect(
      resolveAutomaticLookAheadSection({
        isConfidential: false,
        isIssue: false,
        isDateConfirmed: false,
        categoryLookAheadSection: 'news',
        currentSection: null,
      })
    ).toEqual({ section: null, rule: 'none' });
  });
});

describe('activityQualifiesForLongTermOutlookSection', () => {
  it('requires flag, start date, and window start beyond 60 days', () => {
    expect(
      activityQualifiesForLongTermOutlookSection({
        isLongTermOutlook: true,
        lookAheadSection: 'events',
        startDate: '2026-04-01',
        reportWindowStart: '2026-01-01',
      })
    ).toBe(true);
    expect(
      activityQualifiesForLongTermOutlookSection({
        isLongTermOutlook: true,
        lookAheadSection: 'events',
        startDate: '2026-02-15',
        reportWindowStart: '2026-01-01',
      })
    ).toBe(false);
  });

  it('excludes awareness section even when flagged', () => {
    expect(
      activityQualifiesForLongTermOutlookSection({
        isLongTermOutlook: true,
        lookAheadSection: 'awareness',
        startDate: '2026-06-01',
        reportWindowStart: '2026-01-01',
      })
    ).toBe(false);
  });
});
