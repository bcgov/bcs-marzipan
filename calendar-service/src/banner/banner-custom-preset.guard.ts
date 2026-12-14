import { ForbiddenException } from '@nestjs/common';

import { SYSTEM_ROLE_IDS, type AuthUser } from '@corpcal/shared';

export function assertSystemBannerCustomPresetAllowed(
  user: AuthUser,
  appearancePreset: string
): void {
  if (
    appearancePreset === 'custom' &&
    user.roleId !== SYSTEM_ROLE_IDS.SYSTEM_ADMIN
  ) {
    throw new ForbiddenException(
      'Only system administrators can use the custom banner appearance'
    );
  }
}
