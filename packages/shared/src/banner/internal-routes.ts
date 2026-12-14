import { PERMISSIONS, type PermissionKey } from '../auth/constants';

export type BannerInternalRoute = {
  path: string;
  label: string;
  /** When set, route is only offered in admin when the user has this permission. */
  permission?: PermissionKey;
};

export const BANNER_INTERNAL_ROUTES: readonly BannerInternalRoute[] = [
  { path: '/', label: 'Activity list' },
  { path: '/dashboard', label: 'Dashboard' },
  {
    path: '/create-activity',
    label: 'Create activity',
    permission: PERMISSIONS.ACTIVITIES.CREATE,
  },
  {
    path: '/look-ahead',
    label: 'Look Ahead',
    permission: PERMISSIONS.LOOK_AHEAD.VIEW,
  },
  {
    path: '/notifications',
    label: 'Notifications',
    permission: PERMISSIONS.NOTIFICATIONS.VIEW,
  },
  {
    path: '/settings',
    label: 'Settings',
    permission: PERMISSIONS.SETTINGS.VIEW,
  },
  {
    path: '/users',
    label: 'User management',
    permission: PERMISSIONS.USERS.VIEW,
  },
  { path: '/global-history', label: 'Global history' },
];

const BANNER_INTERNAL_ROUTE_PATHS = new Set(
  BANNER_INTERNAL_ROUTES.map((route) => route.path)
);

export function isAllowedBannerInternalPath(path: string): boolean {
  return BANNER_INTERNAL_ROUTE_PATHS.has(path);
}

export function filterBannerInternalRoutesForPermissions(
  permissions: readonly string[] | undefined
): BannerInternalRoute[] {
  const granted = new Set(permissions ?? []);
  return BANNER_INTERNAL_ROUTES.filter(
    (route) => !route.permission || granted.has(route.permission)
  );
}
