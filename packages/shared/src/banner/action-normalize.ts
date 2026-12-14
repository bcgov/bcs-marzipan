import { deriveBannerLinkKind } from './link-kind';

export type NormalizableBannerAction = {
  label: string;
  href: string;
  linkKind: 'internal' | 'external';
};

export function normalizeBannerAction<T extends NormalizableBannerAction>(
  action: T | null
): T | null {
  if (!action) {
    return null;
  }

  return {
    ...action,
    href: action.href.trim(),
    label: action.label.trim(),
    linkKind: deriveBannerLinkKind(action.href),
  };
}
