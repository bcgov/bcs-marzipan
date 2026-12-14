import type { OrganizationJurisdiction } from '../schemas/lookup.schema';

/** Matches `organization_types` seed id for ministry (see database schema). */
export const ORGANIZATION_TYPE_MINISTRY_ID = 1;

export type OriginOrgPredicateFields = {
  organizationId?: number | null;
  organizationName?: string | null;
  jurisdiction?: OrganizationJurisdiction | null;
  organizationTypeId?: number | null;
};

export function isCatalogOrg(org: OriginOrgPredicateFields): boolean {
  return org.organizationId != null;
}

export function isFreeformOrg(org: OriginOrgPredicateFields): boolean {
  return (
    org.organizationId == null && (org.organizationName?.trim().length ?? 0) > 0
  );
}

export function isBcgovMinistryOrg(org: OriginOrgPredicateFields): boolean {
  return (
    org.jurisdiction === 'bcgov' &&
    org.organizationTypeId === ORGANIZATION_TYPE_MINISTRY_ID
  );
}

export function isFederalJurisdiction(org: OriginOrgPredicateFields): boolean {
  return org.jurisdiction === 'federal';
}

export function isLocalGovernmentJurisdiction(
  org: OriginOrgPredicateFields
): boolean {
  return org.jurisdiction === 'local_government';
}

export function shouldPersonalizeMinistryReleaseLabel(
  lead: OriginOrgPredicateFields
): boolean {
  return isBcgovMinistryOrg(lead);
}

/** Catalog lead whose jurisdiction/type map to the 3rd party origin (not ministry/federal/local). */
export function isThirdPartyAlignedCatalogLead(
  lead: OriginOrgPredicateFields
): boolean {
  if (!isCatalogOrg(lead)) return false;
  if (isBcgovMinistryOrg(lead)) return false;
  if (isFederalJurisdiction(lead)) return false;
  if (isLocalGovernmentJurisdiction(lead)) return false;
  if (lead.jurisdiction == null) return false;
  if (lead.jurisdiction === 'bcgov') {
    return (
      lead.organizationTypeId != null &&
      lead.organizationTypeId !== ORGANIZATION_TYPE_MINISTRY_ID
    );
  }
  return true;
}

export function shouldPersonalizeThirdPartyLabel(
  lead: OriginOrgPredicateFields
): boolean {
  if (isFreeformOrg(lead)) return true;
  return isThirdPartyAlignedCatalogLead(lead);
}

export function shouldPersonalizeFederalLabel(
  lead: OriginOrgPredicateFields
): boolean {
  return isCatalogOrg(lead) && isFederalJurisdiction(lead);
}

export function shouldPersonalizeLocalGovernmentLabel(
  lead: OriginOrgPredicateFields
): boolean {
  return isCatalogOrg(lead) && isLocalGovernmentJurisdiction(lead);
}
