import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';

import { SYSTEM_ROLE_IDS, type AuthUser } from '@corpcal/shared';

import { assertSystemBannerCustomPresetAllowed } from './banner-custom-preset.guard';

function authUser(roleId: number): AuthUser {
  return {
    id: 1,
    username: 'user',
    displayName: 'User',
    email: 'user@example.com',
    roleId,
    roleName:
      roleId === SYSTEM_ROLE_IDS.SYSTEM_ADMIN ? 'System Admin' : 'Admin',
    permissions: ['settings.manage.system_banner'],
    teamIds: [],
  };
}

describe('assertSystemBannerCustomPresetAllowed', () => {
  it('allows non-custom presets for any authorized user', () => {
    expect(() =>
      assertSystemBannerCustomPresetAllowed(authUser(5), 'brand')
    ).not.toThrow();
  });

  it('allows custom preset for system administrators', () => {
    expect(() =>
      assertSystemBannerCustomPresetAllowed(
        authUser(SYSTEM_ROLE_IDS.SYSTEM_ADMIN),
        'custom'
      )
    ).not.toThrow();
  });

  it('forbids custom preset for non-system-admin roles', () => {
    expect(() =>
      assertSystemBannerCustomPresetAllowed(authUser(5), 'custom')
    ).toThrow(ForbiddenException);
  });
});
