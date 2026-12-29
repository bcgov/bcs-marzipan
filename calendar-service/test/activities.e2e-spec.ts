/**
 * Activities API integration tests.
 *
 * These tests run the full Nest app in-process and exercise the HTTP layer
 * (controllers, filters, pipes, services, database) via supertest. They are
 * integration tests, not strict e2e (no deployed service or real network).
 * The "e2e" naming follows Nest convention for full request/response tests.
 */
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import type { TeamDetail } from '@corpcal/shared/api/types';
import type { CreateActivityRequest } from '@corpcal/shared/schemas';

import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import {
  createAuthRequest,
  createMockActivityRequest,
  createMockUpdateRequest,
  e2eLogin,
} from './test-helpers';

/** Seeded e2e login user thomas.garcia (id 18) is on lead team 2 (CCHQ). */
const E2E_LEAD_TEAM_ID = 2;
const E2E_LOGIN_USER_ID = 18;

type ActivityListGetItem = {
  id: number;
  activityStatus?: string;
  title?: string;
};

function activityListItemsFromGetBody(body: {
  data?: unknown;
}): ActivityListGetItem[] {
  const data = body.data;
  if (
    data != null &&
    typeof data === 'object' &&
    'items' in data &&
    Array.isArray(data.items)
  ) {
    return (data as { items: ActivityListGetItem[] }).items;
  }
  if (Array.isArray(data)) {
    return data as ActivityListGetItem[];
  }
  return [];
}

/** Activity create payload valid for thomas.garcia against seeded DB. */
function createE2eActivityRequest(
  overrides?: Partial<CreateActivityRequest>
): CreateActivityRequest {
  return createMockActivityRequest({
    leadTeamId: E2E_LEAD_TEAM_ID,
    commsContacts: [{ userId: E2E_LOGIN_USER_ID, isLead: true }],
    ...overrides,
  });
}

/** Rich create payload covering junction tables exercised by hard delete. */
function createFullyPopulatedE2eActivityRequest(
  overrides?: Partial<CreateActivityRequest>
): CreateActivityRequest {
  return createE2eActivityRequest({
    title: 'E2E Hard Delete Full Relations',
    categoryIds: [1],
    tagIds: [1],
    commsMaterialIds: [1],
    translationLanguageIds: [1],
    eventPlanners: [
      { eventPlannerId: 1, isLead: true },
      { eventPlannerName: 'External venue coordinator', isLead: false },
    ],
    representatives: [{ representativeName: 'E2E Representative' }],
    venueAddress: {
      venueName: 'E2E Integration Venue',
      addressLine1: '123 Test Street',
      city: 'Victoria',
      provinceOrState: 'BC',
      country: 'Canada',
    },
    ...overrides,
  });
}

/** UUID v4 pattern per RFC 4122 */
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function expectProblemDetails(
  res: {
    status: number;
    headers: Record<string, string>;
    body: Record<string, unknown>;
  },
  status: number
): void {
  expect(res.status).toBe(status);
  expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
  expect(res.body).toMatchObject({
    type: expect.any(String),
    title: expect.any(String),
    status,
    detail: expect.any(String),
    instance: expect.any(String),
    correlationId: expect.any(String),
    timestamp: expect.any(String),
  });
  const correlationId = res.headers['x-correlation-id'];
  if (correlationId) {
    expect(correlationId).toMatch(UUID_V4_REGEX);
  }
}

function expectValidationErrors(res: {
  body: { errors?: Array<{ path?: string; message?: string }> };
}): void {
  expect(Array.isArray(res.body.errors)).toBe(true);
  expect(res.body.errors!.length).toBeGreaterThan(0);
  res.body.errors!.forEach((err) => {
    expect(err).toHaveProperty('path');
    expect(err).toHaveProperty('message');
  });
}

describe('ActivitiesController (API integration)', () => {
  let app: INestApplication;
  let accessToken: string;
  let createdActivityId: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    accessToken = await e2eLogin(app);

    // Prefer an activity that can be PATCHed (not delete_requested / deleted)
    const listRes = await createAuthRequest(app, accessToken)
      .get('/activities')
      .expect(200);
    const data = activityListItemsFromGetBody(listRes.body);
    if (data.length > 0) {
      const patchable = data.find(
        (a) =>
          a.activityStatus !== 'Delete requested' &&
          a.activityStatus !== 'Deleted'
      );
      if (patchable?.id != null) {
        createdActivityId = patchable.id;
      } else if (data[0]?.id != null) {
        createdActivityId = data[0].id;
      }
    }
  });

  afterAll(async () => {
    await app.close();
  });

  describe('/activities (POST)', () => {
    it('should create a new activity', async () => {
      const createActivityDto = createE2eActivityRequest({
        title: 'Integration Test Activity',
        summary: 'This is a test activity created via API integration tests',
      });

      const res = await createAuthRequest(app, accessToken)
        .post('/activities')
        .send(createActivityDto)
        .expect(201);

      expect(res.body).toHaveProperty('success', true);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data).toHaveProperty('title', createActivityDto.title);
      expect(res.body.data).toHaveProperty(
        'summary',
        createActivityDto.summary
      );
      createdActivityId = res.body.data.id;
    });

    it('should return 400 for invalid activity data', () => {
      const invalidDto = {
        // Missing required fields
        summary: 'Invalid activity',
      };

      return createAuthRequest(app, accessToken)
        .post('/activities')
        .send(invalidDto)
        .expect(400)
        .expect((res) => {
          expectProblemDetails(res, 400);
          expectValidationErrors(res);
          expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
        });
    });
  });

  describe('/activities (GET)', () => {
    it('should return all activities', () => {
      return createAuthRequest(app, accessToken)
        .get('/activities')
        .query({ page: 1, limit: 20 })
        .expect(200)
        .expect((res) => {
          expect(res.body).toHaveProperty('success', true);
          expect(res.body.data).toMatchObject({
            items: expect.any(Array),
            totalItems: expect.any(Number),
            page: 1,
            limit: 20,
          });
          expect(res.body.data.items.length).toBeGreaterThan(0);
        });
    });

    it('should filter activities by title', () => {
      return createAuthRequest(app, accessToken)
        .get('/activities')
        .query({ title: 'Integration Test', page: 1, limit: 50 })
        .expect(200)
        .expect((res) => {
          expect(res.body).toHaveProperty('success', true);
          const items = activityListItemsFromGetBody(res.body);
          expect(items.length).toBeGreaterThan(0);
          items.forEach((activity) => {
            expect(activity.title?.toLowerCase()).toContain('integration test');
          });
        });
    });

    it('should filter activities by date range', () => {
      return createAuthRequest(app, accessToken)
        .get('/activities')
        .query({
          startDateFrom: '2025-01-01',
          startDateTo: '2025-12-31',
          page: 1,
          limit: 20,
        })
        .expect(200)
        .expect((res) => {
          expect(res.body).toHaveProperty('success', true);
          expect(Array.isArray(activityListItemsFromGetBody(res.body))).toBe(
            true
          );
        });
    });

    it('accepts includeLegacy on paginated list', () => {
      return createAuthRequest(app, accessToken)
        .get('/activities')
        .query({
          includeLegacy: 'true',
          startDateFrom: '2000-01-01',
          startDateTo: '2030-12-31',
          page: 1,
          limit: 5,
          sortKey: 'startDate',
          sortDirection: 'asc',
        })
        .expect(200)
        .expect((res) => {
          expect(res.body.data).toMatchObject({
            items: expect.any(Array),
            totalItems: expect.any(Number),
            page: 1,
            limit: 5,
          });
        });
    });

    it('filters list by committed search keyword (tag match)', async () => {
      const uniqueTitle = 'E2E List Search Tag Only Title';
      const createRes = await createAuthRequest(app, accessToken)
        .post('/activities')
        .send(
          createE2eActivityRequest({
            title: uniqueTitle,
            summary: 'Summary without the tag token in narrative fields.',
            tagIds: [1],
          })
        )
        .expect(201);
      const activityId = createRes.body.data.id as number;

      const searchRes = await createAuthRequest(app, accessToken)
        .get('/activities')
        .query({
          search: 'HQ-EV',
          page: 1,
          limit: 50,
        })
        .expect(200);

      const items = activityListItemsFromGetBody(searchRes.body);
      expect(items.some((row) => row.id === activityId)).toBe(true);
      expect(
        (searchRes.body.data as { totalItems: number }).totalItems
      ).toBeGreaterThan(0);
    });

    it('sorts list by activityId descending', () => {
      return createAuthRequest(app, accessToken)
        .get('/activities')
        .query({
          page: 1,
          limit: 10,
          sortKey: 'activityId',
          sortDirection: 'desc',
        })
        .expect(200)
        .expect((res) => {
          const items = activityListItemsFromGetBody(res.body);
          expect(items.length).toBeGreaterThan(1);
          for (let i = 1; i < items.length; i += 1) {
            expect(items[i - 1].id).toBeGreaterThanOrEqual(items[i].id);
          }
        });
    });

    it('returns terminal search probe payload for keyword search', () => {
      return createAuthRequest(app, accessToken)
        .get('/activities/terminal-search-probe')
        .query({
          search: 'Integration Test',
          startDateFrom: '2000-01-01',
          startDateTo: '2030-12-31',
        })
        .expect(200)
        .expect((res) => {
          expect(res.body).toMatchObject({ success: true });
          expect(res.body.data).toMatchObject({
            terminalMatchCount: expect.any(Number),
            capped: expect.any(Boolean),
            matches: expect.any(Array),
            legacyMatches: expect.any(Array),
          });
        });
    });
  });

  describe('/activities/:id (GET)', () => {
    it('should return a specific activity by ID', () => {
      return createAuthRequest(app, accessToken)
        .get(`/activities/${createdActivityId}`)
        .expect(200)
        .expect((res) => {
          expect(res.body).toHaveProperty('success', true);
          expect(res.body).toHaveProperty('data');
          expect(res.body.data).toHaveProperty('id', createdActivityId);
          expect(res.body.data).toHaveProperty('title');
        });
    });

    it('should return 404 for non-existent activity', () => {
      return createAuthRequest(app, accessToken)
        .get('/activities/999999')
        .expect(404)
        .expect((res) => {
          expectProblemDetails(res, 404);
          expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
        });
    });

    it('should return 400 for invalid ID format', () => {
      return createAuthRequest(app, accessToken)
        .get('/activities/invalid-id')
        .expect(400)
        .expect((res) => {
          expectProblemDetails(res, 400);
          expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
        });
    });
  });

  describe('/activities/:id (PATCH)', () => {
    it('should update an activity', async () => {
      const acquireRes = await createAuthRequest(app, accessToken)
        .post('/locks')
        .send({
          entityType: 'activity',
          entityId: createdActivityId,
        })
        .expect(201);
      const lockId = acquireRes.body.id as number;

      const updateDto = createMockUpdateRequest({
        title: 'Updated Integration Test Activity',
        summary: 'This activity has been updated via API integration tests',
      });

      try {
        await createAuthRequest(app, accessToken)
          .patch(`/activities/${createdActivityId}`)
          .send(updateDto)
          .expect(200)
          .expect((res) => {
            expect(res.body).toHaveProperty('success', true);
            expect(res.body).toHaveProperty('data');
            expect(res.body.data).toHaveProperty('id', createdActivityId);
            expect(res.body.data).toHaveProperty('title', updateDto.title);
            expect(res.body.data).toHaveProperty('summary', updateDto.summary);
          });
      } finally {
        await createAuthRequest(app, accessToken)
          .delete(`/locks/${lockId}`)
          .expect(204);
      }
    });

    it('should return 404 when updating non-existent activity', () => {
      const updateDto = createMockUpdateRequest({
        title: 'Updated Title',
      });

      return createAuthRequest(app, accessToken)
        .patch('/activities/999999')
        .send(updateDto)
        .expect(404)
        .expect((res) => {
          expectProblemDetails(res, 404);
          expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
        });
    });

    it('should return 400 for invalid update data', () => {
      const invalidDto = {
        isAllDay: 'not-a-boolean', // Should be boolean
      };

      return createAuthRequest(app, accessToken)
        .patch(`/activities/${createdActivityId}`)
        .send(invalidDto)
        .expect(400)
        .expect((res) => {
          expectProblemDetails(res, 400);
          expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
          if (Array.isArray(res.body.errors) && res.body.errors.length > 0) {
            expectValidationErrors(res);
          }
        });
    });
  });

  describe('/activities/:id (DELETE)', () => {
    let hardDeleteTargetId: number;

    beforeAll(async () => {
      const res = await createAuthRequest(app, accessToken)
        .post('/activities')
        .send(
          createE2eActivityRequest({
            title: 'E2E Hard Delete Target',
          })
        )
        .expect(201);
      hardDeleteTargetId = res.body.data.id;
    });

    it('should delete an activity', async () => {
      const res = await createAuthRequest(app, accessToken)
        .delete(`/activities/${hardDeleteTargetId}`)
        .send({ reason: 'E2E hard delete cleanup' })
        .expect(200);

      expect(res.body).toHaveProperty('message');
      expect(res.body.message).toContain('deleted');
      expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
    });

    it('should return 404 when deleting non-existent activity', () => {
      return createAuthRequest(app, accessToken)
        .delete('/activities/999999')
        .expect(404)
        .expect((res) => {
          expectProblemDetails(res, 404);
          expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
        });
    });

    it('should return 404 when fetching deleted activity', () => {
      return createAuthRequest(app, accessToken)
        .get(`/activities/${hardDeleteTargetId}`)
        .expect(404)
        .expect((res) => {
          expectProblemDetails(res, 404);
          expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
        });
    });
  });

  describe('/activities/:id (DELETE) with full relations', () => {
    it('should hard delete an activity with event planners, flags, favourites, and edit lock', async () => {
      const meRes = await createAuthRequest(app, accessToken)
        .get('/auth/me')
        .expect(200);
      const myTeamIds =
        (meRes.body?.data?.teamIds as number[] | undefined) ?? [];
      expect(myTeamIds.length).toBeGreaterThan(0);
      const flagTeamId = myTeamIds[0];

      const teamRes = await createAuthRequest(app, accessToken)
        .get(`/teams/${flagTeamId}`)
        .expect(200);
      const team = teamRes.body.data as TeamDetail;
      expect(team.members.length).toBeGreaterThan(0);
      const assigneeIds = [...new Set(team.members.map((m) => m.userId))].slice(
        0,
        2
      );

      const createRes = await createAuthRequest(app, accessToken)
        .post('/activities')
        .send(createFullyPopulatedE2eActivityRequest())
        .expect(201);
      const activityId = createRes.body.data.id as number;

      await createAuthRequest(app, accessToken)
        .put(`/activities/${activityId}/flags`)
        .send({ teamId: flagTeamId, assigneeIds })
        .expect(200);

      await createAuthRequest(app, accessToken)
        .post(`/activity-favourites/${activityId}`)
        .expect(201);

      await createAuthRequest(app, accessToken)
        .post('/locks')
        .send({ entityType: 'activity', entityId: activityId })
        .expect(201);

      const detailRes = await createAuthRequest(app, accessToken)
        .get(`/activities/${activityId}`)
        .expect(200);
      const activity = detailRes.body.data as {
        eventPlannerDetails?: unknown[];
        eventPlanners?: string[];
        flags?: unknown[];
        venueAddress?: { venueName?: string | null };
      };
      expect(
        (activity.eventPlannerDetails?.length ?? 0) +
          (activity.eventPlanners?.length ?? 0)
      ).toBeGreaterThanOrEqual(2);
      expect(activity.flags?.length ?? 0).toBeGreaterThanOrEqual(1);
      expect(activity.venueAddress?.venueName).toBe('E2E Integration Venue');

      const favouritesBefore = await createAuthRequest(app, accessToken)
        .get('/activity-favourites')
        .expect(200);
      expect(favouritesBefore.body.data.activityIds).toContain(activityId);

      const lockBefore = await createAuthRequest(app, accessToken)
        .get(`/locks/activity/${activityId}`)
        .expect(200);
      expect(lockBefore.body.locked).toBe(true);

      const deleteRes = await createAuthRequest(app, accessToken)
        .delete(`/activities/${activityId}`)
        .send({ reason: 'E2E hard delete with full related rows' })
        .expect(200);
      expect(deleteRes.body.message).toContain('deleted');

      await createAuthRequest(app, accessToken)
        .get(`/activities/${activityId}`)
        .expect(404);

      const favouritesAfter = await createAuthRequest(app, accessToken)
        .get('/activity-favourites')
        .expect(200);
      expect(favouritesAfter.body.data.activityIds).not.toContain(activityId);

      const lockAfter = await createAuthRequest(app, accessToken)
        .get(`/locks/activity/${activityId}`)
        .expect(200);
      expect(lockAfter.body.locked).toBe(false);
    });
  });

  describe('/activities/:id/flags and /activities/:id/flag/*', () => {
    let flagTargetId: number;
    let flagTeamId: number;
    let assigneeIds: number[] = [];

    beforeAll(async () => {
      const meRes = await createAuthRequest(app, accessToken)
        .get('/auth/me')
        .expect(200);
      const myTeamIds =
        (meRes.body?.data?.teamIds as number[] | undefined) ?? [];
      expect(myTeamIds.length).toBeGreaterThan(0);
      flagTeamId = myTeamIds[0]!;

      const teamRes = await createAuthRequest(app, accessToken)
        .get(`/teams/${flagTeamId}`)
        .expect(200);
      const team = teamRes.body.data as TeamDetail;
      expect(team.members.length).toBeGreaterThan(0);
      assigneeIds = [...new Set(team.members.map((m) => m.userId))].slice(0, 2);

      const createRes = await createAuthRequest(app, accessToken)
        .post('/activities')
        .send(
          createMockActivityRequest({
            title: 'E2E Flags Multi Assignee',
            leadTeamId: flagTeamId,
            commsContacts: [{ userId: assigneeIds[0], isLead: true }],
          })
        )
        .expect(201);
      flagTargetId = createRes.body.data.id;
    });

    it('should sync assignees and return delta metadata', async () => {
      const syncRes = await createAuthRequest(app, accessToken)
        .put(`/activities/${flagTargetId}/flags`)
        .send({ teamId: flagTeamId, assigneeIds })
        .expect(200);

      expect(syncRes.body).toHaveProperty('success', true);
      expect(Array.isArray(syncRes.body.data.addedAssigneeIds)).toBe(true);
      expect(syncRes.body.data.addedAssigneeIds).toEqual(
        expect.arrayContaining(assigneeIds)
      );
      expect(syncRes.body.data.addedAssigneeIds).toHaveLength(
        assigneeIds.length
      );
      expect(syncRes.body.data.removedAssigneeIds).toEqual([]);

      const getRes = await createAuthRequest(app, accessToken)
        .get(`/activities/${flagTargetId}`)
        .expect(200);
      const currentTeamAssignees = (getRes.body.data.flags ?? [])
        .filter((f: any) => f.teamId === flagTeamId)
        .map((f: any) => f.assigneeId);

      expect(currentTeamAssignees).toEqual(expect.arrayContaining(assigneeIds));
      expect(currentTeamAssignees).toHaveLength(assigneeIds.length);
    });

    it('should remove a single assignee via targeted delete route', async () => {
      const assigneeIdToRemove = assigneeIds[0];

      const deleteRes = await createAuthRequest(app, accessToken)
        .delete(
          `/activities/${flagTargetId}/flag/${flagTeamId}/${assigneeIdToRemove}`
        )
        .expect(200);
      expect(deleteRes.body).toHaveProperty('success', true);

      const getRes = await createAuthRequest(app, accessToken)
        .get(`/activities/${flagTargetId}`)
        .expect(200);
      const currentTeamAssignees = (getRes.body.data.flags ?? [])
        .filter((f: any) => f.teamId === flagTeamId)
        .map((f: any) => f.assigneeId);

      expect(currentTeamAssignees).not.toContain(assigneeIdToRemove);
      expect(currentTeamAssignees.length).toBe(
        Math.max(assigneeIds.length - 1, 0)
      );
    });

    it('should remove all assignees for a team', async () => {
      const deleteRes = await createAuthRequest(app, accessToken)
        .delete(`/activities/${flagTargetId}/flag/${flagTeamId}`)
        .expect(200);
      expect(deleteRes.body).toHaveProperty('success', true);

      const getRes = await createAuthRequest(app, accessToken)
        .get(`/activities/${flagTargetId}`)
        .expect(200);
      const currentTeamAssignees = (getRes.body.data.flags ?? []).filter(
        (f: any) => f.teamId === flagTeamId
      );
      expect(currentTeamAssignees).toHaveLength(0);
    });
  });

  describe('/activities/:id/soft-delete (DELETE)', () => {
    let softDeleteTargetId: number;

    beforeAll(async () => {
      const res = await createAuthRequest(app, accessToken)
        .post('/activities')
        .send(createE2eActivityRequest({ title: 'E2E Soft Delete Target' }))
        .expect(201);
      softDeleteTargetId = res.body.data.id;
    });

    it('should soft delete an activity', async () => {
      const res = await createAuthRequest(app, accessToken)
        .delete(`/activities/${softDeleteTargetId}/soft-delete`)
        .send({ reason: 'No longer relevant for the calendar' })
        .expect(200);

      expect(res.body).toHaveProperty('success', true);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id', softDeleteTargetId);
      expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
    });

    it('should return 404 when soft deleting a non-existent activity', () => {
      return createAuthRequest(app, accessToken)
        .delete('/activities/999999/soft-delete')
        .send({ reason: 'No longer relevant for the calendar' })
        .expect(404)
        .expect((res) => {
          expectProblemDetails(res, 404);
          expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
        });
    });

    it('should return 400 when reason is missing', () => {
      return createAuthRequest(app, accessToken)
        .delete(`/activities/${createdActivityId}/soft-delete`)
        .send({})
        .expect(400)
        .expect((res) => {
          expectProblemDetails(res, 400);
        });
    });

    it('should return 400 when reason is too short', () => {
      return createAuthRequest(app, accessToken)
        .delete(`/activities/${createdActivityId}/soft-delete`)
        .send({ reason: 'Too short' })
        .expect(400)
        .expect((res) => {
          expectProblemDetails(res, 400);
        });
    });
  });

  describe('/activities/:id/request-delete (POST)', () => {
    let requestDeleteTargetId: number;
    let alreadyRequestedId: number;

    beforeAll(async () => {
      const [res1, res2] = await Promise.all([
        createAuthRequest(app, accessToken)
          .post('/activities')
          .send(
            createE2eActivityRequest({
              title: 'E2E Request Delete Target',
            })
          )
          .expect(201),
        createAuthRequest(app, accessToken)
          .post('/activities')
          .send(
            createE2eActivityRequest({
              title: 'E2E Already Requested',
            })
          )
          .expect(201),
      ]);
      requestDeleteTargetId = res1.body.data.id;
      alreadyRequestedId = res2.body.data.id;

      // Pre-set the conflict activity to delete_requested
      await createAuthRequest(app, accessToken)
        .post(`/activities/${alreadyRequestedId}/request-delete`)
        .send({ reason: 'Setting up conflict test state for e2e' })
        .expect(201);
    });

    it('should request delete on an activity', async () => {
      const res = await createAuthRequest(app, accessToken)
        .post(`/activities/${requestDeleteTargetId}/request-delete`)
        .send({ reason: 'This activity duplicates another one' })
        .expect(201);

      expect(res.body).toHaveProperty('success', true);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id', requestDeleteTargetId);
      expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
    });

    it('should return 409 when activity is already delete_requested', () => {
      return createAuthRequest(app, accessToken)
        .post(`/activities/${alreadyRequestedId}/request-delete`)
        .send({ reason: 'This activity duplicates another one' })
        .expect(409)
        .expect((res) => {
          expectProblemDetails(res, 409);
        });
    });

    it('should return 400 when reason is missing', () => {
      return createAuthRequest(app, accessToken)
        .post(`/activities/${createdActivityId}/request-delete`)
        .send({})
        .expect(400)
        .expect((res) => {
          expectProblemDetails(res, 400);
        });
    });
  });

  describe('/activities/:id/restore (POST)', () => {
    let restoreFromRequestedId: number;
    let restoreFromDeletedId: number;

    beforeAll(async () => {
      const [res1, res2] = await Promise.all([
        createAuthRequest(app, accessToken)
          .post('/activities')
          .send(
            createE2eActivityRequest({
              title: 'E2E Restore From Requested',
            })
          )
          .expect(201),
        createAuthRequest(app, accessToken)
          .post('/activities')
          .send(createE2eActivityRequest({ title: 'E2E Restore From Deleted' }))
          .expect(201),
      ]);
      restoreFromRequestedId = res1.body.data.id;
      restoreFromDeletedId = res2.body.data.id;

      // Set up delete_requested state for first activity
      await createAuthRequest(app, accessToken)
        .post(`/activities/${restoreFromRequestedId}/request-delete`)
        .send({ reason: 'Setting up restore test state from requested' })
        .expect(201);

      // Set up deleted state for second activity via soft-delete
      await createAuthRequest(app, accessToken)
        .delete(`/activities/${restoreFromDeletedId}/soft-delete`)
        .send({ reason: 'Setting up restore test state from deleted' })
        .expect(200);
    });

    it('should restore an activity from delete_requested status', async () => {
      const res = await createAuthRequest(app, accessToken)
        .post(`/activities/${restoreFromRequestedId}/restore`)
        .send({ note: 'Restoring after further review' })
        .expect(201);

      expect(res.body).toHaveProperty('success', true);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id', restoreFromRequestedId);
      expect(res.headers['x-correlation-id']).toMatch(UUID_V4_REGEX);
    });

    it('should restore an activity from deleted status', async () => {
      const res = await createAuthRequest(app, accessToken)
        .post(`/activities/${restoreFromDeletedId}/restore`)
        .send({ note: 'Restoring from deleted state' })
        .expect(201);

      expect(res.body).toHaveProperty('success', true);
      expect(res.body).toHaveProperty('data');
      expect(res.body.data).toHaveProperty('id', restoreFromDeletedId);
    });

    it('should return 400 when activity is not in delete_requested or deleted status', () => {
      return createAuthRequest(app, accessToken)
        .post(`/activities/${createdActivityId}/restore`)
        .send({})
        .expect(400)
        .expect((res) => {
          expectProblemDetails(res, 400);
        });
    });
  });
});
