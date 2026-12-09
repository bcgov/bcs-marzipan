import { describe, expect, it } from 'vitest';

import { legacyActivityDetailsSchema } from './legacy-activity.schema';

const details = {
  id: 1,
  displayId: 'LEG-1001',
  title: 'Historical activity',
  summary: null,
  startDate: '2022-01-03',
  endDate: null,
  activityStatusId: 8,
  activityStatus: 'Archived',
  lookAheadStatus: null,
  leadOrgName: null,
  ministryName: null,
  locationName: null,
  commsMaterials: [],
  translations: [],
  commsContactName: null,
  categories: [],
  tags: [],
  createdDateTime: null,
  importedAt: '2026-01-01T00:00:00.000Z',
  overview: {
    category: [],
    confidential: null,
    issue: null,
    tags: [],
    significance: null,
  },
  schedule: { schedulingNotes: null, startTime: '15:50', endTime: null },
  comms: {
    materials: [],
    newsReleaseDateTime: null,
    newsReleaseOrigin: null,
    newsReleaseDistribution: null,
    translations: [],
  },
  event: {
    premierStatus: null,
    governmentRepresentatives: [],
    eventPlanners: [],
    venueCity: null,
  },
  sharing: { leadTeam: null, sharedWith: [] },
};

describe('legacyActivityDetailsSchema', () => {
  it('accepts a serialized response with restricted fields omitted', () => {
    expect(legacyActivityDetailsSchema.parse(details)).toEqual(details);
  });

  it('accepts authorized notes and Look Ahead details', () => {
    const authorized = {
      ...details,
      overview: { ...details.overview, notes: 'Historical note' },
      lookAhead: { executiveSummary: 'Summary', section: 'Events' },
    };
    expect(legacyActivityDetailsSchema.parse(authorized)).toEqual(authorized);
  });

  it('rejects invalid detail field types', () => {
    expect(
      legacyActivityDetailsSchema.safeParse({
        ...details,
        sharing: { leadTeam: null, sharedWith: 'Team' },
      }).success
    ).toBe(false);
  });
});
