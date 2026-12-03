import api from './axios';

export type LegacyActivityListQuery = {
  search?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
  beforeId?: number;
};

export type LegacyActivity = {
  id: number;
  displayId: string;
  title: string | null;
  summary: string | null;
  startDate: string | null;
  endDate: string | null;
  activityStatusId: number;
  activityStatus: string;
  lookAheadStatus: string | null;
  leadOrgName: string | null;
  ministryName: string | null;
  locationName: string | null;
  commsMaterials: string[];
  translations: string[];
  commsContactName: string | null;
  categories: string[];
  tags: string[];
  createdDateTime: string | null;
  importedAt: string | null;
};

export type LegacyActivityDetails = LegacyActivity & {
  overview: {
    category: string[];
    confidential: boolean | null;
    issue: boolean | null;
    tags: string[];
    significance: string | null;
    notes?: string | null;
  };
  lookAhead?: {
    executiveSummary: string | null;
  };
  comms: {
    materials: string[];
    newsReleaseOrigin: string | null;
    newsReleaseDistribution: string | null;
    translations: string[];
  };
  event: {
    premierStatus: string | null;
    governmentRepresentatives: string[];
    eventPlanners: string[];
    venueCity: string | null;
  };
};

export async function fetchLegacyActivities(
  query: LegacyActivityListQuery,
  signal?: AbortSignal
): Promise<LegacyActivity[]> {
  const params: Record<string, string | number | boolean> = {};

  if (query.search?.trim()) params.search = query.search.trim();
  if (query.status?.trim()) params.status = query.status.trim();
  if (query.startDate?.trim()) params.startDate = query.startDate.trim();
  if (query.endDate?.trim()) params.endDate = query.endDate.trim();
  if (typeof query.limit === 'number') params.limit = query.limit;
  if (typeof query.offset === 'number') params.offset = query.offset;
  if (typeof query.beforeId === 'number') params.beforeId = query.beforeId;

  const res = await api.get('/legacy-activities', { params, signal });

  if (Array.isArray(res.data)) {
    return res.data as LegacyActivity[];
  }

  if (
    res.data &&
    typeof res.data === 'object' &&
    'data' in res.data &&
    Array.isArray((res.data as { data?: unknown }).data)
  ) {
    return (res.data as { data: LegacyActivity[] }).data;
  }

  return [];
}

export const LEGACY_PAGE_SIZE = 500;

/** Pages through the server-filtered legacy result set using keyset pagination until all matches are loaded. */
export async function fetchAllLegacyActivities(
  query: Omit<LegacyActivityListQuery, 'limit' | 'offset' | 'beforeId'> = {},
  signal?: AbortSignal
): Promise<LegacyActivity[]> {
  const all: LegacyActivity[] = [];
  let beforeId: number | undefined;
  for (;;) {
    const page = await fetchLegacyActivities(
      {
        ...query,
        limit: LEGACY_PAGE_SIZE,
        ...(beforeId !== undefined ? { beforeId } : {}),
      },
      signal
    );

    if (page.length === 0) break;

    const pageCursor = page[page.length - 1]?.id;
    const cursorStalled =
      beforeId !== undefined &&
      page.length >= LEGACY_PAGE_SIZE &&
      (typeof pageCursor !== 'number' ||
        !Number.isFinite(pageCursor) ||
        pageCursor >= beforeId);

    if (cursorStalled) break;

    all.push(...page);
    if (page.length < LEGACY_PAGE_SIZE) break;
    if (typeof pageCursor !== 'number' || !Number.isFinite(pageCursor)) break;
    beforeId = pageCursor;
  }
  return all;
}

export async function fetchLegacyActivity(
  id: number
): Promise<LegacyActivityDetails> {
  const res = await api.get<LegacyActivityDetails>(`/legacy-activities/${id}`);
  return res.data;
}
