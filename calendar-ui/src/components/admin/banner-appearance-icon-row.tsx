import { getBannerPresetDefinition } from '@corpcal/shared';
import { BannerAppearanceSelect } from '@/components/admin/banner-appearance-select';
import { BannerIconSelect } from '@/components/admin/banner-icon-select';

import type { BannerFormData } from './banner-admin-form';

type BannerAppearanceIconRowProps = {
  formData: BannerFormData;
  isSystemAdmin: boolean;
  onPatch: (patch: Partial<BannerFormData>) => void;
  onFieldChange: <K extends keyof BannerFormData>(
    key: K,
    value: BannerFormData[K]
  ) => void;
  idPrefix?: string;
  className?: string;
};

export function BannerAppearanceIconRow({
  formData,
  isSystemAdmin,
  onPatch,
  onFieldChange,
  idPrefix = 'banner',
  className,
}: BannerAppearanceIconRowProps) {
  const appearanceId = `${idPrefix}-appearance`;
  const customBackgroundFieldId = `${idPrefix}-custom-bg`;
  const iconId = `${idPrefix}-icon`;

  const presetDefaultIcon =
    formData.appearancePreset === 'custom'
      ? null
      : getBannerPresetDefinition(formData.appearancePreset).defaultIcon;

  return (
    <div className={className}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <BannerAppearanceSelect
          formData={formData}
          isSystemAdmin={isSystemAdmin}
          onPatch={onPatch}
          onFieldChange={onFieldChange}
          id={appearanceId}
          customBackgroundFieldId={customBackgroundFieldId}
          inlineCustomColor
          showCustomColorBelow={false}
        />
        <BannerIconSelect
          formData={formData}
          presetDefaultIcon={presetDefaultIcon}
          onPatch={onPatch}
          id={iconId}
        />
      </div>
    </div>
  );
}
