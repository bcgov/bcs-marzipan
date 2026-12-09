/** Relaxed in-app path: leading slash, not a protocol-relative URL. */
export function isRelaxedBannerInternalPath(href: string): boolean {
  const trimmed = href.trim();
  return (
    trimmed.startsWith('/') &&
    !trimmed.startsWith('//') &&
    !trimmed.includes('\\')
  );
}

/**
 * Classifies banner CTA hrefs for linkKind and target behaviour.
 * Internal: `/…` paths. External: `https:` and `mailto:` (validated separately).
 */
export function deriveBannerLinkKind(href: string): 'internal' | 'external' {
  if (isRelaxedBannerInternalPath(href)) {
    return 'internal';
  }
  return 'external';
}
