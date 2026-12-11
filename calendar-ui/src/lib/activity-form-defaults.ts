import type { ActivityFormData } from '@corpcal/shared/schemas';

/**
 * Default form values that match the ActivityFormData type.
 * Used for form initialization and reset (e.g. create flow, start fresh).
 */
export function getDefaultFormValues(): Partial<ActivityFormData> {
  return {
    isAllDay: false,
    isIssue: false,
    isConfidential: false,
    lookAheadSectionIsManual: false,
    isLongTermOutlook: false,
    visibility: 'global',
    categoryIds: [],
    tagIds: [],
    commsMaterialIds: [],
    commsContacts: [],
    translationLanguageIds: [],
    representatives: [],
    sharedWithTeamIds: [],
    activityStatusId: 1,
    dateStatusId: 1,
    timeStatusId: 1,
    translationsRequiredStatusId: 1,
    leadTeamId: 0,
    venueStatusId: undefined,
    venueAddress: {
      venueName: null,
      addressLine1: null,
      addressLine2: null,
      city: null,
      provinceOrState: null,
      country: null,
    },
  };
}

/** Stable default values for autosave comparison and reset. */
export const DEFAULT_FORM_VALUES = getDefaultFormValues();
