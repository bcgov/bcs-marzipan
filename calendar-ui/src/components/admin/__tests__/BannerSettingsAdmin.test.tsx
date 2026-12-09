import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PERMISSIONS } from '@corpcal/shared';
import { expandAdminSection, render, screen, waitFor } from '@/test/test-utils';

const mockFetchBannerSettings = vi.fn();
const mockUsePermission = vi.fn();
const mockUseAuth = vi.fn();

const mockFetchBannerTemplates = vi.fn();

vi.mock('@/api/bannerApi', () => ({
  fetchBannerSettings: () => mockFetchBannerSettings(),
  upsertBannerSettings: () => Promise.resolve(),
  fetchBannerTemplates: () => mockFetchBannerTemplates(),
  createBannerTemplate: () => Promise.resolve(),
  updateBannerTemplate: () => Promise.resolve(),
  deleteBannerTemplate: () => Promise.resolve(),
}));

vi.mock('@/hooks/usePermissions', () => ({
  usePermission: (key: string) => mockUsePermission(key),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

const SAMPLE_BODY = JSON.stringify({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hi' }] }],
});

describe('BannerSettingsAdmin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchBannerTemplates.mockResolvedValue([]);
    mockUseAuth.mockReturnValue({
      user: { id: 1, roleId: 6, permissions: [] },
    });
  });

  it('renders when user can manage system banner', async () => {
    mockUsePermission.mockImplementation(
      (key: string) => key === PERMISSIONS.SETTINGS.MANAGE_SYSTEM_BANNER
    );
    mockFetchBannerSettings.mockResolvedValue({
      id: 1,
      isActive: false,
      bodyRichText: SAMPLE_BODY,
      appearancePreset: 'brand',
      icon: 'info',
      customBackgroundColor: null,
      backgroundColor: '#003366',
      textColor: '#FFFFFF',
      primaryAction: null,
      secondaryAction: null,
      isDismissible: true,
      scheduleKind: 'none',
      scheduleStartDate: null,
      scheduleEndDate: null,
      dailyStartTimeOfDay: null,
      dailyEndTimeOfDay: null,
      createdDateTime: new Date().toISOString(),
      lastUpdatedDateTime: new Date().toISOString(),
    });

    const { BannerSettingsAdmin } = await import('../BannerSettingsAdmin');
    render(<BannerSettingsAdmin />);

    await waitFor(() => expect(mockFetchBannerSettings).toHaveBeenCalled(), {
      timeout: 20000,
    });
    expect(screen.getByText(/System banner/i)).toBeInTheDocument();
    expandAdminSection(/System banner/i);
    expect(
      screen.getByRole('button', { name: /Save banner/i })
    ).toBeInTheDocument();
  }, 20000);

  it('does not render without manage permission', async () => {
    mockUsePermission.mockReturnValue(false);

    const { BannerSettingsAdmin } = await import('../BannerSettingsAdmin');
    const { container } = render(<BannerSettingsAdmin />);

    expect(container).toBeEmptyDOMElement();
  });
});
