import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchAllLegacyActivities,
  LEGACY_PAGE_SIZE,
  type LegacyActivity,
} from './legacyActivitiesApi';

const getMock = vi.hoisted(() => vi.fn());

vi.mock('./axios', () => ({
  default: {
    get: getMock,
  },
}));

function makeLegacyRow(id: number): LegacyActivity {
  return {
    id,
    displayId: `LEG-${id}`,
    title: `Legacy ${id}`,
    summary: null,
    startDate: '2025-01-01',
    endDate: '2025-01-01',
    activityStatusId: 1,
    activityStatus: 'Completed',
    lookAheadStatus: null,
    leadOrgName: null,
    ministryName: null,
    locationName: null,
    commsMaterials: [],
    translations: [],
    commsContactName: null,
    categories: [],
    tags: [],
    createdDateTime: null,
    importedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('fetchAllLegacyActivities', () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  it('pages with beforeId keyset cursor until a short page is returned', async () => {
    const page1 = Array.from({ length: LEGACY_PAGE_SIZE }, (_, i) =>
      makeLegacyRow(1000 - i)
    );
    const page2 = [makeLegacyRow(500), makeLegacyRow(499)];

    getMock
      .mockResolvedValueOnce({ data: page1 })
      .mockResolvedValueOnce({ data: page2 });

    const controller = new AbortController();
    const result = await fetchAllLegacyActivities(
      { startDate: '2024-01-01', endDate: '2025-12-31' },
      controller.signal
    );

    expect(result).toHaveLength(LEGACY_PAGE_SIZE + 2);
    expect(getMock).toHaveBeenCalledTimes(2);
    expect(getMock).toHaveBeenNthCalledWith(1, '/legacy-activities', {
      params: {
        startDate: '2024-01-01',
        endDate: '2025-12-31',
        limit: LEGACY_PAGE_SIZE,
      },
      signal: controller.signal,
    });
    expect(getMock).toHaveBeenNthCalledWith(2, '/legacy-activities', {
      params: {
        startDate: '2024-01-01',
        endDate: '2025-12-31',
        limit: LEGACY_PAGE_SIZE,
        beforeId: 1000 - (LEGACY_PAGE_SIZE - 1),
      },
      signal: controller.signal,
    });
  });

  it('stops without appending when a full page does not advance the keyset cursor', async () => {
    const repeatedPage = Array.from({ length: LEGACY_PAGE_SIZE }, (_, i) =>
      makeLegacyRow(LEGACY_PAGE_SIZE - i)
    );

    getMock
      .mockResolvedValueOnce({ data: repeatedPage })
      .mockResolvedValueOnce({ data: repeatedPage });

    const result = await fetchAllLegacyActivities();

    expect(getMock).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(LEGACY_PAGE_SIZE);
  });
});
