import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthUser } from '@corpcal/shared';

import { UpsertBannerSettingsDto } from '../common/dto';
import { BannerController } from './banner.controller';
import { BannerService } from './banner.service';

const SAMPLE_BODY_RICH_TEXT = JSON.stringify({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Hello' }],
    },
  ],
});

describe('BannerController', () => {
  let controller: BannerController;
  const mockBannerService: Partial<BannerService> = {
    upsertBannerSettings: vi.fn().mockResolvedValue({ id: 1 }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new BannerController(
      mockBannerService as unknown as BannerService
    );
  });

  it('delegates upsert to BannerService', async () => {
    const body: UpsertBannerSettingsDto = {
      isActive: true,
      bodyRichText: SAMPLE_BODY_RICH_TEXT,
      appearancePreset: 'brand',
      icon: 'info',
      customBackgroundColor: null,
      primaryAction: null,
      secondaryAction: null,
      isDismissible: true,
      scheduleKind: 'none',
      scheduleStartDate: null,
      scheduleEndDate: null,
      dailyStartTimeOfDay: null,
      dailyEndTimeOfDay: null,
    };

    const user: AuthUser = {
      id: 1,
      username: 'user1',
      displayName: 'User One',
      email: 'user1@example.com',
      roleId: 6,
      roleName: 'System Admin',
      permissions: ['settings.manage.system_banner'],
      teamIds: [],
    };

    await controller.upsertBannerSettings(body, user);

    expect(mockBannerService.upsertBannerSettings).toHaveBeenCalledWith(
      body,
      user.id
    );
  });
});
