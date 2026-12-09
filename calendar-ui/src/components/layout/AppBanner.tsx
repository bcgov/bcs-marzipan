import { X } from 'lucide-react';

import { resolveBannerAppearance } from '@corpcal/shared';
import type { BannerSettings } from '@corpcal/shared/api/types';
import { bannerBodyRichTextToHtml } from '@/lib/banner-body-html';
import { cn } from '@/lib/utils';

import { getBannerIconComponent } from './banner-icons';
import { BannerCtaLink } from './BannerCtaLink';

type AppBannerProps = {
  banner: BannerSettings;
  onDismiss?: () => void;
  className?: string;
};

export function AppBanner({ banner, onDismiss, className }: AppBannerProps) {
  const showDismiss = banner.isDismissible && typeof onDismiss === 'function';
  const appearance = resolveBannerAppearance({
    appearancePreset: banner.appearancePreset,
    icon: banner.icon,
    customBackgroundColor: banner.customBackgroundColor,
  });
  const backgroundColor = banner.backgroundColor;
  const textColor = banner.textColor;
  const Icon = getBannerIconComponent(appearance.icon);
  const bodyHtml = bannerBodyRichTextToHtml(banner.bodyRichText);
  const hasActions = Boolean(banner.primaryAction || banner.secondaryAction);

  return (
    <div
      role={appearance.ariaRole}
      aria-live={appearance.ariaRole === 'alert' ? 'assertive' : 'polite'}
      className={cn('w-full', className)}
      style={{
        backgroundColor,
        color: textColor,
        ['--banner-bg' as string]: backgroundColor,
        ['--banner-fg' as string]: textColor,
      }}
    >
      <div className="px-4 py-2 md:px-20">
        <div className="mx-auto flex w-full flex-wrap items-center gap-x-3 gap-y-2">
          {Icon ? (
            <div
              aria-hidden
              className="shrink-0 self-center rounded-full bg-black/10 p-1"
            >
              <Icon className="h-4 w-4" />
            </div>
          ) : null}

          <div
            className={
              'min-w-0 flex-1 basis-48 text-sm leading-snug ' +
              '[&_strong]:font-semibold ' +
              '[&_p]:m-0 [&_p]:inline ' +
              '[&_a]:underline [&_a]:underline-offset-2 ' +
              '[&_a]:!text-[var(--banner-fg)] [&_a:hover]:opacity-90'
            }
            dangerouslySetInnerHTML={{ __html: bodyHtml }}
          />

          {hasActions ? (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              {banner.primaryAction ? (
                <BannerCtaLink action={banner.primaryAction} kind="primary" />
              ) : null}
              {banner.secondaryAction ? (
                <BannerCtaLink
                  action={banner.secondaryAction}
                  kind="secondary"
                />
              ) : null}
            </div>
          ) : null}

          {showDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss banner"
              className="shrink-0 self-center rounded-sm p-1 opacity-80 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{
                outlineColor: textColor,
                color: textColor,
              }}
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
