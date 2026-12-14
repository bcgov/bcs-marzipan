import type { BannerIconKey } from './icons';

export const BANNER_APPEARANCE_PRESETS = [
  'brand',
  'attention',
  'warning',
  'success',
  'critical',
  'custom',
] as const;

export type BannerAppearancePresetValue =
  (typeof BANNER_APPEARANCE_PRESETS)[number];

export const DEFAULT_SYSTEM_BANNER_APPEARANCE_PRESET: BannerAppearancePresetValue =
  'brand';

/** Default background when admins choose the custom appearance preset. */
export const DEFAULT_BANNER_CUSTOM_BACKGROUND_COLOR = '#ffffff';

/** Removed preset; existing DB rows normalize to `brand` (Info). */
export const LEGACY_BANNER_APPEARANCE_PRESET_INFO = 'info';

export function normalizeBannerAppearancePreset(
  preset: string
): BannerAppearancePresetValue {
  if (preset === LEGACY_BANNER_APPEARANCE_PRESET_INFO) {
    return 'brand';
  }
  if ((BANNER_APPEARANCE_PRESETS as readonly string[]).includes(preset)) {
    return preset as BannerAppearancePresetValue;
  }
  return DEFAULT_SYSTEM_BANNER_APPEARANCE_PRESET;
}

export type BannerAriaRole = 'status' | 'alert';

export type BannerPresetDefinition = {
  preset: BannerAppearancePresetValue;
  label: string;
  backgroundColor: string;
  defaultIcon: BannerIconKey;
  ariaRole: BannerAriaRole;
};

export const BANNER_PRESET_DEFINITIONS: readonly BannerPresetDefinition[] = [
  {
    preset: 'brand',
    label: 'Info',
    backgroundColor: '#003366',
    defaultIcon: 'info',
    ariaRole: 'status',
  },
  {
    preset: 'attention',
    label: 'Attention',
    backgroundColor: '#E6A635',
    defaultIcon: 'triangle-alert',
    ariaRole: 'status',
  },
  {
    preset: 'warning',
    label: 'Warning',
    backgroundColor: '#EA580C',
    defaultIcon: 'triangle-alert',
    ariaRole: 'alert',
  },
  {
    preset: 'success',
    label: 'Success',
    backgroundColor: '#059669',
    defaultIcon: 'circle-check',
    ariaRole: 'status',
  },
  {
    preset: 'critical',
    label: 'Critical',
    backgroundColor: '#DC2626',
    defaultIcon: 'circle-alert',
    ariaRole: 'alert',
  },
];

export function getBannerPresetDefinition(
  preset: Exclude<BannerAppearancePresetValue, 'custom'>
): BannerPresetDefinition {
  const found = BANNER_PRESET_DEFINITIONS.find((p) => p.preset === preset);
  if (!found) {
    return BANNER_PRESET_DEFINITIONS[0];
  }
  return found;
}
