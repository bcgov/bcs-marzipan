import { describe, expect, it } from 'vitest';

import {
  canSkipLookAheadAutomationLookups,
  mergeLookAheadSectionPersistence,
  type MergeLookAheadSectionPersistenceInput,
} from './merge-look-ahead-section-persistence';

function merge(
  overrides: Partial<MergeLookAheadSectionPersistenceInput> = {}
): ReturnType<typeof mergeLookAheadSectionPersistence> {
  const base: MergeLookAheadSectionPersistenceInput = {
    isConfidential: false,
    isIssue: false,
    isDateConfirmed: false,
    categoryLookAheadSection: null,
    existingSection: null,
    existingIsManual: false,
    dtoSection: undefined,
    dtoIsManual: undefined,
    hasDtoSection: false,
    hasDtoIsManual: false,
    ...overrides,
  };
  return mergeLookAheadSectionPersistence(base);
}

describe('canSkipLookAheadAutomationLookups', () => {
  it('skips when manual override is in effect and section sent without manual flag is absent', () => {
    expect(
      canSkipLookAheadAutomationLookups({
        isConfidential: false,
        isIssue: true,
        isDateConfirmed: false,
        categoryLookAheadSection: null,
        existingSection: 'news',
        existingIsManual: true,
        dtoSection: undefined,
        dtoIsManual: undefined,
        hasDtoSection: false,
        hasDtoIsManual: false,
      })
    ).toBe(true);
  });

  it('does not skip when inferring manual from section without manual flag', () => {
    expect(
      canSkipLookAheadAutomationLookups({
        isConfidential: false,
        isIssue: false,
        isDateConfirmed: false,
        categoryLookAheadSection: null,
        existingSection: 'news',
        existingIsManual: true,
        dtoSection: 'events',
        dtoIsManual: undefined,
        hasDtoSection: true,
        hasDtoIsManual: false,
      })
    ).toBe(false);
  });

  it('does not skip when automatic mode is active', () => {
    expect(
      canSkipLookAheadAutomationLookups({
        isConfidential: false,
        isIssue: false,
        isDateConfirmed: false,
        categoryLookAheadSection: null,
        existingSection: null,
        existingIsManual: false,
        dtoSection: undefined,
        dtoIsManual: undefined,
        hasDtoSection: false,
        hasDtoIsManual: false,
      })
    ).toBe(false);
  });
});

describe('mergeLookAheadSectionPersistence', () => {
  it('applies automatic section when not manual', () => {
    expect(
      merge({
        isIssue: true,
        categoryLookAheadSection: 'news',
        existingSection: null,
        existingIsManual: false,
      })
    ).toEqual({
      lookAheadSection: 'issues',
      lookAheadSectionIsManual: false,
    });
  });

  it('keeps manual section when override is set', () => {
    expect(
      merge({
        isIssue: true,
        categoryLookAheadSection: 'news',
        existingSection: 'events',
        existingIsManual: true,
      })
    ).toEqual({
      lookAheadSection: 'events',
      lookAheadSectionIsManual: true,
    });
  });

  it('infers manual when dto sends section without manual flag and value differs from automatic', () => {
    expect(
      merge({
        isDateConfirmed: true,
        categoryLookAheadSection: 'news',
        existingSection: null,
        existingIsManual: false,
        dtoSection: 'events',
        hasDtoSection: true,
        hasDtoIsManual: false,
      })
    ).toEqual({
      lookAheadSection: 'events',
      lookAheadSectionIsManual: true,
    });
  });

  it('clears manual when dto section matches automatic', () => {
    expect(
      merge({
        isDateConfirmed: true,
        categoryLookAheadSection: 'news',
        existingSection: 'events',
        existingIsManual: true,
        dtoSection: 'news',
        hasDtoSection: true,
        hasDtoIsManual: false,
      })
    ).toEqual({
      lookAheadSection: 'news',
      lookAheadSectionIsManual: false,
    });
  });

  it('pauses automatic section updates under confidential using current section', () => {
    expect(
      merge({
        isConfidential: true,
        isIssue: true,
        categoryLookAheadSection: 'news',
        existingSection: 'events',
        existingIsManual: false,
      })
    ).toEqual({
      lookAheadSection: 'events',
      lookAheadSectionIsManual: false,
    });
  });

  it('honors explicit manual flag from dto over automatic', () => {
    expect(
      merge({
        isIssue: true,
        categoryLookAheadSection: 'news',
        existingSection: null,
        existingIsManual: false,
        dtoSection: 'awareness',
        dtoIsManual: true,
        hasDtoSection: true,
        hasDtoIsManual: true,
      })
    ).toEqual({
      lookAheadSection: 'awareness',
      lookAheadSectionIsManual: true,
    });
  });

  it('resumes automatic when dto clears manual flag', () => {
    expect(
      merge({
        isDateConfirmed: true,
        categoryLookAheadSection: 'news',
        existingSection: 'events',
        existingIsManual: true,
        dtoIsManual: false,
        hasDtoIsManual: true,
      })
    ).toEqual({
      lookAheadSection: 'news',
      lookAheadSectionIsManual: false,
    });
  });
});
