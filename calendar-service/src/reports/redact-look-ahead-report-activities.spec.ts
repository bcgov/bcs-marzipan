import { describe, expect, it } from 'vitest';

import type { ActivityListItem } from '@corpcal/shared/schemas';

import { redactLookAheadReportActivity } from './redact-look-ahead-report-activities';

const BASE: ActivityListItem = {
  id: 1,
  displayId: 'ECC-1',
  title: 'Secret title',
  summary: 'Secret summary',
  executiveSummary: 'Public exec',
  significance: 'Sig',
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
  dateStatus: undefined,
  timeStatus: undefined,
  venueAddress: { city: 'Victoria' },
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

describe('redactLookAheadReportActivity', () => {
  it('strips exec narrative fields from corporate look-ahead rows', () => {
    const redacted = redactLookAheadReportActivity('look-ahead', BASE);
    expect(redacted.title).toBe('');
    expect(redacted.summary).toBe('');
    expect(redacted.significance).toBeNull();
    expect(redacted.venueAddress).toBeNull();
    expect(redacted.executiveSummary).toBe('Public exec');
  });

  it('leaves exec report rows unchanged', () => {
    const redacted = redactLookAheadReportActivity('exec', BASE);
    expect(redacted.title).toBe('Secret title');
    expect(redacted.summary).toBe('Secret summary');
  });
});
