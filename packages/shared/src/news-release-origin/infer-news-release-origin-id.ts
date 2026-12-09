import { NEWS_RELEASE_ORIGIN_IDS } from './constants';
import {
  isBcgovMinistryOrg,
  isFederalJurisdiction,
  isFreeformOrg,
  isLocalGovernmentJurisdiction,
} from './origin-org-predicates';
import type { NewsReleaseOriginInferenceOrg } from './resolve-form-organizations';

function leadOrg(
  orgs: readonly NewsReleaseOriginInferenceOrg[]
): NewsReleaseOriginInferenceOrg | null {
  return orgs.find((o) => o.isLead) ?? null;
}

function jointOrgs(
  orgs: readonly NewsReleaseOriginInferenceOrg[]
): NewsReleaseOriginInferenceOrg[] {
  return orgs.filter((o) => !o.isLead);
}

/**
 * Suggests `newsReleaseOriginId` from activity organizations (client-only; not applied on server save).
 */
export function inferNewsReleaseOriginId(
  organizations: readonly NewsReleaseOriginInferenceOrg[]
): number {
  const lead = leadOrg(organizations);
  const joints = jointOrgs(organizations);

  if (!lead) {
    return NEWS_RELEASE_ORIGIN_IDS.tbd;
  }

  if (joints.length > 0) {
    const federalInvolved =
      isFederalJurisdiction(lead) ||
      joints.some((j) => isFederalJurisdiction(j));
    if (federalInvolved) {
      return NEWS_RELEASE_ORIGIN_IDS.jointMinistryFederal;
    }
    return NEWS_RELEASE_ORIGIN_IDS.jointMinistry3rdParty;
  }

  if (isFreeformOrg(lead)) {
    return NEWS_RELEASE_ORIGIN_IDS.thirdParty;
  }

  if (isFederalJurisdiction(lead)) {
    return NEWS_RELEASE_ORIGIN_IDS.federal;
  }

  if (isLocalGovernmentJurisdiction(lead)) {
    return NEWS_RELEASE_ORIGIN_IDS.localGovernment;
  }

  if (isBcgovMinistryOrg(lead)) {
    return NEWS_RELEASE_ORIGIN_IDS.ministryRelease;
  }

  if (lead.jurisdiction === 'bcgov') {
    return NEWS_RELEASE_ORIGIN_IDS.thirdParty;
  }

  return NEWS_RELEASE_ORIGIN_IDS.thirdParty;
}
