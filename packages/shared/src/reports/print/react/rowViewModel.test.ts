import { describe, expect, it, vi } from 'vitest';

import {
  activityResponseToListItem,
  type ActivityListItem,
} from '../../../schemas/activity-list-item.schema';
import type { ActivityResponse } from '../../../schemas/activity-response.schema';
import {
  buildTranslationsLine,
  compareActivitiesForPrint,
  createCompareActivitiesForPrint,
  lookAheadExecutiveSummaryPlaceholder,
  resolveLeadOrgForPrint,
  splitActivityDisplayIdForPrint,
  toPrintRowViewModel,
  TRANSLATIONS_COLLAPSE_AT,
} from './rowViewModel';
import { buildTranslationLanguageLabelResolver } from './translationLanguageDisplayLabels';

const TEST_TRANSLATION_RESOLVER = buildTranslationLanguageLabelResolver([
  { shortcode: 'fr', displayName: 'French' },
  { shortcode: 'pa', displayName: 'Punjabi' },
  { shortcode: 'zh-Hans', displayName: 'Chinese (Simplified)' },
  { shortcode: 'es', displayName: 'Spanish' },
]);

const BASE_ACTIVITY_RESPONSE = {
  id: 42,
  displayId: 'ACT-42',
  isIssue: false,
  isConfidential: false,
  title: 'Example activity',
  summary: 'plain summary',
  significance: null,
  organizationDetails: [],
  isAllDay: false,
  startDate: '2026-04-27T00:00:00.000Z',
  endDate: null,
  dateStatusId: undefined,
  startTime: '09:30',
  endTime: null,
  timeStatusId: undefined,
  venueStatusId: null,
  schedulingNotes: null,
  newsReleaseOriginId: null,
  newsReleaseDistributionId: null,
  releaseSchedulingMode: null,
  releaseTimeOffsetMinutes: null,
  releaseTime: null,
  executiveSummary: null,
  lookAheadStatus: 'none',
  lookAheadSection: 'events',
  notes: null,
  translationsRequiredStatusId: null,
  premierRequestedId: null,
  visibility: 'global',
  leadTeamId: 1,
  activityStatusId: 1,
  createdBy: 1,
  lastUpdatedBy: 1,
  createdDateTime: '2026-04-20T00:00:00.000Z',
  lastUpdatedDateTime: '2026-04-20T09:15:00.000Z',
  publicLastUpdatedBy: 1,
  publicLastUpdatedDateTime: '2026-04-20T09:15:00.000Z',
  category: [],
  categoryIds: [],
  tags: [],
  commsMaterials: [],
  commsMaterialReleases: [],
  translationsRequired: [],
  representativesAttending: [],
  sharedWith: [],
  sharedWithTeamIds: [],
  commsContacts: [],
  leadOrg: null,
  eventPlannerDetails: [],
  eventPlanners: [],
  eventPlannerLeadIds: [],
  dateStatus: undefined,
  timeStatus: undefined,
  venueStatus: null,
  activityStatus: 'active',
  newsReleaseOrigin: null,
  newsReleaseDistribution: null,
  premierRequested: null,
  translationsRequiredStatus: null,
  leadMinistry: 'Education and Child Care',
  leadMinistryAbbreviation: 'ECC',
  leadTeamDisplayName: null,
  venueAddress: null,
  flags: [],
} satisfies ActivityResponse;

const BASE_ACTIVITY: ActivityListItem = activityResponseToListItem(
  BASE_ACTIVITY_RESPONSE
);

const NR_COMMS_RELEASE = [
  {
    releaseTypeId: 4,
    reportAbbrev: 'NR',
    reportSortOrder: 1,
    allowsTranslation: true,
    audience: 'public' as const,
  },
] as const;

describe('buildTranslationsLine', () => {
  it('returns explicit none for empty / missing lists', () => {
    expect(buildTranslationsLine(null)).toBe('Translations: none');
    expect(buildTranslationsLine(undefined)).toBe('Translations: none');
    expect(buildTranslationsLine([])).toBe('Translations: none');
  });

  it('lists languages when fewer than the collapse threshold', () => {
    expect(buildTranslationsLine(['French', 'Punjabi'])).toBe(
      'Translations: French, Punjabi'
    );
    expect(buildTranslationsLine(['French', 'Punjabi', 'Chinese'])).toBe(
      'Translations: French, Punjabi, Chinese'
    );
  });

  it('collapses to a count at or above the threshold', () => {
    const four = ['French', 'Punjabi', 'Chinese', 'Spanish'];
    expect(four.length).toBe(TRANSLATIONS_COLLAPSE_AT);
    expect(buildTranslationsLine(four)).toBe('Translations: 4 languages');

    const five = [...four, 'German'];
    expect(buildTranslationsLine(five)).toBe('Translations: 5 languages');
  });
});

describe('toPrintRowViewModel', () => {
  const REFERENCE = new Date('2026-05-21T12:00:00.000Z');

  it('sets confidential flag on the row view-model', () => {
    const row = toPrintRowViewModel(
      { ...BASE_ACTIVITY, isConfidential: true },
      { activityBaseUrl: 'http://localhost:3000', variant: 'lookAhead' }
    );
    expect(row.flags.isConfidential).toBe(true);
  });

  it('formats start dates with calendar year unless dateCellStyle is shortNoYear', () => {
    const dated = {
      ...BASE_ACTIVITY,
      startDate: '2026-04-27',
      endDate: null,
    };

    const withYear = toPrintRowViewModel(dated, {
      activityBaseUrl: 'http://localhost:3000',
    });
    expect(withYear.dateTime.startDate).toContain('Apr 27');
    expect(withYear.dateTime.startDate).toContain('2026');

    const noYear = toPrintRowViewModel(dated, {
      activityBaseUrl: 'http://localhost:3000',
      dateCellStyle: 'shortNoYear',
    });
    expect(noYear.dateTime.startDate).toBe('Apr 27');
    expect(noYear.dateTime.startDate).not.toContain('2026');
    expect(noYear.dateTime.endDate).toBe('');
  });

  it('formats look-ahead date ranges with compact rules when dateCellStyle is shortNoYear', () => {
    vi.useFakeTimers();
    vi.setSystemTime(REFERENCE);

    const ranged = {
      ...BASE_ACTIVITY,
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    };

    const row = toPrintRowViewModel(ranged, {
      activityBaseUrl: 'http://localhost:3000',
      dateCellStyle: 'shortNoYear',
    });
    expect(row.dateTime.startDate).toBe('Jan 1\u201331');
    expect(row.dateTime.endDate).toBe('');

    vi.useRealTimers();
  });

  it('maps core fields, resolving lead preference order and absolute href', () => {
    const row = toPrintRowViewModel(BASE_ACTIVITY, {
      activityBaseUrl: 'https://corpcal.example.gov.bc.ca/',
    });

    expect(row.activityId).toBe(42);
    expect(row.title).toBe('Example activity');
    expect(row.lead.ministryOrTeam).toBe('ECC');
    expect(row.activityLink.label).toBe('ACT-42');
    expect(row.activityLink.href).toBe(
      'https://corpcal.example.gov.bc.ca/activity/42'
    );
    expect(row.dateTime.startTime).toBe('9:30 am');
    expect(row.dateTime.lookAheadStatus).toBeNull();
  });

  it('uses an all-day label instead of a formatted start time', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        isAllDay: true,
        startDate: '2026-04-27T00:00:00.000Z',
        startTime: null,
      },
      { activityBaseUrl: 'http://localhost:3000' }
    );

    expect(row.dateTime.startTime).toBe('All day');
  });

  it('falls back from ministry abbreviation to full ministry to team display name', () => {
    const onlyTeam = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        leadMinistry: null,
        leadMinistryAbbreviation: null,
        leadTeamDisplayName: 'Corporate Communications',
      },
      { activityBaseUrl: 'http://localhost:3000' }
    );
    expect(onlyTeam.lead.ministryOrTeam).toBe('Corporate Communications');

    const noLead = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        leadMinistry: null,
        leadMinistryAbbreviation: null,
        leadTeamDisplayName: null,
      },
      { activityBaseUrl: 'http://localhost:3000' }
    );
    expect(noLead.lead.ministryOrTeam).toBeNull();
  });

  it('normalises look-ahead status to badge variants', () => {
    const asNew = toPrintRowViewModel(
      { ...BASE_ACTIVITY, lookAheadStatus: 'new' },
      { activityBaseUrl: 'http://localhost:3000' }
    );
    expect(asNew.dateTime.lookAheadStatus).toBe('new');

    const asChanged = toPrintRowViewModel(
      { ...BASE_ACTIVITY, lookAheadStatus: 'changed' },
      { activityBaseUrl: 'http://localhost:3000' }
    );
    expect(asChanged.dateTime.lookAheadStatus).toBe('changed');
  });

  it('maps date/time status for look-ahead print variants', () => {
    const unsettled = {
      ...BASE_ACTIVITY,
      dateStatus: 'Tentative',
      timeStatus: 'Proposed',
    };

    const lookAhead = toPrintRowViewModel(unsettled, {
      activityBaseUrl: 'http://localhost:3000',
      variant: 'lookAhead',
    });
    expect(lookAhead.dateTime.dateStatus).toBe('Tentative');
    expect(lookAhead.dateTime.timeStatus).toBe('Proposed');

    const notConfirmed = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        dateStatus: 'Not confirmed',
        timeStatus: 'Not confirmed',
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
      }
    );
    expect(notConfirmed.dateTime.dateStatus).toBe('Date TBD');
    expect(notConfirmed.dateTime.timeStatus).toBe('Time TBD');

    const execLa = toPrintRowViewModel(unsettled, {
      activityBaseUrl: 'http://localhost:3000',
      variant: 'execLookAhead',
    });
    expect(execLa.dateTime.dateStatus).toBe('Tentative');
    expect(execLa.dateTime.timeStatus).toBe('Proposed');

    const confirmed = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        dateStatus: 'Confirmed',
        timeStatus: 'confirmed',
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
      }
    );
    expect(confirmed.dateTime.dateStatus).toBe('');
    expect(confirmed.dateTime.timeStatus).toBe('');

    const noDateOrTime = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        startDate: null,
        startTime: null,
        dateStatus: 'Tentative',
        timeStatus: 'Proposed',
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
      }
    );
    expect(noDateOrTime.dateTime.startDate).toBe('');
    expect(noDateOrTime.dateTime.startTime).toBe('');
    expect(noDateOrTime.dateTime.dateStatus).toBe('');
    expect(noDateOrTime.dateTime.timeStatus).toBe('');

    const thirty = toPrintRowViewModel(unsettled, {
      activityBaseUrl: 'http://localhost:3000',
      variant: 'thirtySixtyNinety',
    });
    expect(thirty.dateTime.dateStatus).toBe('Tentative');
    expect(thirty.dateTime.timeStatus).toBe('Proposed');

    const missingStatus = toPrintRowViewModel(
      { ...BASE_ACTIVITY, dateStatus: undefined, timeStatus: undefined },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
      }
    );
    expect(missingStatus.dateTime.dateStatus).toBe('');
    expect(missingStatus.dateTime.timeStatus).toBe('');
  });

  it('derives FYI flag from the category list', () => {
    const fyi = toPrintRowViewModel(
      { ...BASE_ACTIVITY, category: ['Announcement', 'FYI'] },
      { activityBaseUrl: 'http://localhost:3000' }
    );
    expect(fyi.flags.isFyi).toBe(true);
  });

  it('maps planning scheduling and premier requested fields on the row view-model', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        schedulingNotes: 'Tentative: first week of next month.',
        premierRequested: 'Premier Lorne Doerkson',
        significance: 'High-profile announcement.',
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'planning',
      }
    );

    expect(row.schedulingNotesStored).toBe(
      'Tentative: first week of next month.'
    );
    expect(row.premierRequested).toBe('Premier Lorne Doerkson');
    expect(row.significanceStored).toBe('High-profile announcement.');
    expect(row.dateTime.dateStatus).toBe('');
    expect(row.dateTime.timeStatus).toBe('');
    expect(row.release.translationsLine).toBe('');
  });

  it('maps 30/60/90 comms fields on the row view-model', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        commsMaterials: ['Media advisory', 'Backgrounder'],
        commsContacts: [{ userId: 7, name: 'Jordan Smith', isLead: true }],
        translationsRequired: ['fr'],
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'thirtySixtyNinety',
        resolveTranslationLanguageLabel: TEST_TRANSLATION_RESOLVER,
      }
    );

    expect(row.commsMaterials).toEqual(['Media advisory', 'Backgrounder']);
    expect(row.commsContactLead).toBe('Jordan Smith');
    expect(row.release.translationsLine).toBe('FR');
  });

  it('collapses translations when 4 or more are required', () => {
    const many = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        translationsRequired: ['French', 'Punjabi', 'Chinese', 'Spanish'],
      },
      { activityBaseUrl: 'http://localhost:3000' }
    );
    expect(many.release.translationsLine).toBe('Translations: 4 languages');
  });

  it('shows look-ahead translations when languages are set without translation-enabled release comms', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        category: ['Announcement'],
        newsReleaseOrigin: null,
        translationsRequired: ['French'],
        commsMaterialReleases: [
          {
            releaseTypeId: 7,
            reportAbbrev: 'STMT',
            reportSortOrder: 2,
            allowsTranslation: false,
            audience: 'public',
          },
        ],
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
      }
    );
    expect(row.release.translationsLine).toBe('FRENCH');
  });

  it('includes look-ahead translations when NR release comms selected', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        newsReleaseOrigin: null,
        translationsRequired: ['French'],
        commsMaterialReleases: [...NR_COMMS_RELEASE],
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
      }
    );
    expect(row.release.translationsLine).toBe('FRENCH');
  });

  it('shows translation shortcodes on look-ahead release column', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        newsReleaseOrigin: null,
        translationsRequired: ['fr', 'pa'],
        commsMaterialReleases: [...NR_COMMS_RELEASE],
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
        resolveTranslationLanguageLabel: TEST_TRANSLATION_RESOLVER,
      }
    );
    expect(row.release.translationsLine).toBe('FR, PA');
    expect(row.release.translationsHoverTitle).toBe('French\nPunjabi');
  });

  it('truncates look-ahead translations with +N more at four or more', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        newsReleaseOrigin: null,
        translationsRequired: ['fr', 'pa', 'zh-Hans', 'es'],
        commsMaterialReleases: [...NR_COMMS_RELEASE],
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
        resolveTranslationLanguageLabel: TEST_TRANSLATION_RESOLVER,
      }
    );
    expect(row.release.translationsLine).toBe('FR, PA, ZH-HANS +1 more');
    expect(row.release.translationsHoverTitle).toBe(
      'French\nPunjabi\nChinese (Simplified)\nSpanish'
    );
  });

  it('uses TBD on look-ahead when translation status is pending review and no languages', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        translationsRequiredStatus: 'Pending review',
        translationsRequired: [],
        commsMaterialReleases: [...NR_COMMS_RELEASE],
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
      }
    );
    expect(row.release.translationsLine).toBe('TBD');
  });

  it('uses TBD when translation status uses internal pending name', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        translationsRequiredStatus: 'pending',
        translationsRequired: [],
        commsMaterialReleases: [...NR_COMMS_RELEASE],
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
      }
    );
    expect(row.release.translationsLine).toBe('TBD');
  });

  it('still lists languages on look-ahead when pending review but languages exist', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        translationsRequiredStatus: 'Pending review',
        translationsRequired: ['French'],
        commsMaterialReleases: [...NR_COMMS_RELEASE],
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'lookAhead',
      }
    );
    expect(row.release.translationsLine).toBe('FRENCH');
  });

  it('uses shortcodes on 30/60/90 when translation resolver is provided', () => {
    const row = toPrintRowViewModel(
      {
        ...BASE_ACTIVITY,
        commsMaterials: ['Media advisory'],
        translationsRequired: ['fr', 'pa'],
      },
      {
        activityBaseUrl: 'http://localhost:3000',
        variant: 'thirtySixtyNinety',
        resolveTranslationLanguageLabel: TEST_TRANSLATION_RESOLVER,
      }
    );
    expect(row.release.translationsLine).toBe('FR, PA');
  });

  it('fills the activity URL with numeric id when displayId is absent', () => {
    const row = toPrintRowViewModel(
      { ...BASE_ACTIVITY, displayId: null },
      { activityBaseUrl: 'http://localhost:3000' }
    );
    expect(row.activityLink.label).toBe('ACT-42');
    expect(row.activityLink.href).toBe('http://localhost:3000/activity/42');
  });

  it('omits lead org when it matches ministry, team, or ministry abbreviation', () => {
    expect(
      resolveLeadOrgForPrint({
        ...BASE_ACTIVITY,
        leadOrg: 'Education and Child Care',
        leadMinistry: 'Education and Child Care',
      })
    ).toBeNull();
    expect(
      resolveLeadOrgForPrint({
        ...BASE_ACTIVITY,
        leadOrg: 'ECC',
        leadMinistryAbbreviation: 'ECC',
        leadMinistry: 'Education and Child Care',
      })
    ).toBeNull();
    expect(
      resolveLeadOrgForPrint({
        ...BASE_ACTIVITY,
        leadOrg: 'Communications team',
        leadMinistry: null,
        leadMinistryAbbreviation: null,
        leadTeamDisplayName: 'Communications team',
      })
    ).toBeNull();
    expect(
      resolveLeadOrgForPrint({
        ...BASE_ACTIVITY,
        leadOrg: 'External partner org',
        leadMinistry: 'Housing',
      })
    ).toBe('External partner org');
  });
});

describe('splitActivityDisplayIdForPrint', () => {
  it('splits PREFIX-NUMERIC display ids', () => {
    expect(splitActivityDisplayIdForPrint('MOTT-123456')).toEqual({
      abbreviation: 'MOTT-',
      idForLink: '123456',
    });
    expect(splitActivityDisplayIdForPrint('ACT-000042')).toEqual({
      abbreviation: 'ACT-',
      idForLink: '000042',
    });
  });

  it('puts the whole label in the link when no hyphen', () => {
    expect(splitActivityDisplayIdForPrint('ACT42')).toEqual({
      abbreviation: '',
      idForLink: 'ACT42',
    });
  });
});

describe('compareActivitiesForPrint', () => {
  it('sorts by startTime then by title', () => {
    const a: ActivityListItem = {
      ...BASE_ACTIVITY,
      id: 1,
      startTime: '09:00',
      title: 'Beta',
    };
    const b: ActivityListItem = {
      ...BASE_ACTIVITY,
      id: 2,
      startTime: '08:00',
      title: 'Alpha',
    };
    const c: ActivityListItem = {
      ...BASE_ACTIVITY,
      id: 3,
      startTime: '09:00',
      title: 'Alpha',
    };
    const sorted = [a, b, c].sort(compareActivitiesForPrint);
    expect(sorted.map((s) => s.id)).toEqual([2, 3, 1]);
  });
});

describe('lookAheadExecutiveSummaryPlaceholder', () => {
  it('uses lead org when set', () => {
    expect(lookAheadExecutiveSummaryPlaceholder('Ministry X', 'TEAM')).toBe(
      'Placeholder for Ministry X.'
    );
  });

  it('falls back to ministry/team acronym', () => {
    expect(lookAheadExecutiveSummaryPlaceholder(null, 'MOH')).toBe(
      'Placeholder for MOH.'
    );
  });

  it('uses generic copy when no label', () => {
    expect(lookAheadExecutiveSummaryPlaceholder(null, null)).toBe(
      'Placeholder only.'
    );
  });
});

describe('toPrintRowViewModel permissionAware links', () => {
  it('omits href when canOpenActivity is false', () => {
    const row = toPrintRowViewModel(
      { ...BASE_ACTIVITY, canOpenActivity: false },
      {
        activityBaseUrl: 'https://example.test',
        variant: 'lookAhead',
        linkMode: 'permissionAware',
      }
    );
    expect(row.activityLink.label).toBe('ACT-42');
    expect(row.activityLink.href).toBeUndefined();
  });

  it('includes href when linkMode is alwaysLinked', () => {
    const row = toPrintRowViewModel(
      { ...BASE_ACTIVITY, canOpenActivity: false },
      {
        activityBaseUrl: 'https://example.test',
        variant: 'lookAhead',
        linkMode: 'alwaysLinked',
      }
    );
    expect(row.activityLink.href).toBe('https://example.test/activity/42');
  });
});

describe('createCompareActivitiesForPrint', () => {
  it('sorts by Pacific day key before startTime when sortByDayKey is true', () => {
    const compare = createCompareActivitiesForPrint({ sortByDayKey: true });
    const a: ActivityListItem = {
      ...BASE_ACTIVITY,
      id: 1,
      startDate: '2026-05-28',
      startTime: '09:00',
    };
    const b: ActivityListItem = {
      ...BASE_ACTIVITY,
      id: 2,
      startDate: '2026-05-01',
      startTime: '10:00',
    };
    const c: ActivityListItem = {
      ...BASE_ACTIVITY,
      id: 3,
      startDate: '2026-05-01',
      startTime: '08:00',
    };
    const sorted = [a, b, c].sort(compare);
    expect(sorted.map((s) => s.id)).toEqual([3, 2, 1]);
  });
});
