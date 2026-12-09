import { contrastingBlackOrWhiteForegroundHex } from '../utils/wcagContrast';
import type { BannerIconKey } from './icons';
import {
  DEFAULT_BANNER_CUSTOM_BACKGROUND_COLOR,
  getBannerPresetDefinition,
  type BannerAppearancePresetValue,
  type BannerAriaRole,
} from './presets';

export type ResolvedBannerAppearance = {
  backgroundColor: string;
  textColor: string;
  icon: BannerIconKey;
  ariaRole: BannerAriaRole;
};

export type ResolveBannerAppearanceInput = {
  appearancePreset: BannerAppearancePresetValue;
  icon: BannerIconKey;
  customBackgroundColor?: string | null;
};

export function resolveBannerIconKey(
  appearancePreset: BannerAppearancePresetValue,
  icon: BannerIconKey
): BannerIconKey {
  if (icon !== 'none') {
    return icon;
  }
  if (appearancePreset === 'custom') {
    return 'none';
  }
  return getBannerPresetDefinition(appearancePreset).defaultIcon;
}

export function resolveBannerAppearance(
  input: ResolveBannerAppearanceInput
): ResolvedBannerAppearance {
  const resolvedIcon = resolveBannerIconKey(input.appearancePreset, input.icon);

  if (input.appearancePreset === 'custom') {
    const backgroundColor =
      input.customBackgroundColor ?? DEFAULT_BANNER_CUSTOM_BACKGROUND_COLOR;
    const textColor = contrastingBlackOrWhiteForegroundHex(backgroundColor);
    return {
      backgroundColor,
      textColor,
      icon: resolvedIcon,
      ariaRole: 'status',
    };
  }

  const preset = getBannerPresetDefinition(input.appearancePreset);
  const textColor = contrastingBlackOrWhiteForegroundHex(
    preset.backgroundColor
  );

  return {
    backgroundColor: preset.backgroundColor,
    textColor,
    icon: resolvedIcon,
    ariaRole: preset.ariaRole,
  };
}
