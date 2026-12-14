import {
  bannerContrastWarning,
  DEFAULT_BANNER_CUSTOM_BACKGROUND_COLOR,
  deriveBannerLinkKind,
  getBannerPresetDefinition,
  normalizeBannerAppearancePreset,
  resolveBannerIconKey,
  type BannerAppearancePresetValue,
  type BannerIconKey,
  type BannerScheduleKind,
} from '@corpcal/shared';
import type {
  BannerAction,
  BannerSettings,
  BannerTemplateContent,
  SystemBannerTemplate,
  UpsertBannerSettingsBody,
} from '@corpcal/shared/api/types';
import {
  contrastingBlackOrWhiteForegroundHex,
  EMPTY_RICH_TEXT_DOC,
} from '@corpcal/shared/utils';

export const DEFAULT_BODY_RICH_TEXT = JSON.stringify({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'Important notice for signed-in users.',
        },
      ],
    },
  ],
});

export type BannerFormActionSlot = {
  label: string;
  href: string;
};

export type BannerFormData = {
  isActive: boolean;
  bodyRichText: string;
  appearancePreset: BannerAppearancePresetValue;
  icon: BannerIconKey;
  iconManuallySet: boolean;
  customBackgroundColor: string;
  actionSlots: BannerFormActionSlot[];
  isDismissible: boolean;
  scheduleKind: BannerScheduleKind;
  scheduleStartDate: string;
  scheduleEndDate: string;
  dailyStartTimeOfDay: string;
  dailyEndTimeOfDay: string;
};

export const DEFAULT_BANNER_FORM_DATA: BannerFormData = {
  isActive: false,
  bodyRichText: DEFAULT_BODY_RICH_TEXT,
  appearancePreset: 'brand',
  icon: 'info',
  iconManuallySet: false,
  customBackgroundColor: DEFAULT_BANNER_CUSTOM_BACKGROUND_COLOR,
  actionSlots: [],
  isDismissible: true,
  scheduleKind: 'none',
  scheduleStartDate: '',
  scheduleEndDate: '',
  dailyStartTimeOfDay: '09:00',
  dailyEndTimeOfDay: '17:00',
};

export function customBannerContrastWarning(
  formData: BannerFormData,
  isSystemAdmin: boolean
): string | null {
  if (formData.appearancePreset !== 'custom' || !isSystemAdmin) {
    return null;
  }
  return bannerContrastWarning(
    formData.customBackgroundColor,
    contrastingBlackOrWhiteForegroundHex(formData.customBackgroundColor)
  );
}

function actionSlotsFromBanner(
  primary: BannerAction | null,
  secondary: BannerAction | null
): BannerFormActionSlot[] {
  const slots: BannerFormActionSlot[] = [];
  if (primary) {
    slots.push({ label: primary.label, href: primary.href });
  }
  if (secondary) {
    slots.push({ label: secondary.label, href: secondary.href });
  }
  return slots;
}

function isIconManuallySetForPreset(
  appearancePreset: BannerAppearancePresetValue,
  icon: BannerIconKey
): boolean {
  if (appearancePreset === 'custom') {
    return icon !== 'none';
  }
  const preset = getBannerPresetDefinition(appearancePreset);
  const resolved = resolveBannerIconKey(appearancePreset, icon);
  return resolved !== preset.defaultIcon;
}

export function bannerSettingsToFormData(
  banner: BannerSettings | null
): BannerFormData {
  if (!banner) {
    return DEFAULT_BANNER_FORM_DATA;
  }

  return {
    isActive: banner.isActive,
    bodyRichText: banner.bodyRichText,
    appearancePreset: normalizeBannerAppearancePreset(banner.appearancePreset),
    icon: banner.icon,
    iconManuallySet: isIconManuallySetForPreset(
      normalizeBannerAppearancePreset(banner.appearancePreset),
      banner.icon
    ),
    customBackgroundColor:
      banner.customBackgroundColor ?? DEFAULT_BANNER_CUSTOM_BACKGROUND_COLOR,
    actionSlots: actionSlotsFromBanner(
      banner.primaryAction,
      banner.secondaryAction
    ),
    isDismissible: banner.isDismissible,
    scheduleKind: banner.scheduleKind,
    scheduleStartDate: banner.scheduleStartDate ?? '',
    scheduleEndDate: banner.scheduleEndDate ?? '',
    dailyStartTimeOfDay: banner.dailyStartTimeOfDay ?? '09:00',
    dailyEndTimeOfDay: banner.dailyEndTimeOfDay ?? '17:00',
  };
}

export function isBannerRepeatDailySchedule(form: BannerFormData): boolean {
  return form.scheduleKind === 'daily';
}

export function isBannerScheduleConfigured(form: BannerFormData): boolean {
  return (
    form.scheduleKind === 'daily' ||
    Boolean(form.scheduleStartDate.trim()) ||
    Boolean(form.scheduleEndDate.trim())
  );
}

export function resolveBannerScheduleKindFromDates(
  scheduleStartDate: string,
  scheduleEndDate: string
): Extract<BannerScheduleKind, 'none' | 'date_range'> {
  const hasDates = Boolean(scheduleStartDate.trim() || scheduleEndDate.trim());
  return hasDates ? 'date_range' : 'none';
}

export function patchBannerRepeatDaily(
  form: BannerFormData,
  enabled: boolean
): Partial<BannerFormData> {
  if (enabled) {
    return { scheduleKind: 'daily' };
  }
  return {
    scheduleKind: resolveBannerScheduleKindFromDates(
      form.scheduleStartDate,
      form.scheduleEndDate
    ),
  };
}

export function patchBannerScheduleDate(
  form: BannerFormData,
  field: 'scheduleStartDate' | 'scheduleEndDate',
  value: string
): Partial<BannerFormData> {
  const scheduleStartDate =
    field === 'scheduleStartDate' ? value : form.scheduleStartDate;
  const scheduleEndDate =
    field === 'scheduleEndDate' ? value : form.scheduleEndDate;

  if (form.scheduleKind === 'daily') {
    return { [field]: value };
  }

  return {
    [field]: value,
    scheduleKind: resolveBannerScheduleKindFromDates(
      scheduleStartDate,
      scheduleEndDate
    ),
  };
}

type NormalizedBannerSchedule = {
  scheduleKind: BannerScheduleKind;
  scheduleStartDate: string | null;
  scheduleEndDate: string | null;
  dailyStartTimeOfDay: string | null;
  dailyEndTimeOfDay: string | null;
};

export function normalizeBannerFormSchedule(
  formData: BannerFormData
): NormalizedBannerSchedule {
  const scheduleStartDate = formData.scheduleStartDate.trim() || null;
  const scheduleEndDate = formData.scheduleEndDate.trim() || null;

  if (formData.scheduleKind === 'daily') {
    return {
      scheduleKind: 'daily',
      scheduleStartDate,
      scheduleEndDate,
      dailyStartTimeOfDay: formData.dailyStartTimeOfDay.trim() || null,
      dailyEndTimeOfDay: formData.dailyEndTimeOfDay.trim() || null,
    };
  }

  const scheduleKind = resolveBannerScheduleKindFromDates(
    formData.scheduleStartDate,
    formData.scheduleEndDate
  );

  return {
    scheduleKind,
    scheduleStartDate: scheduleKind === 'none' ? null : scheduleStartDate,
    scheduleEndDate: scheduleKind === 'none' ? null : scheduleEndDate,
    dailyStartTimeOfDay: null,
    dailyEndTimeOfDay: null,
  };
}

/** Returns a user-facing error when a CTA slot has only label or only URL. */
export function incompleteBannerActionSlotMessage(
  actionSlots: BannerFormActionSlot[]
): string | null {
  for (const [index, slot] of actionSlots.entries()) {
    const hasLabel = Boolean(slot.label.trim());
    const hasHref = Boolean(slot.href.trim());
    if (hasLabel !== hasHref) {
      return `Complete label and URL for button ${index + 1}`;
    }
  }
  return null;
}

export function buildBannerActionFromSlot(
  slot: BannerFormActionSlot | undefined
): BannerAction | null {
  if (!slot) {
    return null;
  }
  const trimmedLabel = slot.label.trim();
  const trimmedHref = slot.href.trim();
  if (!trimmedLabel || !trimmedHref) {
    return null;
  }
  return {
    label: trimmedLabel,
    href: trimmedHref,
    linkKind: deriveBannerLinkKind(trimmedHref),
  };
}

export function formDataToUpsertBody(
  formData: BannerFormData
): UpsertBannerSettingsBody {
  const isCustom = formData.appearancePreset === 'custom';

  const schedule = normalizeBannerFormSchedule(formData);

  return {
    isActive: formData.isActive,
    bodyRichText: formData.bodyRichText,
    appearancePreset: formData.appearancePreset,
    icon: formData.icon,
    customBackgroundColor: isCustom ? formData.customBackgroundColor : null,
    primaryAction: buildBannerActionFromSlot(formData.actionSlots[0]),
    secondaryAction: buildBannerActionFromSlot(formData.actionSlots[1]),
    isDismissible: formData.isDismissible,
    ...schedule,
  };
}

export function formDataToTemplateContent(
  formData: BannerFormData
): BannerTemplateContent {
  const isCustom = formData.appearancePreset === 'custom';

  return {
    bodyRichText: formData.bodyRichText,
    appearancePreset: formData.appearancePreset,
    icon: formData.icon,
    customBackgroundColor: isCustom ? formData.customBackgroundColor : null,
    primaryAction: buildBannerActionFromSlot(formData.actionSlots[0]),
    secondaryAction: buildBannerActionFromSlot(formData.actionSlots[1]),
    isDismissible: formData.isDismissible,
  };
}

export function templateToFormData(
  template: SystemBannerTemplate,
  current: BannerFormData
): BannerFormData {
  return {
    ...current,
    bodyRichText: template.bodyRichText,
    appearancePreset: normalizeBannerAppearancePreset(
      template.appearancePreset
    ),
    icon: template.icon,
    iconManuallySet: isIconManuallySetForPreset(
      template.appearancePreset,
      template.icon
    ),
    customBackgroundColor:
      template.customBackgroundColor ?? DEFAULT_BANNER_CUSTOM_BACKGROUND_COLOR,
    actionSlots: actionSlotsFromBanner(
      template.primaryAction,
      template.secondaryAction
    ),
    isDismissible: template.isDismissible,
  };
}

export function templateToFormDataForEdit(
  template: SystemBannerTemplate
): BannerFormData {
  return templateToFormData(template, {
    ...DEFAULT_BANNER_FORM_DATA,
    isActive: false,
    scheduleKind: 'none',
    scheduleStartDate: '',
    scheduleEndDate: '',
  });
}

export function isBannerFormBodyEmpty(formData: BannerFormData): boolean {
  return formData.bodyRichText === EMPTY_RICH_TEXT_DOC;
}

export function iconForPresetChange(
  nextPreset: BannerAppearancePresetValue,
  current: BannerFormData
): Pick<BannerFormData, 'icon' | 'iconManuallySet'> {
  if (current.iconManuallySet) {
    return { icon: current.icon, iconManuallySet: true };
  }
  if (nextPreset === 'custom') {
    return { icon: current.icon, iconManuallySet: current.iconManuallySet };
  }
  return {
    icon: getBannerPresetDefinition(nextPreset).defaultIcon,
    iconManuallySet: false,
  };
}

export function hasCompleteBannerActionSlot(
  slot: BannerFormActionSlot | undefined
): boolean {
  if (!slot) {
    return false;
  }
  return Boolean(slot.label.trim() && slot.href.trim());
}

export function shouldShowBannerAdminPreview(
  formData: BannerFormData
): boolean {
  if (!isBannerFormBodyEmpty(formData)) {
    return true;
  }
  return formData.actionSlots.some(hasCompleteBannerActionSlot);
}
