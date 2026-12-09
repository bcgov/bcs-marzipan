import type { NormalizableBannerAction } from './action-normalize';

export function mapBannerActionFromRow(
  label: string | null,
  href: string | null,
  linkKind: string | null
): NormalizableBannerAction | null {
  if (!label || !href || !linkKind) {
    return null;
  }
  if (linkKind !== 'internal' && linkKind !== 'external') {
    return null;
  }
  return {
    label,
    href,
    linkKind,
  };
}
