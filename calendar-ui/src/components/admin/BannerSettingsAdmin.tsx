import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useEffect, useMemo, useState } from 'react';

import {
  PERMISSIONS,
  resolveBannerAppearance,
  SYSTEM_ROLE_IDS,
} from '@corpcal/shared';
import type { BannerSettings } from '@corpcal/shared/api/types';
import { EMPTY_RICH_TEXT_DOC } from '@corpcal/shared/utils';
import { fetchBannerSettings, upsertBannerSettings } from '@/api/bannerApi';
import { AdminSection } from '@/components/admin';
import {
  bannerSettingsToFormData,
  customBannerContrastWarning,
  DEFAULT_BANNER_FORM_DATA,
  formDataToUpsertBody,
  incompleteBannerActionSlotMessage,
  isBannerFormBodyEmpty,
  shouldShowBannerAdminPreview,
  type BannerFormData,
} from '@/components/admin/banner-admin-form';
import { BannerAppearanceIconRow } from '@/components/admin/banner-appearance-icon-row';
import { BannerContentFormSection } from '@/components/admin/banner-content-form-section';
import { BannerContentPreview } from '@/components/admin/banner-content-preview';
import {
  BannerTemplateLoadSelect,
  BannerTemplatesSection,
} from '@/components/admin/BannerTemplatesSection';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ACTIVE_SYSTEM_BANNER_QUERY_KEY } from '@/hooks/useActiveSystemBanner';
import { useAuth } from '@/hooks/useAuth';
import { usePermission } from '@/hooks/usePermissions';
import { showErrorToast, showSuccessToast } from '@/lib/error-toast';
import { focusRequiredField } from '@/lib/form-utils';

function formDataToPreviewBanner(
  formData: BannerFormData,
  bannerSettings: BannerSettings | null | undefined
): BannerSettings | null {
  if (!shouldShowBannerAdminPreview(formData)) {
    return null;
  }

  const bodyRichText = isBannerFormBodyEmpty(formData)
    ? EMPTY_RICH_TEXT_DOC
    : formData.bodyRichText;

  const appearance = resolveBannerAppearance({
    appearancePreset: formData.appearancePreset,
    icon: formData.icon,
    customBackgroundColor:
      formData.appearancePreset === 'custom'
        ? formData.customBackgroundColor
        : null,
  });

  const upsert = formDataToUpsertBody(formData);

  return {
    id: bannerSettings?.id ?? 0,
    isActive: formData.isActive,
    bodyRichText,
    appearancePreset: formData.appearancePreset,
    icon: appearance.icon,
    customBackgroundColor:
      formData.appearancePreset === 'custom'
        ? formData.customBackgroundColor
        : null,
    backgroundColor: appearance.backgroundColor,
    textColor: appearance.textColor,
    primaryAction: upsert.primaryAction,
    secondaryAction: upsert.secondaryAction,
    isDismissible: formData.isDismissible,
    scheduleKind: formData.scheduleKind,
    scheduleStartDate: upsert.scheduleStartDate,
    scheduleEndDate: upsert.scheduleEndDate,
    dailyStartTimeOfDay: upsert.dailyStartTimeOfDay,
    dailyEndTimeOfDay: upsert.dailyEndTimeOfDay,
    createdDateTime:
      bannerSettings?.createdDateTime ?? new Date().toISOString(),
    lastUpdatedDateTime:
      bannerSettings?.lastUpdatedDateTime ?? new Date().toISOString(),
  };
}

export function BannerSettingsAdmin() {
  const canManage = usePermission(PERMISSIONS.SETTINGS.MANAGE_SYSTEM_BANNER);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSystemAdmin = user?.roleId === SYSTEM_ROLE_IDS.SYSTEM_ADMIN;
  const [formData, setFormData] = useState<BannerFormData>(
    DEFAULT_BANNER_FORM_DATA
  );
  const [templateSaveDialogOpen, setTemplateSaveDialogOpen] = useState(false);
  const [templateManageDialogOpen, setTemplateManageDialogOpen] =
    useState(false);

  const {
    data: bannerSettings,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['banner', 'settings'],
    queryFn: fetchBannerSettings,
    enabled: canManage,
    retry: false,
  });

  const initialFormData = useMemo(
    () => bannerSettingsToFormData(bannerSettings ?? null),
    [bannerSettings]
  );

  useEffect(() => {
    setFormData(initialFormData);
  }, [initialFormData]);

  const hasChanges = useMemo(
    () => JSON.stringify(formData) !== JSON.stringify(initialFormData),
    [formData, initialFormData]
  );

  const previewBanner = useMemo(
    () => formDataToPreviewBanner(formData, bannerSettings),
    [bannerSettings, formData]
  );

  const customContrastWarning = useMemo(
    () => customBannerContrastWarning(formData, isSystemAdmin),
    [formData, isSystemAdmin]
  );

  const saveMutation = useMutation({
    mutationFn: (data: BannerFormData) =>
      upsertBannerSettings(formDataToUpsertBody(data)),
    onSuccess: (savedBanner) => {
      queryClient.setQueryData(['banner', 'settings'], savedBanner);
      void queryClient.invalidateQueries({
        queryKey: ACTIVE_SYSTEM_BANNER_QUERY_KEY,
      });
      showSuccessToast('Banner settings saved');
    },
    onError: (err) => {
      showErrorToast(err);
    },
  });

  const handleFieldChange = <K extends keyof BannerFormData>(
    key: K,
    value: BannerFormData[K]
  ) => {
    setFormData((current) => ({
      ...current,
      [key]: value,
    }));
  };

  const handlePatch = (patch: Partial<BannerFormData>) => {
    setFormData((current) => ({
      ...current,
      ...patch,
    }));
  };

  const handleReset = () => {
    setFormData(initialFormData);
  };

  const openSaveTemplateDialog = () => {
    if (isBannerFormBodyEmpty(formData)) {
      toast.error('Add banner message before saving a template');
      return;
    }
    setTemplateSaveDialogOpen(true);
  };

  const handleSave = () => {
    if (formData.bodyRichText === EMPTY_RICH_TEXT_DOC) {
      focusRequiredField('banner-body');
      toast.error('Banner body cannot be empty');
      return;
    }

    const actionSlotError = incompleteBannerActionSlotMessage(
      formData.actionSlots
    );
    if (actionSlotError) {
      toast.error(actionSlotError);
      return;
    }

    const upsert = formDataToUpsertBody(formData);
    if (
      upsert.scheduleKind === 'date_range' &&
      !upsert.scheduleStartDate &&
      !upsert.scheduleEndDate
    ) {
      toast.error('Set at least a start or end date for the date range');
      return;
    }

    if (
      upsert.scheduleKind === 'daily' &&
      (!upsert.dailyStartTimeOfDay || !upsert.dailyEndTimeOfDay)
    ) {
      toast.error('Set daily start and end times');
      return;
    }

    saveMutation.mutate(formData);
  };

  if (!canManage) {
    return null;
  }

  return (
    <AdminSection
      title="System banner"
      description="Dismissible notice banner for all signed-in users."
      sectionId="banner"
      isLoading={isLoading}
      footerAction={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={openSaveTemplateDialog}
            >
              Save as template…
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={handleReset}
              disabled={!hasChanges || saveMutation.isPending}
            >
              Reset
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3">
              <Switch
                id="banner-show-banner"
                checked={formData.isActive}
                onCheckedChange={(checked) =>
                  handleFieldChange('isActive', checked)
                }
              />
              <Label htmlFor="banner-show-banner" className="font-normal">
                Show banner
              </Label>
            </div>
            <Button
              type="button"
              onClick={handleSave}
              disabled={!hasChanges || saveMutation.isPending}
            >
              Save banner
            </Button>
          </div>
        </div>
      }
    >
      {error && (
        <div className="text-destructive mb-4 text-sm">
          Error loading banner settings.
        </div>
      )}

      <div className="mb-6 max-w-md">
        <BannerTemplateLoadSelect
          liveFormData={formData}
          hasUnsavedLiveChanges={hasChanges}
          onLoadTemplate={(next) => {
            setFormData(next);
          }}
          onOpenManage={() => setTemplateManageDialogOpen(true)}
        />
      </div>

      <div className="mb-4">
        <BannerContentPreview
          banner={previewBanner}
          emptyMessage="Add a banner message or button to preview."
          contrastWarning={customContrastWarning}
        />
      </div>

      <div className="mb-6">
        <BannerAppearanceIconRow
          formData={formData}
          isSystemAdmin={isSystemAdmin}
          onPatch={handlePatch}
          onFieldChange={handleFieldChange}
          idPrefix="banner"
        />
      </div>

      <BannerContentFormSection
        formData={formData}
        onFieldChange={handleFieldChange}
        onPatch={handlePatch}
      />

      <BannerTemplatesSection
        liveFormData={formData}
        saveDialogOpen={templateSaveDialogOpen}
        onSaveDialogOpenChange={setTemplateSaveDialogOpen}
        manageDialogOpen={templateManageDialogOpen}
        onManageDialogOpenChange={setTemplateManageDialogOpen}
      />
    </AdminSection>
  );
}
