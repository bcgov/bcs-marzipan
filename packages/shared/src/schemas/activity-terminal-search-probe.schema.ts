import { z } from 'zod';

import { activityListItemSchema } from './activity-list-item.schema';
import { legacyActivitySchema } from './legacy-activity.schema';

export const activityTerminalSearchProbeResponseSchema = z.object({
  terminalMatchCount: z.number().int().nonnegative(),
  capped: z.boolean(),
  matches: z.array(activityListItemSchema),
  legacyMatches: z.array(legacyActivitySchema),
  deletedMatchCount: z.number().int().nonnegative().optional(),
  deletedMatchCountCapped: z.boolean().optional(),
});

export type ActivityTerminalSearchProbeResponse = z.infer<
  typeof activityTerminalSearchProbeResponseSchema
>;
