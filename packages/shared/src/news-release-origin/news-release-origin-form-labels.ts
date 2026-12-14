import type { OrganizationDetail } from '../schemas/activity-response.schema';
import { stripSuffixAfterWhitespace } from '../utils/stripSuffixAfterWhitespace';
import { NEWS_RELEASE_ORIGIN_NAMES } from './constants';
import { organizationDetailToken } from './org-token';
import {
  shouldPersonalizeFederalLabel,
  shouldPersonalizeLocalGovernmentLabel,
  shouldPersonalizeMinistryReleaseLabel,
  shouldPersonalizeThirdPartyLabel,
} from './origin-org-predicates';

export type NewsReleaseOriginOptionLookup = {
  id: number;
  name: string;
  displayName: string;
};

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

function leadAndJoints(organizations: readonly OrganizationDetail[]): {
  lead: OrganizationDetail | null;
  joints: OrganizationDetail[];
} {
  const lead = organizations.find((o) => o.isLead) ?? null;
  const joints = organizations.filter((o) => !o.isLead);
  return { lead, joints };
}

/** Placeholders from lookup `display_name` (e.g. "Joint ministry / 3rd party release"). */
function jointOriginLabelPlaceholders(displayName: string): {
  lead: string;
  joint: string;
} {
  const trimmed = displayName.trim();
  const jointPrefix = 'Joint ';
  if (!trimmed.startsWith(jointPrefix)) {
    return { lead: trimmed, joint: trimmed };
  }
  const slash = trimmed.indexOf(' / ');
  if (slash === -1) {
    return {
      lead: trimmed.slice(jointPrefix.length).trim() || trimmed,
      joint: trimmed,
    };
  }
  const lead = trimmed.slice(jointPrefix.length, slash).trim();
  const afterSlash = stripSuffixAfterWhitespace(
    trimmed.slice(slash + 3),
    'release',
    { ignoreCase: true }
  );
  return {
    lead: lead || trimmed,
    joint: afterSlash || trimmed,
  };
}

function personalizedLeadOrgReleaseLabel(lead: OrganizationDetail): string {
  return `${organizationDetailToken(lead)} release`;
}

/**
 * Legacy-style dynamic label for the origin select (per lookup row + orgs).
 */
export function formatNewsReleaseOriginFormLabel(
  origin: NewsReleaseOriginOptionLookup,
  organizations: readonly OrganizationDetail[]
): string {
  const key = normalizeName(origin.name);
  const { lead, joints } = leadAndJoints(organizations);

  switch (key) {
    case NEWS_RELEASE_ORIGIN_NAMES.tbd:
      return origin.displayName;
    case NEWS_RELEASE_ORIGIN_NAMES.ministryRelease: {
      if (!lead || !shouldPersonalizeMinistryReleaseLabel(lead)) {
        return origin.displayName;
      }
      return personalizedLeadOrgReleaseLabel(lead);
    }
    case NEWS_RELEASE_ORIGIN_NAMES.jointMinistry3rdParty:
    case NEWS_RELEASE_ORIGIN_NAMES.jointMinistryFederal: {
      const { lead: leadPlaceholder, joint: jointPlaceholder } =
        jointOriginLabelPlaceholders(origin.displayName);
      const leadToken = lead ? organizationDetailToken(lead) : leadPlaceholder;
      const jointTokens = joints.map((j) => organizationDetailToken(j));
      const jointPart =
        jointTokens.length > 0 ? jointTokens.join(' / ') : jointPlaceholder;
      return `Joint ${leadToken} / ${jointPart} release`;
    }
    case NEWS_RELEASE_ORIGIN_NAMES.thirdParty: {
      if (!lead || !shouldPersonalizeThirdPartyLabel(lead)) {
        return origin.displayName;
      }
      return personalizedLeadOrgReleaseLabel(lead);
    }
    case NEWS_RELEASE_ORIGIN_NAMES.federal: {
      if (!lead || !shouldPersonalizeFederalLabel(lead)) {
        return origin.displayName;
      }
      return personalizedLeadOrgReleaseLabel(lead);
    }
    case NEWS_RELEASE_ORIGIN_NAMES.localGovernment: {
      if (!lead || !shouldPersonalizeLocalGovernmentLabel(lead)) {
        return origin.displayName;
      }
      return personalizedLeadOrgReleaseLabel(lead);
    }
    default:
      return origin.displayName;
  }
}

export function buildNewsReleaseOriginSelectOptions(
  origins: readonly NewsReleaseOriginOptionLookup[],
  organizations: readonly OrganizationDetail[]
): Array<{ value: string; label: string }> {
  return origins.map((o) => ({
    value: String(o.id),
    label: formatNewsReleaseOriginFormLabel(o, organizations),
  }));
}
