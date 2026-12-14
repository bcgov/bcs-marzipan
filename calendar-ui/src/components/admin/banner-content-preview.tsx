import type { BannerSettings } from '@corpcal/shared/api/types';
import { AppBanner } from '@/components/layout/AppBanner';

type BannerContentPreviewProps = {
  banner: BannerSettings | null;
  emptyMessage: string;
  contrastWarning?: string | null;
};

export function BannerContentPreview({
  banner,
  emptyMessage,
  contrastWarning,
}: BannerContentPreviewProps) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-slate-500">Preview</p>
      {banner ? (
        <div
          aria-hidden
          className="overflow-hidden rounded-md border border-slate-200"
        >
          <AppBanner
            banner={banner}
            onDismiss={banner.isDismissible ? () => {} : undefined}
          />
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-slate-300 p-4 text-sm text-slate-500">
          {emptyMessage}
        </div>
      )}
      {contrastWarning ? (
        <p className="text-destructive text-sm" role="alert">
          {contrastWarning}
        </p>
      ) : null}
    </div>
  );
}
