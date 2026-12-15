import { useMatch } from 'react-router-dom';

/** Exact paths that use viewport-filling tables and the Layout flex shell (see table README). */
export const MANAGEMENT_TABLE_VIEWPORT_ROUTE_MATCHES = [
  { path: '/', end: true },
  { path: '/users', end: true },
  { path: '/global-history', end: true },
] as const;

export type ManagementTableViewportRoutePath =
  (typeof MANAGEMENT_TABLE_VIEWPORT_ROUTE_MATCHES)[number]['path'];

export function useManagementTableViewportLayout(): {
  isManagementTableViewport: boolean;
  isActivityListIndex: boolean;
} {
  const activityList = useMatch(MANAGEMENT_TABLE_VIEWPORT_ROUTE_MATCHES[0]);
  const users = useMatch(MANAGEMENT_TABLE_VIEWPORT_ROUTE_MATCHES[1]);
  const globalHistory = useMatch(MANAGEMENT_TABLE_VIEWPORT_ROUTE_MATCHES[2]);

  return {
    isManagementTableViewport: Boolean(activityList ?? users ?? globalHistory),
    isActivityListIndex: activityList != null,
  };
}
