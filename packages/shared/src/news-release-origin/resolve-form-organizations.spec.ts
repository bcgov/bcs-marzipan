import { describe, expect, it } from 'vitest';

import {
  formHasLeadOrganizationForOriginInference,
  formOrganizationsToOriginLabelDetails,
  resolveOrganizationsForOriginInference,
  type OrganizationCatalogRow,
} from './resolve-form-organizations';

describe('formHasLeadOrganizationForOriginInference', () => {
  it('is false when there are no organizations', () => {
    expect(formHasLeadOrganizationForOriginInference([])).toBe(false);
  });

  it('is false when no lead row is present', () => {
    expect(
      formHasLeadOrganizationForOriginInference([
        { organizationId: 2, isLead: false },
      ])
    ).toBe(false);
  });

  it('is false when lead row has no id or name', () => {
    expect(formHasLeadOrganizationForOriginInference([{ isLead: true }])).toBe(
      false
    );
  });

  it('is true when lead has catalog id', () => {
    expect(
      formHasLeadOrganizationForOriginInference([
        { organizationId: 2, isLead: true },
      ])
    ).toBe(true);
  });

  it('is true when lead has freeform name', () => {
    expect(
      formHasLeadOrganizationForOriginInference([
        { organizationName: 'Partner', isLead: true },
      ])
    ).toBe(true);
  });
});

const ministryCatalogRow = {
  id: 13,
  name: 'Ministry of Health',
  displayName: 'Ministry of Health',
  abbreviation: 'HLTH',
  jurisdiction: 'bcgov',
  organizationTypeId: 1,
} satisfies OrganizationCatalogRow;

describe('resolveOrganizationsForOriginInference', () => {
  it('resolves jurisdiction and type when catalog id is string at runtime', () => {
    const catalog = [{ ...ministryCatalogRow, id: '13' as unknown as number }];
    const [resolved] = resolveOrganizationsForOriginInference(
      [{ organizationId: 13, isLead: true }],
      catalog
    );
    expect(resolved).toMatchObject({
      organizationId: 13,
      isLead: true,
      jurisdiction: 'bcgov',
      organizationTypeId: 1,
    });
  });
});

describe('formOrganizationsToOriginLabelDetails', () => {
  it('resolves display metadata when catalog id is string at runtime', () => {
    const catalog = [{ ...ministryCatalogRow, id: '13' as unknown as number }];
    const [details] = formOrganizationsToOriginLabelDetails(
      [{ organizationId: 13, isLead: true }],
      catalog
    );
    expect(details).toMatchObject({
      organizationId: 13,
      name: 'Ministry of Health',
      abbreviation: 'HLTH',
      jurisdiction: 'bcgov',
      organizationTypeId: 1,
    });
  });
});
