import {
  BANNER_ICON_CATALOG,
  isBannerIconKey,
  type BannerIconKey,
} from '@corpcal/shared';
import { getBannerIconComponent } from '@/components/layout/banner-icons';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

import type { BannerFormData } from './banner-admin-form';

function iconOptionLabel(key: BannerIconKey): string {
  if (key === 'none') {
    return 'None';
  }
  return BANNER_ICON_CATALOG.find((entry) => entry.key === key)?.label ?? key;
}

function IconOptionContent({ iconKey }: { iconKey: BannerIconKey }) {
  const Icon = iconKey === 'none' ? null : getBannerIconComponent(iconKey);
  return (
    <span className="flex items-center gap-2">
      {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {iconOptionLabel(iconKey)}
    </span>
  );
}

type BannerIconSelectProps = {
  formData: BannerFormData;
  presetDefaultIcon: BannerIconKey | null;
  onPatch: (patch: Partial<BannerFormData>) => void;
  id?: string;
  className?: string;
};

export function BannerIconSelect({
  formData,
  presetDefaultIcon,
  onPatch,
  id = 'banner-icon',
  className,
}: BannerIconSelectProps) {
  const handleValueChange = (value: string) => {
    if (!isBannerIconKey(value)) {
      return;
    }
    onPatch({ icon: value, iconManuallySet: true });
  };

  return (
    <div className={cn('space-y-2', className)}>
      <Label htmlFor={id}>Icon</Label>
      <Select value={formData.icon} onValueChange={handleValueChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Choose icon" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">
            <IconOptionContent iconKey="none" />
          </SelectItem>
          {BANNER_ICON_CATALOG.map((entry) => (
            <SelectItem key={entry.key} value={entry.key}>
              <IconOptionContent iconKey={entry.key} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {presetDefaultIcon && formData.iconManuallySet ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-auto px-0 text-sm"
          onClick={() =>
            onPatch({
              icon: presetDefaultIcon,
              iconManuallySet: false,
            })
          }
        >
          Use appearance preset default
        </Button>
      ) : null}
    </div>
  );
}
