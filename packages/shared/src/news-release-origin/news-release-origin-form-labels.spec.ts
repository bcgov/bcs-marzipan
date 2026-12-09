import { describe, expect, it } from 'vitest';

import type { OrganizationDetail } from '../schemas/activity-response.schema';
import { NEWS_RELEASE_ORIGIN_NAMES } from './constants';
import {
  buildNewsReleaseOriginSelectOptions,
  formatNewsReleaseOriginFormLabel,
  type NewsReleaseOriginOptionLookup,
} from './news-release-origin-form-labels';

const FULL_ORIGIN_LOOKUPS: NewsReleaseOriginOptionLookup[] = [
  { id: 1, name: NEWS_RELEASE_ORIGIN_NAMES.tbd, displayName: 'TBD' },
  {
    id: 2,
    name: NEWS_RELEASE_ORIGIN_NAMES.ministryRelease,
    displayName: 'Ministry release',
  },
  {
    id: 3,
    name: NEWS_RELEASE_ORIGIN_NAMES.jointMinistry3rdParty,
    displayName: 'Joint ministry / 3rd party release',
  },
  {
    id: 4,
    name: NEWS_RELEASE_ORIGIN_NAMES.jointMinistryFederal,
    displayName: 'Joint ministry / Federal release',
  },
  {
    id: 5,
    name: NEWS_RELEASE_ORIGIN_NAMES.localGovernment,
    displayName: 'Local government release',
  },
  {
    id: 6,
    name: NEWS_RELEASE_ORIGIN_NAMES.thirdParty,
    displayName: '3rd party release',
  },
  {
    id: 7,
    name: NEWS_RELEASE_ORIGIN_NAMES.federal,
    displayName: 'Federal release',
  },
];

function ministryLead(abbrev: string): OrganizationDetail {
  return {
    organizationId: 13,
    name: 'Health',
    abbreviation: abbrev,
    isLead: true,
    jurisdiction: 'bcgov',
    organizationTypeId: 1,
  };
}

function catalogLead(
  partial: Omit<OrganizationDetail, 'isLead'> & { isLead?: true }
): OrganizationDetail {
  return {
    isLead: true,
    ...partial,
    name: partial.name ?? 'Example org',
  };
}

function lookup(
  name: keyof typeof NEWS_RELEASE_ORIGIN_NAMES
): NewsReleaseOriginOptionLookup {
  const originName = NEWS_RELEASE_ORIGIN_NAMES[name];
  const row = FULL_ORIGIN_LOOKUPS.find((o) => o.name === originName);
  if (!row) throw new Error(`missing lookup for ${name}`);
  return row;
}

describe('formatNewsReleaseOriginFormLabel', () => {
  it('joint 3rd party uses joint placeholder when no joint orgs', () => {
    const label = formatNewsReleaseOriginFormLabel(
      lookup('jointMinistry3rdParty'),
      [ministryLead('AGR')]
    );
    expect(label).toBe('Joint AGR / 3rd party release');
  });

  it('joint federal uses Federal placeholder when no joint orgs', () => {
    const label = formatNewsReleaseOriginFormLabel(
      lookup('jointMinistryFederal'),
      [ministryLead('EDU')]
    );
    expect(label).toBe('Joint EDU / Federal release');
  });

  it('joint 3rd party uses ministry placeholder when no lead org', () => {
    const label = formatNewsReleaseOriginFormLabel(
      lookup('jointMinistry3rdParty'),
      []
    );
    expect(label).toBe('Joint ministry / 3rd party release');
  });

  it('ministry lead personalizes ministry release only', () => {
    const orgs = [ministryLead('HLTH')];
    const ministry = formatNewsReleaseOriginFormLabel(
      lookup('ministryRelease'),
      orgs
    );
    const thirdParty = formatNewsReleaseOriginFormLabel(
      lookup('thirdParty'),
      orgs
    );
    expect(ministry).toBe('HLTH release');
    expect(thirdParty).toBe('3rd party release');
    expect(ministry).not.toBe(thirdParty);
  });

  it('crown corp lead leaves ministry release static', () => {
    const orgs = [
      catalogLead({
        organizationId: 31,
        name: 'Royal BC Museum',
        abbreviation: 'RBCM',
        jurisdiction: 'bcgov',
        organizationTypeId: 4,
      }),
    ];
    expect(
      formatNewsReleaseOriginFormLabel(lookup('ministryRelease'), orgs)
    ).toBe('Ministry release');
    expect(formatNewsReleaseOriginFormLabel(lookup('thirdParty'), orgs)).toBe(
      'RBCM release'
    );
  });

  it('crown corp lead personalizes 3rd party only', () => {
    const orgs = [
      catalogLead({
        organizationId: 23,
        name: 'British Columbia Lottery Corporation',
        abbreviation: 'BCLC',
        jurisdiction: 'bcgov',
        organizationTypeId: 4,
      }),
    ];
    expect(
      formatNewsReleaseOriginFormLabel(lookup('ministryRelease'), orgs)
    ).toBe('Ministry release');
    expect(formatNewsReleaseOriginFormLabel(lookup('thirdParty'), orgs)).toBe(
      'BCLC release'
    );
  });

  it('federal catalog lead personalizes federal only', () => {
    const orgs = [
      catalogLead({
        organizationId: 56,
        name: 'Indigenous Services Canada',
        abbreviation: 'ISC',
        jurisdiction: 'federal',
        organizationTypeId: 2,
      }),
    ];
    expect(formatNewsReleaseOriginFormLabel(lookup('federal'), orgs)).toBe(
      'ISC release'
    );
    expect(formatNewsReleaseOriginFormLabel(lookup('thirdParty'), orgs)).toBe(
      '3rd party release'
    );
  });

  it('local government catalog lead personalizes local only', () => {
    const orgs = [
      catalogLead({
        organizationId: 58,
        name: 'City of Vancouver',
        abbreviation: 'Van',
        jurisdiction: 'local_government',
        organizationTypeId: 7,
      }),
    ];
    expect(
      formatNewsReleaseOriginFormLabel(lookup('localGovernment'), orgs)
    ).toBe('Van release');
    expect(formatNewsReleaseOriginFormLabel(lookup('thirdParty'), orgs)).toBe(
      '3rd party release'
    );
  });

  it('unresolved catalog lead keeps static origin labels', () => {
    const orgs = [
      catalogLead({
        organizationId: 99,
        name: 'Organization #99',
        jurisdiction: null,
        organizationTypeId: null,
      }),
    ];
    expect(formatNewsReleaseOriginFormLabel(lookup('thirdParty'), orgs)).toBe(
      '3rd party release'
    );
    expect(
      formatNewsReleaseOriginFormLabel(lookup('ministryRelease'), orgs)
    ).toBe('Ministry release');
    expect(formatNewsReleaseOriginFormLabel(lookup('federal'), orgs)).toBe(
      'Federal release'
    );
  });

  it('freeform lead personalizes 3rd party only', () => {
    const orgs = [
      catalogLead({
        organizationName: 'Partner Coalition',
        name: 'Partner Coalition',
      }),
    ];
    expect(formatNewsReleaseOriginFormLabel(lookup('thirdParty'), orgs)).toBe(
      'Partner Coalition release'
    );
    expect(
      formatNewsReleaseOriginFormLabel(lookup('ministryRelease'), orgs)
    ).toBe('Ministry release');
    expect(formatNewsReleaseOriginFormLabel(lookup('federal'), orgs)).toBe(
      'Federal release'
    );
    expect(
      formatNewsReleaseOriginFormLabel(lookup('localGovernment'), orgs)
    ).toBe('Local government release');
  });
});

describe('buildNewsReleaseOriginSelectOptions', () => {
  it('produces unique labels for ministry lead', () => {
    const options = buildNewsReleaseOriginSelectOptions(FULL_ORIGIN_LOOKUPS, [
      ministryLead('HLTH'),
    ]);
    const labels = options.map((o) => o.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('produces unique labels for crown corp lead', () => {
    const options = buildNewsReleaseOriginSelectOptions(FULL_ORIGIN_LOOKUPS, [
      catalogLead({
        organizationId: 23,
        name: 'British Columbia Lottery Corporation',
        abbreviation: 'BCLC',
        jurisdiction: 'bcgov',
        organizationTypeId: 4,
      }),
    ]);
    const labels = options.map((o) => o.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('produces unique labels for federal lead', () => {
    const options = buildNewsReleaseOriginSelectOptions(FULL_ORIGIN_LOOKUPS, [
      catalogLead({
        organizationId: 56,
        name: 'Indigenous Services Canada',
        abbreviation: 'ISC',
        jurisdiction: 'federal',
        organizationTypeId: 2,
      }),
    ]);
    const labels = options.map((o) => o.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('produces unique labels for freeform lead', () => {
    const options = buildNewsReleaseOriginSelectOptions(FULL_ORIGIN_LOOKUPS, [
      catalogLead({
        organizationName: 'External Partner',
        name: 'External Partner',
      }),
    ]);
    const labels = options.map((o) => o.label);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
