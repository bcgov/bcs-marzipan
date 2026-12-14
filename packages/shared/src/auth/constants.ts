/**
 * Auth and RBAC constants
 * System role names, IDs, and permission keys for type-safe usage
 */

/** Cookie name for JWT access token (httpOnly, set by backend on login) */
export const ACCESS_TOKEN_COOKIE = 'access_token';

/**
 * Single source of truth for system role configuration.
 * Role IDs must match the database seed data.
 */
export const SYSTEM_ROLES_CONFIG = {
  VIEWER: { id: 1, name: 'Viewer' },
  EDITOR: { id: 2, name: 'Editor' },
  ADVANCED_VIEWER: { id: 3, name: 'Advanced Viewer' },
  ADVANCED_EDITOR: { id: 4, name: 'Advanced Editor' },
  ADMIN: { id: 5, name: 'Admin' },
  SYSTEM_ADMIN: { id: 6, name: 'System Admin' },
} as const;

export type SystemRoleKey = keyof typeof SYSTEM_ROLES_CONFIG;

/**
 * System role names mapped by key (derived from SYSTEM_ROLES_CONFIG)
 */
export const SYSTEM_ROLES = {
  VIEWER: SYSTEM_ROLES_CONFIG.VIEWER.name,
  EDITOR: SYSTEM_ROLES_CONFIG.EDITOR.name,
  ADVANCED_VIEWER: SYSTEM_ROLES_CONFIG.ADVANCED_VIEWER.name,
  ADVANCED_EDITOR: SYSTEM_ROLES_CONFIG.ADVANCED_EDITOR.name,
  ADMIN: SYSTEM_ROLES_CONFIG.ADMIN.name,
  SYSTEM_ADMIN: SYSTEM_ROLES_CONFIG.SYSTEM_ADMIN.name,
} as const;

/**
 * System role IDs mapped by key (derived from SYSTEM_ROLES_CONFIG)
 */
export const SYSTEM_ROLE_IDS = {
  VIEWER: SYSTEM_ROLES_CONFIG.VIEWER.id,
  EDITOR: SYSTEM_ROLES_CONFIG.EDITOR.id,
  ADVANCED_VIEWER: SYSTEM_ROLES_CONFIG.ADVANCED_VIEWER.id,
  ADVANCED_EDITOR: SYSTEM_ROLES_CONFIG.ADVANCED_EDITOR.id,
  ADMIN: SYSTEM_ROLES_CONFIG.ADMIN.id,
  SYSTEM_ADMIN: SYSTEM_ROLES_CONFIG.SYSTEM_ADMIN.id,
} as const;

/**
 * Role names that bypass team-based data scoping (see all activities).
 * Used when computing effective bypass from user + team roles.
 */
export const ROLES_BYPASS_DATA_SCOPING: readonly string[] = [
  SYSTEM_ROLES.ADVANCED_VIEWER,
  SYSTEM_ROLES.ADVANCED_EDITOR,
  SYSTEM_ROLES.ADMIN,
  SYSTEM_ROLES.SYSTEM_ADMIN,
] as const;

export type SystemRoleName = (typeof SYSTEM_ROLES)[keyof typeof SYSTEM_ROLES];
export type SystemRoleId =
  (typeof SYSTEM_ROLE_IDS)[keyof typeof SYSTEM_ROLE_IDS];

/**
 * Permissions catalog for type-safe usage
 * Key format supports multiple patterns:
 *   - resource.action (e.g., activities.create, reports.export)
 *   - resource.scope.action (e.g., activities.budget.edit, activities.filter.dateRange.view)
 * The key is the source of truth. Resource, scope, and action are denormalized fields
 * for query convenience and may be null for non-standard key formats.
 */

// TODO: Initial pass only. Review and refinement required.
export const PERMISSIONS = {
  ACTIVITIES: {
    VIEW: 'activities.view',
    /** Include deleted-status activities in list/report queries when selected in status filter. */
    VIEW_DELETED: 'activities.view.deleted',
    CREATE: 'activities.create',
    EDIT: 'activities.edit',
    DELETE: 'activities.delete',
    REQUEST_DELETE: 'activities.requestDelete',
    CREATE_ANY: 'activities.create.any',
    DELETE_ANY: 'activities.delete.any',
    APPROVE: 'activities.approve',
    REVIEW: 'activities.review',
    /**
     * @deprecated Legacy list bulk gate. Prefer per-operation `activities.bulk.*` permissions.
     */
    BULK_UPDATE: 'activities.bulkUpdate',
    /** Batch mark activities as issues from the activity list. */
    BULK_ISSUE: 'activities.bulk.issue',
    /** Batch replace tags from the activity list. */
    BULK_TAGS: 'activities.bulk.tags',
    /**
     * Batch add teams to Shared with from the list. Requires edit access per activity.
     */
    BULK_SHARE: 'activities.bulk.share',
    PUBLISH: 'activities.publish',
    UNPUBLISH: 'activities.unpublish',
    NOTES_VIEW: 'activities.notes.view',
    NOTES_EDIT: 'activities.notes.edit',
    LOOK_AHEAD_VIEW: 'activities.lookAhead.view',
    LOOK_AHEAD_EDIT: 'activities.lookAhead.edit',
    /** @deprecated Field-level translations scope retired; use {@link PERMISSIONS.ACTIVITIES.EDIT}. */
    TRANSLATIONS_EDIT: 'activities.translations.edit',
    RELEASE_TIME_EDIT: 'activities.release_time.edit',
    /** Take edit lock from another user after grace period (admin). */
    LOCK_FORCE_HANDOFF: 'activities.lock.forceHandoff',
    /** Manually progress an activity to Completed status. */
    COMPLETE: 'activities.complete',
    /** Flag an activity for a team member for follow-up. Team-scoped. */
    FLAG: 'activities.flag',
    /** Edit activities during the recurring daily lockout window. */
    BYPASS_RECURRING_LOCKOUT: 'activities.bypass_recurring_lockout',
    /** Remove your own team from an activity's Shared With list. Does not grant broader edit access. */
    UNSHARE: 'activities.unshare',
    /** Remove any team (not just your own) from an activity's Shared With list. Admin workflow. */
    UNSHARE_ALL: 'activities.unshare.all',
    /** May omit public last-updated on save unless renewPublicLastUpdated is true. */
    PUBLIC_LAST_UPDATED_DEFER: 'activities.publicLastUpdated.defer',
  },
  FAVOURITES: {
    /** Add or remove activities on the user's personal watchlist. */
    MANAGE: 'favourites.manage',
  },
  DRAFTS: {
    VIEW: 'drafts.view',
    CREATE: 'drafts.create',
    EDIT: 'drafts.edit',
    DELETE: 'drafts.delete',
    RECOVER: 'drafts.recover',
  },
  SAVED_FILTERS: {
    VIEW: 'savedFilters.view',
    CREATE: 'savedFilters.create',
    EDIT: 'savedFilters.edit',
    DELETE: 'savedFilters.delete',
    SHARE_TEAM: 'savedFilters.share.team',
    SHARE_GLOBAL: 'savedFilters.share.global',
  },
  REPORTS: {
    VIEW: 'reports.view',
    EXPORT: 'reports.export',
    CREATE_CUSTOM: 'reports.create_custom',
    /** Use the Look Ahead publisher date preset (e.g. Next 7 days starting tomorrow). */
    PUBLISHED_LOOK_AHEAD_RANGE: 'reports.published_look_ahead_range',
    /** Export Look Ahead / Exec PDF from the curated Look Ahead page. */
    LOOK_AHEAD_EXPORT: 'reports.look_ahead.export',
  },
  LOOK_AHEAD: {
    /** Curated Look Ahead page and look-ahead report data. */
    VIEW: 'look_ahead.view',
    /** Exec Look Ahead detail on the curated page. */
    EXEC_VIEW: 'look_ahead.exec.view',
  },
  LOOKUPS: {
    VIEW: 'lookups.view',
    MANAGE: 'lookups.manage',
    MANAGE_COMMS_MATERIALS: 'lookups.manage.comms_materials',
    MANAGE_RELEASE_TYPES: 'lookups.manage.release_types',
    ORGANIZATIONS_MANAGE: 'lookups.organizations.manage',
    ORGANIZATION_TYPES_MANAGE: 'lookups.organization_types.manage',
  },
  USERS: {
    VIEW: 'users.view',
    CREATE: 'users.create',
    EDIT: 'users.edit',
    DELETE: 'users.delete',
    MANAGE_ROLES: 'users.manage_roles',
    TRANSFER_ACTIVITIES: 'users.transfer_activities',
  },
  TEAMS: {
    VIEW: 'teams.view',
    CREATE: 'teams.create',
    EDIT: 'teams.edit',
    DELETE: 'teams.delete',
  },
  NOTIFICATIONS: {
    VIEW: 'notifications.view',
  },
  SETTINGS: {
    VIEW: 'settings.view',
    MANAGE: 'settings.manage',
    /** Configure automated activity completion (schedule, buffer). System Admin only. */
    MANAGE_ACTIVITY_COMPLETE: 'settings.manage.activity_complete',
    /** Configure Look Ahead status reset window and run manual clear. */
    MANAGE_LOOK_AHEAD_RESET: 'settings.manage.look_ahead_reset',
    /**
     * Configure which top-level activity form fields are review-exempt (in addition
     * to product-defined code-exempt fields). System Admin only.
     */
    MANAGE_REVIEW_EXEMPT_FIELDS: 'settings.manage.review_exempt_fields',
    /**
     * Configure which activity form fields show information icons and their text.
     * System Admin only.
     */
    MANAGE_ACTIVITY_INFO_ICONS: 'settings.manage.activity_info_icons',
    /** Configure recurring edit lockout window and warning banner. */
    MANAGE_RECURRING_LOCKOUT: 'settings.manage.recurring_lockout',
    /** Configure the dismissible system banner (System Admin only). */
    MANAGE_SYSTEM_BANNER: 'settings.manage.system_banner',
  },
  SYSTEM: {
    VIEW_LOGS: 'system.view_logs',
    MANAGE_PERMISSIONS: 'system.manage_permissions',
  },
} as const;

/**
 * Extract all permission string values as a union type from PERMISSIONS constant.
 * Results in: 'activities.view' | 'activities.create' | ... | 'system.manage_permissions'
 *
 * Uses a conditional type to properly distribute over the union of category objects,
 * extracting all values from each category and unioning them together.
 */
type PermissionCategory = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
type ExtractValues<T> = T extends Record<string, string> ? T[keyof T] : never;
export type PermissionKey = ExtractValues<PermissionCategory>;
