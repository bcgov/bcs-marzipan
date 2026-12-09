import { describe, expect, it } from 'vitest';

import {
  shouldPersonalizeFederalLabel,
  shouldPersonalizeLocalGovernmentLabel,
  shouldPersonalizeMinistryReleaseLabel,
  shouldPersonalizeThirdPartyLabel,
} from './origin-org-predicates';

describe('origin org personalization gates', () => {
  const ministryLead = {
    organizationId: 13,
    jurisdiction: 'bcgov' as const,
    organizationTypeId: 1,
  };

  it('ministry release label only for bcgov ministry', () => {
    expect(shouldPersonalizeMinistryReleaseLabel(ministryLead)).toBe(true);
    expect(
      shouldPersonalizeMinistryReleaseLabel({
        organizationId: 26,
        jurisdiction: 'bcgov',
        organizationTypeId: 4,
      })
    ).toBe(false);
  });

  it('third party label for freeform and aligned catalog leads only', () => {
    expect(
      shouldPersonalizeThirdPartyLabel({
        organizationName: 'Partner',
      })
    ).toBe(true);
    expect(shouldPersonalizeThirdPartyLabel(ministryLead)).toBe(false);
    expect(
      shouldPersonalizeThirdPartyLabel({
        organizationId: 56,
        jurisdiction: 'federal',
        organizationTypeId: 2,
      })
    ).toBe(false);
    expect(
      shouldPersonalizeThirdPartyLabel({
        organizationId: 58,
        jurisdiction: 'local_government',
        organizationTypeId: 7,
      })
    ).toBe(false);
    expect(
      shouldPersonalizeThirdPartyLabel({
        organizationId: 23,
        jurisdiction: 'bcgov',
        organizationTypeId: 4,
      })
    ).toBe(true);
    expect(
      shouldPersonalizeThirdPartyLabel({
        organizationId: 99,
        jurisdiction: null,
        organizationTypeId: null,
      })
    ).toBe(false);
    expect(
      shouldPersonalizeThirdPartyLabel({
        organizationId: 23,
        jurisdiction: 'bcgov',
        organizationTypeId: null,
      })
    ).toBe(false);
  });

  it('federal and local labels require matching catalog jurisdiction', () => {
    expect(
      shouldPersonalizeFederalLabel({
        organizationId: 56,
        jurisdiction: 'federal',
      })
    ).toBe(true);
    expect(
      shouldPersonalizeFederalLabel({
        organizationName: 'Fed',
        jurisdiction: 'federal',
      })
    ).toBe(false);
    expect(
      shouldPersonalizeLocalGovernmentLabel({
        organizationId: 58,
        jurisdiction: 'local_government',
      })
    ).toBe(true);
  });
});
