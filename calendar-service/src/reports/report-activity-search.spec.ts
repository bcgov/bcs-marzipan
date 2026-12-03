import { describe, expect, it } from 'vitest';

import type { ActivityListItem } from '@corpcal/shared/schemas';

import { filterActivityResponsesBySearchKeyword } from './report-activity-search';

const BASE: ActivityListItem = {
  id: 1,
  displayId: 'ECC-1',
  title: 'Secret executive title',
  summary: 'Secret executive summary body',
  executiveSummary: 'Public corporate line',
  significance: null,
  schedulingNotes: null,
  isIssue: false,
  isConfidential: false,
  category: [],
  categoryIds: [],
  tags: [],
  lookAheadStatus: 'none',
  lookAheadSection: 'events',
  isAllDay: false,
  startDate: '2026-01-01',
  endDate: null,
  startTime: null,
  endTime: null,
  venueAddress: { city: 'Victoria', venueName: 'Hidden venue' },
  premierRequested: null,
  representativesAttending: [],
  leadOrg: 'Org',
  organizationDetails: [],
  leadMinistry: null,
  leadMinistryAbbreviation: null,
  leadTeamDisplayName: 'Team',
  leadTeamId: 1,
  leadOrganizationId: null,
  sharedWith: [],
  sharedWithTeamIds: [],
  visibility: 'team',
  commsContacts: [],
  eventPlanners: [],
  eventPlannerLeadIds: [],
  eventPlannerDetails: [],
  translationsRequired: [],
  translationsRequiredStatus: null,
  translationsRequiredStatusId: null,
  commsMaterials: [],
  commsMaterialReleases: [],
  newsReleaseOriginId: null,
  newsReleaseOrigin: null,
  newsReleaseDistribution: null,
  activityStatus: 'scheduled',
  activityStatusId: 1,
  lastUpdatedBy: 1,
  lastUpdatedDateTime: '2026-01-01T00:00:00.000Z',
  publicLastUpdatedDateTime: '2026-01-01T00:00:00.000Z',
  publicLastUpdatedBy: 1,
  createdDateTime: '2026-01-01T00:00:00.000Z',
  canEdit: false,
  flags: [],
};

describe('filterActivityResponsesBySearchKeyword', () => {
  it('matches exec narrative for default audience', () => {
    const result = filterActivityResponsesBySearchKeyword(
      [BASE],
      'Secret executive title'
    );
    expect(result).toHaveLength(1);
  });

  it('does not match title, summary, or venue for corporate Look Ahead audience', () => {
    const byTitle = filterActivityResponsesBySearchKeyword(
      [BASE],
      'Secret executive title',
      { lookAheadCorporateAudience: true }
    );
    const bySummary = filterActivityResponsesBySearchKeyword(
      [BASE],
      'Secret executive summary',
      { lookAheadCorporateAudience: true }
    );
    const byVenue = filterActivityResponsesBySearchKeyword(
      [BASE],
      'Hidden venue',
      { lookAheadCorporateAudience: true }
    );
    expect(byTitle).toHaveLength(0);
    expect(bySummary).toHaveLength(0);
    expect(byVenue).toHaveLength(0);
  });

  it('still matches executive summary for corporate Look Ahead audience', () => {
    const result = filterActivityResponsesBySearchKeyword(
      [BASE],
      'Public corporate',
      { lookAheadCorporateAudience: true }
    );
    expect(result).toHaveLength(1);
  });
});
