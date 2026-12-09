import { describe, expect, it } from 'vitest';

import { deriveBannerLinkKind, isRelaxedBannerInternalPath } from './link-kind';

describe('deriveBannerLinkKind', () => {
  it('treats app paths as internal', () => {
    expect(deriveBannerLinkKind('/settings')).toBe('internal');
    expect(deriveBannerLinkKind('/create-activity')).toBe('internal');
  });

  it('treats https and mailto as external', () => {
    expect(deriveBannerLinkKind('https://example.com')).toBe('external');
    expect(deriveBannerLinkKind('mailto:a@b.com')).toBe('external');
  });

  it('rejects protocol-relative as internal', () => {
    expect(isRelaxedBannerInternalPath('//evil.com')).toBe(false);
  });

  it('rejects backslashes in internal paths', () => {
    expect(isRelaxedBannerInternalPath('/\\evil.com')).toBe(false);
    expect(deriveBannerLinkKind('/\\evil.com')).toBe('external');
  });
});
