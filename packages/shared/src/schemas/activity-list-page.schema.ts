import { z } from 'zod';

import { activityListItemSchema } from './activity-list-item.schema';

export const ACTIVITY_LIST_SORT_KEYS = [
  'activityId',
  'activityStatus',
  'lookAheadStatus',
  'startDate',
  'lastUpdated',
  'createdDateTime',
] as const;

export type ActivityListSortKey = (typeof ACTIVITY_LIST_SORT_KEYS)[number];

export const activityListSortDirectionSchema = z.enum(['asc', 'desc']);

export const activityListPageResponseSchema = z.object({
  items: z.array(activityListItemSchema),
  totalItems: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
});

export type ActivityListPageResponse = z.infer<
  typeof activityListPageResponseSchema
>;

export const activityListIdsResponseSchema = z.object({
  ids: z.array(z.number().int()),
  totalItems: z.number().int().nonnegative(),
  capped: z.boolean(),
});

export type ActivityListIdsResponse = z.infer<
  typeof activityListIdsResponseSchema
>;
