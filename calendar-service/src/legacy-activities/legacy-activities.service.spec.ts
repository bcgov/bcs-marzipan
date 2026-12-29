import { BadRequestException } from '@nestjs/common';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';

import { PERMISSIONS, SYSTEM_ROLES, type AuthUser } from '@corpcal/shared';
import { legacyActivityDetailsSchema } from '@corpcal/shared/schemas';

import type { DatabaseService } from '../database/database.service';
import { LegacyActivitiesController } from './legacy-activities.controller';
import { LegacyActivitiesService } from './legacy-activities.service';

describe('LegacyActivitiesService', () => {
  it('returns legacy rows with a bounded search query and a safe default sort order', async () => {
    const mockSelect = vi.fn();
    const mockWhere = vi.fn();
    const mockLimit = vi.fn();
    const mockOffset = vi.fn();

    const mockDb = {
      select: mockSelect,
    };

    const service = new LegacyActivitiesService({
      db: mockDb,
    } as unknown as DatabaseService);

    const limitResult = {
      offset: mockOffset.mockResolvedValue([]),
    };

    const chain = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: mockWhere.mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: mockLimit.mockReturnValue(limitResult),
    };

    mockSelect.mockReturnValue(chain);

    const rows = await service.list({
      search: 'North Coast',
      status: 'archived',
      limit: 25,
      offset: 0,
    });

    expect(rows).toEqual([]);
    expect(mockSelect).toHaveBeenCalled();
    expect(mockWhere).toHaveBeenCalledOnce();
    const predicate = new PgDialect().sqlToQuery(
      mockWhere.mock.calls[0][0] as SQL
    );
    expect(predicate.sql).toContain('"activity_statuses"."name"');
    expect(predicate.sql).toContain('"legacy_activities"."display_id"');
    expect(predicate.params).toContain('archived');
    expect(predicate.params).toContain('%north coast%');
    expect(mockLimit).toHaveBeenCalledWith(25);
    expect(mockOffset).toHaveBeenCalledWith(0);
  });

  it('supports keyset pagination via beforeId without offset and allows limit up to 500', async () => {
    const mockWhere = vi.fn();
    const mockLimit = vi.fn();
    const mockOffset = vi.fn();

    const limitResult = Object.assign(Promise.resolve([]), {
      offset: mockOffset,
    });

    const chain = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: mockWhere.mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: mockLimit.mockReturnValue(limitResult),
    };

    const service = new LegacyActivitiesService({
      db: { select: vi.fn().mockReturnValue(chain) },
    } as unknown as DatabaseService);

    const rows = await service.list({
      startDate: '2025-01-01',
      limit: 500,
      beforeId: 12345,
      offset: 999,
    });

    expect(rows).toEqual([]);
    expect(mockWhere).toHaveBeenCalledOnce();
    const predicate = new PgDialect().sqlToQuery(
      mockWhere.mock.calls[0][0] as SQL
    );
    expect(predicate.sql).toContain('"legacy_activities"."id" <');
    expect(predicate.params).toContain(12345);
    expect(mockLimit).toHaveBeenCalledWith(500);
    expect(mockOffset).not.toHaveBeenCalled();
  });

  it('rejects invalid beforeId with BadRequestException', async () => {
    const service = new LegacyActivitiesService({
      db: { select: vi.fn() },
    } as unknown as DatabaseService);

    await expect(service.list({ beforeId: 'abc' })).rejects.toThrow(
      BadRequestException
    );
    await expect(service.list({ beforeId: 0 })).rejects.toThrow(
      BadRequestException
    );
  });

  it('forwards beforeId from controller to service', async () => {
    const service = { list: vi.fn().mockResolvedValue([]) };
    const controller = new LegacyActivitiesController(
      service as unknown as LegacyActivitiesService
    );

    await controller.list({
      startDate: '2025-01-01',
      limit: 500,
      beforeId: 42,
    });

    expect(service.list).toHaveBeenCalledWith({
      search: undefined,
      status: undefined,
      startDate: '2025-01-01',
      endDate: undefined,
      limit: 500,
      offset: 0,
      beforeId: 42,
    });
  });

  it('returns only the selected Comms fields for legacy list rows', async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      offset: vi.fn().mockResolvedValue([
        {
          id: 1,
          rawCommsMaterials: ['News release', null],
          rawTranslations: 'French',
          rawCommsContactName: '  Jane Smith  ',
        },
      ]),
    };
    const select = vi.fn().mockReturnValue(chain);
    const service = new LegacyActivitiesService({
      db: { select },
    } as unknown as DatabaseService);

    expect(await service.list()).toEqual([
      {
        id: 1,
        commsMaterials: ['News release'],
        translations: ['French'],
        commsContactName: 'Jane Smith',
        categories: [],
        tags: [],
        createdDateTime: null,
        importedAt: null,
      },
    ]);
    expect(select.mock.calls[0][0]).not.toHaveProperty('rawRecord');
  });

  it('returns categories and tags from raw_record JSON projections on list rows', async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      offset: vi.fn().mockResolvedValue([
        {
          id: 1,
          rawCommsMaterials: null,
          rawTranslations: null,
          rawCommsContactName: null,
          rawCategory: ['Announcement', 'Community'],
          rawCategories: ['Ignored'],
          rawTags: ['North Coast', null, 3],
        },
        {
          id: 2,
          rawCommsMaterials: null,
          rawTranslations: null,
          rawCommsContactName: null,
          rawCategory: null,
          rawCategories: 'Event',
          rawTags: 'SingleTag',
        },
      ]),
    };
    const select = vi.fn().mockReturnValue(chain);
    const service = new LegacyActivitiesService({
      db: { select },
    } as unknown as DatabaseService);

    expect(await service.list()).toEqual([
      {
        id: 1,
        commsMaterials: [],
        translations: [],
        commsContactName: null,
        categories: ['Announcement', 'Community'],
        tags: ['North Coast'],
        createdDateTime: null,
        importedAt: null,
      },
      {
        id: 2,
        commsMaterials: [],
        translations: [],
        commsContactName: null,
        categories: ['Event'],
        tags: ['SingleTag'],
        createdDateTime: null,
        importedAt: null,
      },
    ]);
  });

  it('projects only Overview fields and restricts notes', async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([
        {
          id: 1,
          lookAheadStatus: 'changed',
          locationName: 'Prince Rupert',
          rawRecord: {
            category: ['Announcement', 'Event'],
            confidential: true,
            issue: false,
            tags: ['Health', 'Community'],
            significance: 'Important',
            notes: 'Restricted notes',
            executiveSummary: 'Historical executive summary',
            lookAheadSection: 'Events',
            dateStatus: 'Confirmed',
            lastUpdatedDateTime: '2024-01-02T17:00:00.000Z',
            schedulingNotes: 'Scheduling is subject to approval.',
            StartDateTime: '2022-01-03 15:50:00.000',
            EndDateTime: '2022-01-03 17:30:00.000',
            commsMaterials: ['News release', 'Social media'],
            NewsReleaseDateTime: '2022-01-03 15:50:00.000',
            newsReleaseOrigin: 'Ministry',
            newsReleaseDistribution: 'Province-wide',
            translations: ['French', 'Punjabi'],
            commsContactName: 'Jane Smith',
            premierStatus: 'Requested',
            governmentRepresentatives: ['Minister One', 'Minister Two'],
            eventPlanners: ['Planner One'],
            venueCity: 'Community Hall, Prince Rupert',
            'Lead Team': 'Regional Operations',
            'Shared With': 'Team One, Team Two',
            unrelatedSecret: 'Do not expose',
          },
        },
      ]),
    };
    const db = { db: { select: vi.fn().mockReturnValue(chain) } };
    const service = new LegacyActivitiesService(
      db as unknown as DatabaseService
    );

    const restricted = await service.getById(1);
    expect(restricted).toEqual({
      id: 1,
      createdDateTime: null,
      importedAt: null,
      lastUpdatedDateTime: '2024-01-02T17:00:00.000Z',
      lookAheadStatus: null,
      startDate: '2022-01-03',
      endDate: '2022-01-03',
      locationName: 'Prince Rupert',
      commsMaterials: ['News release', 'Social media'],
      translations: ['French', 'Punjabi'],
      commsContactName: 'Jane Smith',
      categories: ['Announcement', 'Event'],
      tags: ['Health', 'Community'],
      overview: {
        category: ['Announcement', 'Event'],
        confidential: true,
        issue: false,
        tags: ['Health', 'Community'],
        significance: 'Important',
      },
      schedule: {
        schedulingNotes: 'Scheduling is subject to approval.',
        startTime: '15:50',
        endTime: '17:30',
        dateStatus: 'Confirmed',
      },
      comms: {
        materials: ['News release', 'Social media'],
        newsReleaseDateTime: { date: '2022-01-03', time: '15:50' },
        newsReleaseOrigin: 'Ministry',
        newsReleaseDistribution: 'Province-wide',
        translations: ['French', 'Punjabi'],
      },
      event: {
        premierStatus: 'Requested',
        governmentRepresentatives: ['Minister One', 'Minister Two'],
        eventPlanners: ['Planner One'],
        venueCity: 'Community Hall, Prince Rupert',
      },
      sharing: {
        leadTeam: 'Regional Operations',
        sharedWith: ['Team One, Team Two'],
      },
    });
    expect(await service.getById(1, true)).toEqual({
      ...restricted,
      overview: { ...restricted!.overview, notes: 'Restricted notes' },
    });
    expect(await service.getById(1, false, true)).toEqual({
      ...restricted,
      lookAheadStatus: 'changed',
      lookAhead: {
        executiveSummary: 'Historical executive summary',
        section: 'Events',
      },
    });
  });

  it('handles common raw field names and ignores malformed optional values', async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([
        {
          id: 2,
          locationName: 'Burnaby',
          rawRecord: {
            categories: 'Event',
            is_confidential: false,
            isIssue: true,
            tags: ['Health', null, 2],
            significance: { text: 'Not a text value' },
            notes: null,
            executive_summary: { text: 'Not a text value' },
            HqSection: 3,
            scheduling_notes: { text: 'Not a text value' },
            StartDateTime: '2022-01-03',
            EndDateTime: '2022-01-03T17:30:00Z',
            commsMaterials: 'News release',
            NewsReleaseDateTime: '2022-01-03T17:30:00Z',
            newsReleaseOrigin: 123,
            newsReleaseDistribution: null,
            translations: ['French', null, 2],
            premierStatus: 123,
            governmentRepresentatives: ['Minister', null, 2],
            eventPlanners: 'Planner',
            venueCity: null,
            sharedWith: ['Team One', null, 2, 'Team Two'],
          },
        },
      ]),
    };
    const db = { db: { select: vi.fn().mockReturnValue(chain) } };
    const service = new LegacyActivitiesService(
      db as unknown as DatabaseService
    );

    expect(await service.getById(2, true)).toEqual({
      id: 2,
      createdDateTime: null,
      importedAt: null,
      lastUpdatedDateTime: null,
      lookAheadStatus: null,
      startDate: undefined,
      endDate: '2022-01-03',
      locationName: 'Burnaby',
      commsMaterials: ['News release'],
      translations: ['French'],
      commsContactName: null,
      categories: ['Event'],
      tags: ['Health'],
      overview: {
        category: ['Event'],
        confidential: false,
        issue: true,
        tags: ['Health'],
        significance: null,
        notes: null,
      },
      schedule: {
        schedulingNotes: null,
        startTime: null,
        endTime: '10:30',
        dateStatus: null,
      },
      comms: {
        materials: ['News release'],
        newsReleaseDateTime: { date: '2022-01-03', time: '10:30' },
        newsReleaseOrigin: null,
        newsReleaseDistribution: null,
        translations: ['French'],
      },
      event: {
        premierStatus: null,
        governmentRepresentatives: ['Minister'],
        eventPlanners: ['Planner'],
        venueCity: 'Burnaby',
      },
      sharing: { leadTeam: null, sharedWith: ['Team One', 'Team Two'] },
    });
    expect(await service.getById(2, false, true)).toMatchObject({
      lookAhead: { executiveSummary: null, section: 'news' },
    });
  });

  it.each([
    ['2022-01-03 15:50:00.000', '15:50'],
    ['2022-07-03 15:50:00.000', '15:50'],
    ['2022-01-03 00:00:00.000', '00:00'],
    ['2022-01-03', null],
    ['2022-02-30 15:50:00.000', null],
    ['2022-01-03 25:00:00.000', null],
    ['2022-01-03 15:50:60.000', null],
    ['2022-01-03T15:50:00Z', '08:50'],
    [null, null],
  ])('reads legacy datetime %s', async (value, expected) => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi
        .fn()
        .mockResolvedValue([
          { rawRecord: { StartDateTime: value, EndDateTime: value } },
        ]),
    };
    const service = new LegacyActivitiesService({
      db: { select: vi.fn().mockReturnValue(chain) },
    } as unknown as DatabaseService);

    expect((await service.getById(1))?.schedule).toEqual({
      schedulingNotes: null,
      startTime: expected,
      endTime: expected,
      dateStatus: null,
    });
  });

  it('returns a serialized details response matching the shared contract', async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([
        {
          id: 1,
          displayId: 'LEG-1001',
          title: 'Historical activity',
          summary: null,
          startDate: '2022-01-03',
          endDate: null,
          activityStatusId: 8,
          activityStatus: 'Archived',
          lookAheadStatus: 'changed',
          leadOrgName: null,
          ministryName: null,
          locationName: null,
          createdDateTime: null,
          importedAt: new Date('2026-01-01T00:00:00.000Z'),
          rawRecord: { notes: 'Restricted', executiveSummary: 'Summary' },
        },
      ]),
    };
    const service = new LegacyActivitiesService({
      db: { select: vi.fn().mockReturnValue(chain) },
    } as unknown as DatabaseService);

    for (const canViewRestricted of [false, true]) {
      const result = await service.getById(
        1,
        canViewRestricted,
        canViewRestricted
      );
      const serialized: unknown = JSON.parse(JSON.stringify(result));
      expect(legacyActivityDetailsSchema.safeParse(serialized).success).toBe(
        true
      );
    }
  });

  it('keeps dates aligned when timezone conversion crosses midnight', async () => {
    const chain = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([
        {
          startDate: '2022-01-03',
          endDate: '2022-01-03',
          rawRecord: {
            StartDateTime: '2022-01-03T02:30:00Z',
            EndDateTime: '2022-01-03T03:30:00+01:00',
            NewsReleaseDateTime: '2022-01-03T02:30:00Z',
          },
        },
      ]),
    };
    const service = new LegacyActivitiesService({
      db: { select: vi.fn().mockReturnValue(chain) },
    } as unknown as DatabaseService);

    expect(await service.getById(1)).toMatchObject({
      startDate: '2022-01-02',
      endDate: '2022-01-02',
      schedule: { startTime: '19:30', endTime: '19:30' },
      comms: { newsReleaseDateTime: { date: '2022-01-02', time: '19:30' } },
    });
  });

  it('passes notes access from the authenticated user to the details service', async () => {
    const service = { getById: vi.fn().mockResolvedValue({ id: 1 }) };
    const controller = new LegacyActivitiesController(
      service as unknown as LegacyActivitiesService
    );
    const user: AuthUser = {
      id: 1,
      username: 'viewer',
      displayName: 'Viewer',
      email: 'viewer@example.com',
      roleId: 1,
      roleName: 'User',
      permissions: [PERMISSIONS.ACTIVITIES.VIEW],
      teamIds: [],
    };

    await controller.getById(1, user);
    expect(service.getById).toHaveBeenLastCalledWith(1, false, false);
    await controller.getById(1, {
      ...user,
      permissions: [...user.permissions, PERMISSIONS.ACTIVITIES.NOTES_VIEW],
    });
    expect(service.getById).toHaveBeenLastCalledWith(1, true, false);
    await controller.getById(1, {
      ...user,
      permissions: [
        ...user.permissions,
        PERMISSIONS.ACTIVITIES.LOOK_AHEAD_VIEW,
      ],
    });
    expect(service.getById).toHaveBeenLastCalledWith(1, false, true);
    await controller.getById(1, { ...user, roleName: SYSTEM_ROLES.ADMIN });
    expect(service.getById).toHaveBeenLastCalledWith(1, true, true);
    await controller.getById(1, undefined);
    expect(service.getById).toHaveBeenLastCalledWith(1, false, false);
  });
});
