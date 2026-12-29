import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { FilterActivitiesQueryParams } from '@corpcal/shared/schemas';

import { ActivityListPageService } from './activity-list-page.service';

const mockDb = {
  select: vi.fn(),
};

const mockDatabaseService = {
  db: mockDb,
};

const mockActivitiesService = {
  findAll: vi.fn(),
};

const mockLegacyActivitiesService = {
  listByIds: vi.fn(),
};

describe('ActivityListPageService', () => {
  let service: ActivityListPageService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ActivityListPageService(
      mockDatabaseService as never,
      mockActivitiesService as never,
      mockLegacyActivitiesService as never
    );
  });

  it('delegates findPage without includeLegacy to activity-only count path', async () => {
    const statusChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([{ id: 1 }]),
    };

    const countChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([{ value: 0 }]),
    };

    const pageChain = {
      from: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      offset: vi.fn().mockResolvedValue([]),
    };

    mockDb.select
      .mockReturnValueOnce(statusChain)
      .mockReturnValueOnce(statusChain)
      .mockReturnValueOnce(statusChain)
      .mockReturnValueOnce(countChain)
      .mockReturnValueOnce(pageChain);

    const query = {
      page: 1,
      limit: 20,
      sortKey: 'startDate',
      sortDirection: 'asc',
    } as FilterActivitiesQueryParams;

    const result = await service.findPage(query, {
      dataScope: { teamIds: [], bypass: true },
    } as never);

    expect(result.totalItems).toBe(0);
    expect(result.items).toEqual([]);
    expect(mockLegacyActivitiesService.listByIds).not.toHaveBeenCalled();
  });
});
