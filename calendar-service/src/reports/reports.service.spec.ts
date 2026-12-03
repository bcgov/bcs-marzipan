import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActivityResponse } from '@corpcal/shared/api/types';
import {
  buildCalendarMonthSections,
  defaultThirtySixtyNinetyTabDateRange,
  resolveThirtySixtyNinetyQueryWindow,
} from '@corpcal/shared/reports/thirty-sixty-ninety';
import { reportDataQuerySchema } from '@corpcal/shared/schemas';

import type { RequestContext } from '../policy/dto/user-context.dto';
import { ReportsService } from './reports.service';

function createActivity(
  id: number,
  startDate = '2026-05-15'
): ActivityResponse {
  return {
    id,
    displayId: `ACT-${id}`,
    isConfidential: false,
    title: `Activity ${id}`,
    startDate,
  } as ActivityResponse;
}

describe('ReportsService.getReportData (thirty-sixty-ninety)', () => {
  const activitiesService = {
    findAll: vi.fn(),
  };
  const databaseService = {
    db: {},
  };
  const pdfGeneratorService = {};
  const configService = {
    get: vi.fn(),
  };
  const applicationSettings = {};
  const lookupsService = {} as never;

  let service: ReportsService;
  const ctx: RequestContext = {
    dataScope: { bypass: true, teamIds: [] },
    user: {
      id: 1,
      username: 'test',
      displayName: 'Test',
      email: 'test@example.com',
      roleId: 5,
      roleName: 'Admin',
      permissions: ['reports.view'],
      teamIds: [],
    },
  };
  const defaultQuery = reportDataQuerySchema.parse({});

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ReportsService(
      databaseService as never,
      activitiesService as never,
      pdfGeneratorService as never,
      configService as never,
      applicationSettings as never,
      lookupsService
    );

    vi.spyOn(service, 'findReportByName').mockResolvedValue({
      id: 2,
      name: 'thirty-sixty-ninety',
      displayName: '30/60/90',
      sortOrder: 2,
      isActive: true,
      visibility: 'team',
      config: {
        fields: ['startDate', 'title'],
        sections: [],
      },
      description: null,
    });
    activitiesService.findAll.mockResolvedValue([]);
  });

  it('builds calendar month sections from the default 60-tab window', async () => {
    const expectedRange = defaultThirtySixtyNinetyTabDateRange();
    const expectedSectionCount = buildCalendarMonthSections({
      startDate: expectedRange.start,
      endDate: expectedRange.end,
    }).length;

    const result = await service.getReportData(
      'thirty-sixty-ninety',
      defaultQuery,
      ctx
    );

    expect(result.sections).toHaveLength(expectedSectionCount);
    expect(result.sections.map((section) => section.name)).toEqual(
      Array.from({ length: expectedSectionCount }, () =>
        expect.stringMatching(/^[A-Z][a-z]+ \d{4}$/)
      )
    );
    expect(activitiesService.findAll).toHaveBeenCalledTimes(1);
    expect(activitiesService.findAll.mock.calls[0]?.[0]).toMatchObject({
      startDateFrom: expectedRange.start,
      startDateTo: expectedRange.end,
    });
    expect(result.meta?.resolvedDateRange).toEqual({
      start: expectedRange.start,
      end: expectedRange.end,
    });
  });

  it('uses one activity query for the requested date window', async () => {
    await service.getReportData(
      'thirty-sixty-ninety',
      reportDataQuerySchema.parse({
        startDateFrom: '2026-05-01',
        startDateTo: '2026-06-30',
      }),
      ctx
    );

    expect(activitiesService.findAll).toHaveBeenCalledTimes(1);
    expect(activitiesService.findAll.mock.calls[0]?.[0]).toMatchObject({
      startDateFrom: '2026-05-01',
      startDateTo: '2026-06-30',
    });
  });

  it('groups activities into calendar month sections from a single query', async () => {
    activitiesService.findAll.mockResolvedValue([
      createActivity(10, '2026-05-10'),
      createActivity(20, '2026-06-05'),
    ]);

    const result = await service.getReportData(
      'thirty-sixty-ninety',
      reportDataQuerySchema.parse({
        startDateFrom: '2026-05-01',
        startDateTo: '2026-06-30',
      }),
      ctx
    );

    expect(result.sections).toHaveLength(2);
    expect(
      result.sections[0]?.activities.map((activity) => activity.id)
    ).toEqual([10]);
    expect(
      result.sections[1]?.activities.map((activity) => activity.id)
    ).toEqual([20]);
  });

  it('derives a bounded future query when only start is provided', async () => {
    const window = resolveThirtySixtyNinetyQueryWindow({
      startDateFrom: '2026-05-01',
    });

    await service.getReportData(
      'thirty-sixty-ninety',
      reportDataQuerySchema.parse({
        startDateFrom: '2026-05-01',
      }),
      ctx
    );

    expect(activitiesService.findAll).toHaveBeenCalledTimes(1);
    expect(activitiesService.findAll.mock.calls[0]?.[0]).toMatchObject({
      startDateFrom: '2026-05-01',
      startDateTo: window.queryStartDateTo,
    });
  });

  it('derives a bounded past query when only end is provided', async () => {
    const window = resolveThirtySixtyNinetyQueryWindow({
      startDateTo: '2026-06-30',
    });

    await service.getReportData(
      'thirty-sixty-ninety',
      reportDataQuerySchema.parse({
        startDateTo: '2026-06-30',
      }),
      ctx
    );

    expect(activitiesService.findAll).toHaveBeenCalledTimes(1);
    expect(activitiesService.findAll.mock.calls[0]?.[0]).toMatchObject({
      startDateFrom: window.queryStartDateFrom,
      startDateTo: '2026-06-30',
    });
  });

  it('includes all activities returned by findAll in month sections', async () => {
    const retainedActivityDate = '2026-05-10';
    const secondActivityDate = '2026-05-12';
    const expectedSectionId = retainedActivityDate.slice(0, 7);

    activitiesService.findAll.mockResolvedValue([
      createActivity(10, retainedActivityDate),
      createActivity(11, secondActivityDate),
    ]);

    const result = await service.getReportData(
      'thirty-sixty-ninety',
      reportDataQuerySchema.parse({
        startDateFrom: '2026-05-01',
        startDateTo: '2026-05-31',
      }),
      ctx
    );

    const matchingSection = result.sections.find(
      (section) => section.id === expectedSectionId
    );
    expect(matchingSection).toBeDefined();
    expect(matchingSection?.activities.map((activity) => activity.id)).toEqual([
      10, 11,
    ]);
    expect(result.sections).toHaveLength(1);
  });

  it('passes array filter params through to findAll', async () => {
    await service.getReportData(
      'thirty-sixty-ninety',
      reportDataQuerySchema.parse({
        tagIds: '1,2',
        activityStatusIds: '3',
        categoryIds: '1,2',
      }),
      ctx
    );

    expect(activitiesService.findAll).toHaveBeenCalledTimes(1);
    expect(activitiesService.findAll.mock.calls[0]?.[0]).toMatchObject({
      tagIds: [1, 2],
      activityStatusIds: [3],
      categoryIds: [1, 2],
    });
  });
});

describe('ReportsService.getReportData (look-ahead)', () => {
  const activitiesService = {
    findAll: vi.fn(),
    resolveOpenableActivityIdsAmong: vi.fn().mockResolvedValue(null),
  };
  const ctx: RequestContext = {
    dataScope: { bypass: true, teamIds: [] },
    user: {
      id: 1,
      username: 'test',
      displayName: 'Test',
      email: 'test@example.com',
      roleId: 1,
      roleName: 'Viewer',
      permissions: ['look_ahead.view'],
      teamIds: [],
    },
  };
  let service: ReportsService;

  beforeEach(() => {
    activitiesService.findAll.mockReset();
    activitiesService.resolveOpenableActivityIdsAmong.mockReset();
    activitiesService.resolveOpenableActivityIdsAmong.mockResolvedValue(null);
    service = new ReportsService(
      { db: {} } as never,
      activitiesService as never,
      {} as never,
      { get: vi.fn() } as never,
      {} as never,
      {} as never
    );
    vi.spyOn(service, 'findReportByName').mockResolvedValue({
      id: 1,
      name: 'look-ahead',
      displayName: 'Look Ahead',
      sortOrder: 1,
      isActive: true,
      visibility: 'global',
      config: {
        fields: ['startDate', 'title'],
        sections: [
          {
            id: 'events',
            name: 'Events',
            order: 1,
            filter: { lookAheadSection: 'events' },
          },
        ],
      },
      description: null,
    });
    activitiesService.findAll.mockResolvedValue([]);
  });

  it('requires an assigned look ahead section for look-ahead queries', async () => {
    await service.getReportData(
      'look-ahead',
      reportDataQuerySchema.parse({}),
      ctx
    );

    expect(activitiesService.findAll).toHaveBeenCalledTimes(1);
    expect(activitiesService.findAll.mock.calls[0]?.[0]).toMatchObject({
      requireAssignedLookAheadSection: true,
    });
  });
});

describe('ReportsService public application URL', () => {
  const configService = {
    get: vi.fn(),
  };

  const service = new ReportsService(
    { db: {} } as never,
    {} as never,
    {} as never,
    configService as never,
    {} as never,
    {} as never
  );

  beforeEach(() => {
    configService.get.mockReset();
  });

  it('uses the configured public application URL without trailing slashes', () => {
    configService.get.mockImplementation((key: string) =>
      key === 'PUBLIC_APP_BASE_URL'
        ? ' https://calendar.example.gov.bc.ca/ '
        : undefined
    );

    expect(service['getPublicAppBaseUrl']()).toBe(
      'https://calendar.example.gov.bc.ca'
    );
  });

  it('fails in production when the public application URL is not configured', () => {
    configService.get.mockImplementation((key: string) =>
      key === 'NODE_ENV' ? 'production' : undefined
    );

    expect(() => service['getPublicAppBaseUrl']()).toThrow(
      /PUBLIC_APP_BASE_URL must be configured/
    );
  });
});
