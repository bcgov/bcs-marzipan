import { generateHTML } from '@tiptap/html';
import sanitizeHtml from 'sanitize-html';

import { isAllowedBannerInternalPath } from '@corpcal/shared';
import { tryParseTipTapDoc } from '@corpcal/shared/utils';

import {
  getBannerRichTextHtmlExtensions,
  hasDangerousHrefScheme,
  markdownManagerForRichText,
} from './activity-rich-text-extensions';

const BANNER_INLINE_LINK_CLASS = 'underline underline-offset-2';

function bannerLinkAttribs(
  attribs: Record<string, string>
): Record<string, string> {
  const { class: _class, ...rest } = attribs;
  return {
    ...rest,
    class: BANNER_INLINE_LINK_CLASS,
  };
}

function bannerStoredValueToBaseHtml(value: string): string {
  const parsed = tryParseTipTapDoc(value);
  const doc = parsed ?? markdownManagerForRichText().parse(value);
  return generateHTML(doc, getBannerRichTextHtmlExtensions());
}

export function bannerBodyRichTextToHtml(
  value: string | null | undefined
): string {
  const base = bannerStoredValueToBaseHtml(value ?? '');
  if (!base) {
    return '';
  }

  return sanitizeHtml(base, {
    allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'a', 'span'],
    allowedAttributes: {
      a: ['href', 'target', 'rel', 'class'],
    },
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ?? '';
        if (!href || hasDangerousHrefScheme(href)) {
          return { tagName: 'span', attribs: { class: attribs.class } };
        }
        if (isAllowedBannerInternalPath(href)) {
          const { rel: _rel, target: _target, ...rest } = attribs;
          return {
            tagName,
            attribs: bannerLinkAttribs(rest),
          };
        }
        return {
          tagName,
          attribs: bannerLinkAttribs({
            ...attribs,
            target: '_blank',
            rel: 'noopener noreferrer',
          }),
        };
      },
    },
  });
}
