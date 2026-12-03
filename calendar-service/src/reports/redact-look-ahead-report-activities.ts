import type { ActivityListItem } from '@corpcal/shared/schemas';

/**
 * Corporate Look Ahead responses must not include exec-only narrative fields.
 * Exec report responses pass through unchanged.
 */
export function redactLookAheadReportActivity(
  reportName: string,
  activity: ActivityListItem
): ActivityListItem {
  const normalized = reportName.trim().toLowerCase();
  if (normalized === 'exec') {
    return activity;
  }
  if (normalized !== 'look-ahead') {
    return activity;
  }

  return {
    ...activity,
    title: '',
    summary: '',
    significance: null,
    venueAddress: null,
  };
}
