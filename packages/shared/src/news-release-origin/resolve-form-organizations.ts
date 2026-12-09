import type { OrganizationDetail } from '../schemas/activity-response.schema';
import type { OrganizationJurisdiction } from '../schemas/lookup.schema';

export type OrganizationCatalogRow = {
  id: number;
  name: string;
  displayName?: string;
  abbreviation?: string | null;
  jurisdiction?: OrganizationJurisdiction | null;
  organizationTypeId?: number | null;
};

export type ActivityOrganizationFormEntry = {
  organizationId?: number;
  organizationName?: string;
  isLead?: boolean;
};

export type NewsReleaseOriginInferenceOrg = {
  organizationId?: number | null;
  organizationName?: string | null;
  isLead: boolean;
  jurisdiction?: OrganizationJurisdiction | null;
  organizationTypeId?: number | null;
};

/** True when the form has a lead org row with a catalog id or freeform name. */
export function formHasLeadOrganizationForOriginInference(
  formOrgs: readonly ActivityOrganizationFormEntry[]
): boolean {
  return formOrgs.some(
    (entry) =>
      entry.isLead === true &&
      (entry.organizationId != null ||
        (entry.organizationName?.trim().length ?? 0) > 0)
  );
}

function catalogByOrganizationId(
  catalog: readonly OrganizationCatalogRow[]
): Map<number, OrganizationCatalogRow> {
  return new Map(catalog.map((o) => [Number(o.id), o]));
}

function catalogRowByOrganizationId(
  byId: ReadonlyMap<number, OrganizationCatalogRow>,
  organizationId: number | undefined
): OrganizationCatalogRow | undefined {
  if (organizationId == null) return undefined;
  return byId.get(Number(organizationId));
}

export function resolveOrganizationsForOriginInference(
  formOrgs: readonly ActivityOrganizationFormEntry[],
  catalog: readonly OrganizationCatalogRow[]
): NewsReleaseOriginInferenceOrg[] {
  const byId = catalogByOrganizationId(catalog);
  return formOrgs.map((entry) => {
    const id = entry.organizationId;
    const catalogRow = catalogRowByOrganizationId(byId, id);
    return {
      organizationId: id ?? null,
      organizationName: entry.organizationName?.trim() || null,
      isLead: entry.isLead === true,
      jurisdiction:
        (catalogRow?.jurisdiction as OrganizationJurisdiction | undefined) ??
        null,
      organizationTypeId: catalogRow?.organizationTypeId ?? null,
    };
  });
}

export function formOrganizationsToOriginLabelDetails(
  formOrgs: readonly ActivityOrganizationFormEntry[],
  catalog: readonly OrganizationCatalogRow[]
): OrganizationDetail[] {
  const byId = catalogByOrganizationId(catalog);
  return formOrgs.map((entry) => {
    const id = entry.organizationId;
    const catalogRow = catalogRowByOrganizationId(byId, id);
    const freeform = entry.organizationName?.trim() ?? '';
    const name =
      catalogRow?.displayName?.trim() ||
      catalogRow?.name?.trim() ||
      freeform ||
      (id != null ? `Organization #${id}` : 'Unknown organization');
    return {
      organizationId: id ?? undefined,
      organizationName: freeform || undefined,
      name,
      abbreviation: catalogRow?.abbreviation ?? null,
      isLead: entry.isLead === true,
      jurisdiction:
        (catalogRow?.jurisdiction as OrganizationJurisdiction | undefined) ??
        null,
      organizationTypeId: catalogRow?.organizationTypeId ?? null,
    };
  });
}
