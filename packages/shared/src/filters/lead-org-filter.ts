/** Sentinel in `leadOrganizationIds` for freeform / missing-catalog lead org rows. */
export const LEAD_ORG_FILTER_OTHER_ID = -1;

export function isLeadOrgFilterOtherId(id: number): boolean {
  return id === LEAD_ORG_FILTER_OTHER_ID;
}
