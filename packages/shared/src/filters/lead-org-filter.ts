/** Sentinel in `leadOrganizationIds` for freeform / missing-catalog lead org rows. */
export const LEAD_ORG_FILTER_OTHER_ID = -1;

export function isLeadOrgFilterOtherId(id: number): boolean {
  return id === LEAD_ORG_FILTER_OTHER_ID;
}

/** Splits UI/saved-filter ids into catalog ids and the Other flag for HTTP query params. */
export function splitLeadOrganizationIdsForQuery(
  leadOrganizationIds: readonly number[]
): {
  catalogIds: number[];
  includesOther: boolean;
} {
  const includesOther = leadOrganizationIds.some((id) =>
    isLeadOrgFilterOtherId(id)
  );
  const catalogIds = leadOrganizationIds.filter(
    (id) => !isLeadOrgFilterOtherId(id)
  );
  return { catalogIds, includesOther };
}

export interface ResolvedLeadOrganizationQueryFilter {
  catalogIds: number[];
  wantsOther: boolean;
  isActive: boolean;
}

/**
 * Resolves lead-organization criteria from parsed API query params.
 * Accepts `leadOrganizationIncludesOther` on the wire and `-1` in `leadOrganizationIds`
 * for backward-compatible internal callers.
 */
export function resolveLeadOrganizationQueryFilter(
  leadOrganizationIds: readonly number[] | null | undefined,
  leadOrganizationIncludesOther: boolean | undefined
): ResolvedLeadOrganizationQueryFilter {
  const ids = leadOrganizationIds ?? [];
  const wantsOtherFromIds = ids.some((id) => isLeadOrgFilterOtherId(id));
  const catalogIds = ids.filter((id) => !isLeadOrgFilterOtherId(id));
  const wantsOther =
    leadOrganizationIncludesOther === true || wantsOtherFromIds;
  return {
    catalogIds,
    wantsOther,
    isActive: catalogIds.length > 0 || wantsOther,
  };
}
