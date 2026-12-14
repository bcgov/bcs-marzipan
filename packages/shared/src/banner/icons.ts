export const BANNER_ICON_KEYS = [
  'none',
  'info',
  'calendar-days',
  'circle-alert',
  'triangle-alert',
  'pencil-off',
  'circle-check',
  'megaphone',
  'bell',
] as const;

export type BannerIconKey = (typeof BANNER_ICON_KEYS)[number];

export type BannerIconCatalogEntry = {
  key: Exclude<BannerIconKey, 'none'>;
  label: string;
};

export const BANNER_ICON_CATALOG: readonly BannerIconCatalogEntry[] = [
  { key: 'info', label: 'Info' },
  { key: 'calendar-days', label: 'Calendar' },
  { key: 'circle-alert', label: 'Circle alert' },
  { key: 'triangle-alert', label: 'Triangle alert' },
  { key: 'pencil-off', label: 'Pencil off' },
  { key: 'circle-check', label: 'Check' },
  { key: 'megaphone', label: 'Megaphone' },
  { key: 'bell', label: 'Bell' },
];

export function isBannerIconKey(value: string): value is BannerIconKey {
  return (BANNER_ICON_KEYS as readonly string[]).includes(value);
}
