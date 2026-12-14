import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PERMISSIONS } from '@corpcal/shared';
import { render, screen, within } from '@/test/test-utils';

import { Settings } from './Settings';

// Mock every child admin section so the test only exercises Settings itself.
vi.mock('@/components/admin', () => ({
  ActivityInfoIconSettingsAdmin: () => (
    <div data-testid="activity-info-icons-section">ActivityInfoIcons</div>
  ),
  BannerSettingsAdmin: () => <div data-testid="banner-section">Banner</div>,
  RecurringLockoutBannerSettingsAdmin: () => (
    <div data-testid="recurring-lockout-banner-section">RecurringLockout</div>
  ),
}));
vi.mock('@/components/admin/ActivityCompletionSettingsAdmin', () => ({
  ActivityCompletionSettingsAdmin: () => (
    <div data-testid="activity-completion-section">ActivityCompletion</div>
  ),
}));
vi.mock('@/components/admin/EditLockIdleSettingsAdmin', () => ({
  EditLockIdleSettingsAdmin: () => (
    <div data-testid="edit-lock-section">EditLockIdle</div>
  ),
}));
vi.mock('@/components/admin/LoginModalSettingsAdmin', () => ({
  LoginModalSettingsAdmin: () => (
    <div data-testid="login-modal-section">LoginModal</div>
  ),
}));
vi.mock('@/components/admin/LookAheadResetSettingsAdmin', () => ({
  LookAheadResetSettingsAdmin: () => (
    <div data-testid="look-ahead-section">LookAheadReset</div>
  ),
}));
vi.mock('@/components/admin/ReviewExemptFieldsSettingsAdmin', () => ({
  ReviewExemptFieldsSettingsAdmin: () => (
    <div data-testid="review-exempt-section">ReviewExemptFields</div>
  ),
}));
vi.mock('@/components/admin/LookupAdmins', () => ({
  ActivityStatusesAdmin: () => <div>ActivityStatuses</div>,
  CategoriesAdmin: () => <div>Categories</div>,
  CitiesAdmin: () => <div>Cities</div>,
  CommsMaterialsAdmin: () => <div>CommsMaterials</div>,
  ReleaseTypesAdmin: () => <div>ReleaseTypes</div>,
  GovernmentRepresentativesAdmin: () => <div>GovernmentRepresentatives</div>,
  MinistriesAdmin: () => <div>Ministries</div>,
  MinistryGroupsAdmin: () => <div>MinistryGroups</div>,
  OrganizationTypesAdmin: () => <div>OrganizationTypes</div>,
  OrganizationsAdmin: () => <div>Organizations</div>,
  TagsAdmin: () => <div>Tags</div>,
  ThemesAdmin: () => <div>Themes</div>,
  TranslationLanguagesAdmin: () => <div>TranslationLanguages</div>,
  PermissionsVisibilityAdminSection: () => <div>PermissionsVisibility</div>,
  VenuePresetsAdmin: () => <div>VenuePresets</div>,
}));
vi.mock('@/components/admin/RolePermissionsAdmin', () => ({
  RolePermissionsAdminSection: () => <div>RolePermissions</div>,
}));
vi.mock('@/components/admin/ReportCoverContactSettingsAdmin', () => ({
  ReportCoverContactSettingsAdmin: () => (
    <div data-testid="report-cover-contact-section">ReportCoverContact</div>
  ),
}));

const mockUseAuth = vi.fn();
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

const SYSTEM_ADMIN_ROLE_ID = 6;
const ADMIN_ROLE_ID = 5;

/** Comms materials and release types quick-nav sections are permission-gated. */
const SCOPED_LOOKUP_PERMISSIONS = [
  PERMISSIONS.LOOKUPS.MANAGE_COMMS_MATERIALS,
  PERMISSIONS.LOOKUPS.MANAGE_RELEASE_TYPES,
] as const;

const SYSTEM_ADMIN_ONLY_LINKS = [
  'System banner',
  'Login modal',
  'Edit lock idle',
  'Activity completion',
  'Look Ahead reset',
  'Activity info icons',
  'Review-exempt fields',
  'Permission visibility',
  'Role permissions',
  'Organization types',
  'Organizations',
];

const RECURRING_LOCKOUT_LINK = 'Recurring edit lockout';

const LOOKUP_LINKS = [
  'Report PDF cover contact',
  'Ministry groups',
  'Ministries',
  'Government representatives',
  'Categories',
  'Cities',
  'Communications materials',
  'Release types',
  'Tags',
  'Activity statuses',
  'Themes',
  'Venue Presets',
];

function getQuickNavLinks() {
  const nav = screen.getByRole('navigation', {
    name: /settings quick navigation/i,
  });
  return within(nav);
}

describe('Settings quick navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('as System Admin', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue({
        user: {
          id: 1,
          roleId: SYSTEM_ADMIN_ROLE_ID,
          permissions: [
            PERMISSIONS.SYSTEM.MANAGE_PERMISSIONS,
            PERMISSIONS.SETTINGS.MANAGE_SYSTEM_BANNER,
            ...SCOPED_LOOKUP_PERMISSIONS,
          ],
        },
        hasPermission: () => true,
      });
    });

    it('shows all system-admin-only quick nav links', () => {
      render(<Settings />);
      const quickNav = getQuickNavLinks();

      for (const label of SYSTEM_ADMIN_ONLY_LINKS) {
        expect(
          quickNav.getByRole('link', { name: new RegExp(label, 'i') })
        ).toBeInTheDocument();
      }
    });

    it('shows all lookup quick nav links', () => {
      render(<Settings />);
      const quickNav = getQuickNavLinks();

      for (const label of LOOKUP_LINKS) {
        expect(
          quickNav.getByRole('link', { name: new RegExp(label, 'i') })
        ).toBeInTheDocument();
      }
    });
  });

  describe('as Admin (not System Admin)', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue({
        user: {
          id: 2,
          roleId: ADMIN_ROLE_ID,
          permissions: [...SCOPED_LOOKUP_PERMISSIONS],
        },
        hasPermission: () => true,
      });
    });

    it('hides system-admin-only quick nav links', () => {
      render(<Settings />);
      const quickNav = getQuickNavLinks();

      for (const label of SYSTEM_ADMIN_ONLY_LINKS) {
        expect(
          quickNav.queryByRole('link', { name: new RegExp(label, 'i') })
        ).not.toBeInTheDocument();
      }
    });

    it('still shows all lookup quick nav links', () => {
      render(<Settings />);
      const quickNav = getQuickNavLinks();

      for (const label of LOOKUP_LINKS) {
        expect(
          quickNav.getByRole('link', { name: new RegExp(label, 'i') })
        ).toBeInTheDocument();
      }
    });
  });

  describe('with settings.manage.recurring_lockout permission', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue({
        user: {
          id: 2,
          roleId: ADMIN_ROLE_ID,
          permissions: [PERMISSIONS.SETTINGS.MANAGE_RECURRING_LOCKOUT],
        },
        hasPermission: () => true,
      });
    });

    it('shows the recurring edit lockout quick nav link', () => {
      render(<Settings />);
      const quickNav = getQuickNavLinks();

      expect(
        quickNav.getByRole('link', {
          name: new RegExp(RECURRING_LOCKOUT_LINK, 'i'),
        })
      ).toBeInTheDocument();
    });
  });

  describe('without settings.manage.recurring_lockout permission', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue({
        user: {
          id: 1,
          roleId: SYSTEM_ADMIN_ROLE_ID,
          permissions: [],
        },
        hasPermission: () => true,
      });
    });

    it('hides the recurring edit lockout quick nav link', () => {
      render(<Settings />);
      const quickNav = getQuickNavLinks();

      expect(
        quickNav.queryByRole('link', {
          name: new RegExp(RECURRING_LOCKOUT_LINK, 'i'),
        })
      ).not.toBeInTheDocument();
    });
  });
});
