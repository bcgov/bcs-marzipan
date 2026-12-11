import { z } from 'zod';

export const legacyActivitySchema = z.object({
  id: z.number(),
  displayId: z.string(),
  title: z.string().nullable(),
  summary: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  activityStatusId: z.number(),
  activityStatus: z.string(),
  lookAheadStatus: z.string().nullable(),
  leadOrgName: z.string().nullable(),
  ministryName: z.string().nullable(),
  locationName: z.string().nullable(),
  commsMaterials: z.array(z.string()),
  translations: z.array(z.string()),
  commsContactName: z.string().nullable(),
  categories: z.array(z.string()),
  tags: z.array(z.string()),
  createdDateTime: z.string().nullable(),
  importedAt: z.string().nullable(),
});

export const legacyActivityDetailsSchema = legacyActivitySchema.extend({
  lastUpdatedDateTime: z.string().nullable().optional(),
  overview: z.object({
    category: z.array(z.string()),
    confidential: z.boolean().nullable(),
    issue: z.boolean().nullable(),
    tags: z.array(z.string()),
    significance: z.string().nullable(),
    notes: z.string().nullable().optional(),
  }),
  lookAhead: z
    .object({
      executiveSummary: z.string().nullable(),
      section: z.string().nullable(),
    })
    .optional(),
  schedule: z.object({
    schedulingNotes: z.string().nullable(),
    startTime: z.string().nullable(),
    endTime: z.string().nullable(),
    dateStatus: z.string().nullable().optional(),
  }),
  comms: z.object({
    materials: z.array(z.string()),
    newsReleaseDateTime: z
      .object({ date: z.string(), time: z.string() })
      .nullable(),
    newsReleaseOrigin: z.string().nullable(),
    newsReleaseDistribution: z.string().nullable(),
    translations: z.array(z.string()),
  }),
  event: z.object({
    premierStatus: z.string().nullable(),
    governmentRepresentatives: z.array(z.string()),
    eventPlanners: z.array(z.string()),
    venueCity: z.string().nullable(),
  }),
  sharing: z.object({
    leadTeam: z.string().nullable(),
    sharedWith: z.array(z.string()),
  }),
});

export type LegacyActivity = z.infer<typeof legacyActivitySchema>;
export type LegacyActivityDetails = z.infer<typeof legacyActivityDetailsSchema>;
