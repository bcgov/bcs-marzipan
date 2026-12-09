import { BANNER_PRESET_DEFINITIONS } from '@corpcal/shared';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

import { iconForPresetChange, type BannerFormData } from './banner-admin-form';

type BannerAppearancePreset = BannerFormData['appearancePreset'];

type BannerAppearanceSelectProps = {
  formData: BannerFormData;
  isSystemAdmin: boolean;
  onPatch: (patch: Partial<BannerFormData>) => void;
  onFieldChange: <K extends keyof BannerFormData>(
    key: K,
    value: BannerFormData[K]
  ) => void;
  id?: string;
  className?: string;
  customBackgroundFieldId?: string;
  showCustomColorBelow?: boolean;
  /** Color swatch beside the select (Release time → Custom style). */
  inlineCustomColor?: boolean;
};

export function BannerAppearanceSelect({
  formData,
  isSystemAdmin,
  onPatch,
  onFieldChange,
  id = 'banner-appearance',
  className,
  customBackgroundFieldId = 'banner-custom-bg',
  showCustomColorBelow = true,
  inlineCustomColor = false,
}: BannerAppearanceSelectProps) {
  const showCustomColorPicker =
    formData.appearancePreset === 'custom' && isSystemAdmin;
  const showInlineCustomColor = inlineCustomColor && showCustomColorPicker;
  const showBelowCustomColor =
    showCustomColorBelow && showCustomColorPicker && !inlineCustomColor;
  const presetOptions = isSystemAdmin
    ? [
        ...BANNER_PRESET_DEFINITIONS,
        {
          preset: 'custom' as const,
          label: 'Custom',
          backgroundColor: formData.customBackgroundColor,
        },
      ]
    : BANNER_PRESET_DEFINITIONS.filter((p) => p.preset !== 'custom');

  const handlePresetChange = (value: string) => {
    const preset = value as BannerAppearancePreset;
    const iconPatch = iconForPresetChange(preset, formData);
    onPatch({
      appearancePreset: preset,
      ...iconPatch,
    });
  };

  const appearanceSelect = (
    <Select
      value={formData.appearancePreset}
      onValueChange={handlePresetChange}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Choose appearance" />
      </SelectTrigger>
      <SelectContent>
        {presetOptions.map((preset) => {
          const bg =
            preset.preset === 'custom'
              ? formData.customBackgroundColor
              : preset.backgroundColor;
          return (
            <SelectItem key={preset.preset} value={preset.preset}>
              <span className="flex items-center gap-2">
                <span
                  className="h-3 w-3 shrink-0 rounded"
                  style={{ backgroundColor: bg }}
                  aria-hidden
                />
                {preset.label}
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );

  return (
    <div className={cn('space-y-2', className)}>
      {showInlineCustomColor ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            <Label htmlFor={id}>Appearance</Label>
            {appearanceSelect}
          </div>
          <div className="motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-left-1 flex w-full min-w-28 flex-col gap-2 duration-200 sm:w-auto">
            <Label htmlFor={customBackgroundFieldId} className="block">
              Background
            </Label>
            <Input
              id={customBackgroundFieldId}
              type="color"
              value={formData.customBackgroundColor}
              onChange={(e) =>
                onFieldChange('customBackgroundColor', e.target.value)
              }
              className="border-input h-(--input-height) w-full min-w-28 cursor-pointer rounded-md border p-1 sm:w-32"
            />
          </div>
        </div>
      ) : (
        <>
          <Label htmlFor={id}>Appearance</Label>
          {appearanceSelect}
        </>
      )}

      {showBelowCustomColor ? (
        <div className="space-y-2">
          <Label htmlFor={customBackgroundFieldId}>Background</Label>
          <Input
            id={customBackgroundFieldId}
            type="color"
            value={formData.customBackgroundColor}
            onChange={(e) =>
              onFieldChange('customBackgroundColor', e.target.value)
            }
            className="h-10 w-full max-w-xs cursor-pointer p-1"
          />
        </div>
      ) : null}
    </div>
  );
}
