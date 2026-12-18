import { describe, expect, it } from 'vitest';

import type { ActivityFormData } from '@corpcal/shared/schemas';
import { EMPTY_RICH_TEXT_DOC } from '@corpcal/shared/utils';

import {
  buildMarkCompletedOnlyPayload,
  buildMarkReviewedOnlyPayload,
  buildPayloadForCreate,
  buildPayloadForUpdate,
  schedulingSnapshotFromActivityResponse,
} from './activity-form-payload';

function minimalForm(
  overrides: Partial<ActivityFormData> = {}
): ActivityFormData {
  return {
    title: 'Test Activity',
    summary:
      '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Summary"}]}]}',
    dateStatusId: 1,
    timeStatusId: 1,
    isIssue: false,
    isAllDay: false,
    isConfidential: false,
    visibility: 'global',
    leadTeamId: 1,
    categoryIds: [1],
    organizations: [{ organizationId: 1, isLead: true }],
    commsContacts: [{ userId: 1, isLead: true }],
    ...overrides,
  };
}

describe('buildMarkReviewedOnlyPayload', () => {
  const scheduling = schedulingSnapshotFromActivityResponse({
    isAllDay: true,
    dateStatusId: 2,
    timeStatusId: 3,
    startDate: '2026-01-01',
    endDate: '2026-01-01',
    startTime: null,
    endTime: null,
  });

  it('includes markAsReviewed and scheduling snapshot for all-day activities', () => {
    expect(buildMarkReviewedOnlyPayload(scheduling)).toEqual({
      markAsReviewed: true,
      isAllDay: true,
      dateStatusId: 2,
      timeStatusId: 3,
      startDate: '2026-01-01',
      endDate: '2026-01-01',
      startTime: null,
      endTime: null,
    });
  });

  it('includes optional activity history notes', () => {
    expect(buildMarkReviewedOnlyPayload(scheduling, 'reviewed note')).toEqual({
      markAsReviewed: true,
      isAllDay: true,
      dateStatusId: 2,
      timeStatusId: 3,
      startDate: '2026-01-01',
      endDate: '2026-01-01',
      startTime: null,
      endTime: null,
      activityHistoryNotes: 'reviewed note',
    });
  });
});

describe('buildMarkCompletedOnlyPayload', () => {
  const scheduling = schedulingSnapshotFromActivityResponse({
    isAllDay: true,
    dateStatusId: 2,
    timeStatusId: 3,
    startDate: '2026-01-01',
    endDate: '2026-01-01',
    startTime: null,
    endTime: null,
  });

  it('includes markAsCompleted and scheduling snapshot for all-day activities', () => {
    expect(buildMarkCompletedOnlyPayload(scheduling)).toEqual({
      markAsCompleted: true,
      isAllDay: true,
      dateStatusId: 2,
      timeStatusId: 3,
      startDate: '2026-01-01',
      endDate: '2026-01-01',
      startTime: null,
      endTime: null,
    });
  });

  it('includes optional activity history notes', () => {
    expect(buildMarkCompletedOnlyPayload(scheduling, 'done')).toEqual({
      markAsCompleted: true,
      isAllDay: true,
      dateStatusId: 2,
      timeStatusId: 3,
      startDate: '2026-01-01',
      endDate: '2026-01-01',
      startTime: null,
      endTime: null,
      activityHistoryNotes: 'done',
    });
  });
});

describe('buildPayloadForCreate', () => {
  it('maps cleared lookAheadSection to null for API', () => {
    const formValues = minimalForm({ lookAheadSection: undefined });

    const payload = buildPayloadForCreate(formValues, formValues);

    expect(payload.lookAheadSection).toBeNull();
  });

  it('preserves lookAheadSection when a section is selected', () => {
    const formValues = minimalForm({ lookAheadSection: 'events' });

    const payload = buildPayloadForCreate(formValues, formValues);

    expect(payload.lookAheadSection).toBe('events');
  });

  it('strips UI sentinels from optional fields before sending to API', () => {
    const formValues = minimalForm({
      notes: '',
      significance: EMPTY_RICH_TEXT_DOC,
      executiveSummary: EMPTY_RICH_TEXT_DOC,
    });

    const payload = buildPayloadForCreate(formValues, formValues);

    expect(payload.notes).toBeNull();
    expect(payload.significance).toBeNull();
    expect(payload.executiveSummary).toBeNull();
    expect(payload.notes).not.toBe('');
    expect(payload.significance).not.toBe(EMPTY_RICH_TEXT_DOC);
  });

  it('canonicalizes languages with implicit required status on create', () => {
    const formValues = minimalForm({
      commsMaterialIds: [99],
      translationsRequiredStatusId: 1,
      translationLanguageIds: [1, 2],
    });

    const payload = buildPayloadForCreate(formValues, formValues, {
      translationStatusLookupIds: translationLookupIds,
      commsMaterialReleaseFlagsById: allowsTranslationFlags,
    });

    expect(payload.translationLanguageIds).toEqual([1, 2]);
    expect(payload.translationsRequiredStatusId).toBe(2);
  });
});

const translationLookupIds = {
  tbdId: 1,
  requiredId: 2,
  noTranslationsId: 3,
};
const allowsTranslationFlags = new Map([
  [
    99,
    {
      allowsTranslation: true,
      audience: null,
    },
  ],
]) as import('@corpcal/shared/utils').CommsMaterialReleaseFlagsById;

describe('buildPayloadForUpdate', () => {
  it('maps cleared lookAheadSection to null so PATCH clears the DB column', () => {
    const formValues = minimalForm({
      lookAheadSection: undefined,
    });

    const payload = buildPayloadForUpdate(formValues, formValues);

    expect(payload.lookAheadSection).toBeNull();
  });

  it('maps cleared optional lookup IDs to null so PATCH clears DB columns', () => {
    const formValues = minimalForm({
      newsReleaseOriginId: undefined,
      newsReleaseDistributionId: undefined,
      premierRequestedId: undefined,
    });

    const payload = buildPayloadForUpdate(formValues, formValues);

    expect(payload.newsReleaseOriginId).toBeNull();
    expect(payload.newsReleaseDistributionId).toBeNull();
    expect(payload.premierRequestedId).toBeNull();
  });

  it('sends optional lookup IDs when set', () => {
    const formValues = minimalForm({
      newsReleaseOriginId: 2,
      newsReleaseDistributionId: 3,
      premierRequestedId: 1,
    });

    const payload = buildPayloadForUpdate(formValues, formValues);

    expect(payload.newsReleaseOriginId).toBe(2);
    expect(payload.newsReleaseDistributionId).toBe(3);
    expect(payload.premierRequestedId).toBe(1);
  });

  it('strips UI sentinels from optional fields before sending to API', () => {
    const formValues = minimalForm({
      notes: '',
      schedulingNotes: '',
      significance: EMPTY_RICH_TEXT_DOC,
    });

    const payload = buildPayloadForUpdate(formValues, formValues);

    expect(payload.notes).toBeNull();
    expect(payload.schedulingNotes).toBeNull();
    expect(payload.significance).toBeNull();
  });

  it('clears orphan languages when no_translations is selected', () => {
    const formValues = minimalForm({
      commsMaterialIds: [99],
      translationsRequiredStatusId: 3,
      translationLanguageIds: [1],
    });

    const payload = buildPayloadForUpdate(formValues, formValues, {
      translationStatusLookupIds: translationLookupIds,
      commsMaterialReleaseFlagsById: allowsTranslationFlags,
    });

    expect(payload.translationLanguageIds).toBeUndefined();
    expect(payload.translationsRequiredStatusId).toBe(3);
  });

  it('omits representatives when includeRepresentatives is false', () => {
    const formValues = minimalForm({ representatives: undefined });

    const payload = buildPayloadForUpdate(formValues, formValues, {
      includeRepresentatives: false,
    });

    expect(payload).not.toHaveProperty('representatives');
  });

  it('includes representatives as empty array when includeRepresentatives is true', () => {
    const formValues = minimalForm({ representatives: [] });

    const payload = buildPayloadForUpdate(formValues, formValues, {
      includeRepresentatives: true,
    });

    expect(payload.representatives).toEqual([]);
  });

  it('drops sharedWithTeamIds cleared to empty when includeSharedWithTeamIds is false', () => {
    const formValues = minimalForm({ sharedWithTeamIds: [] });

    const payload = buildPayloadForUpdate(formValues, formValues, {
      includeSharedWithTeamIds: false,
    });

    expect(payload).not.toHaveProperty('sharedWithTeamIds');
  });

  it('persists sharedWithTeamIds cleared to empty when includeSharedWithTeamIds is true', () => {
    const formValues = minimalForm({ sharedWithTeamIds: [] });

    const payload = buildPayloadForUpdate(formValues, formValues, {
      includeSharedWithTeamIds: true,
    });

    expect(payload.sharedWithTeamIds).toEqual([]);
  });
});
