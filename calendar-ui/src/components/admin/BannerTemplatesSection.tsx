import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import { useState } from 'react';

import { SYSTEM_ROLE_IDS } from '@corpcal/shared';
import type {
  CreateSystemBannerTemplateBody,
  SystemBannerTemplate,
} from '@corpcal/shared/api/types';
import {
  SYSTEM_BANNER_TEMPLATE_MAX_COUNT,
  SYSTEM_BANNER_TEMPLATE_NAME_MAX_LENGTH,
} from '@corpcal/shared/schemas';
import {
  createBannerTemplate,
  deleteBannerTemplate,
  fetchBannerTemplates,
  updateBannerTemplate,
} from '@/api/bannerApi';
import {
  customBannerContrastWarning,
  formDataToTemplateContent,
  incompleteBannerActionSlotMessage,
  isBannerFormBodyEmpty,
  templateToFormData,
  templateToFormDataForEdit,
  type BannerFormData,
} from '@/components/admin/banner-admin-form';
import { BannerAppearanceIconRow } from '@/components/admin/banner-appearance-icon-row';
import { BannerContentFormSection } from '@/components/admin/banner-content-form-section';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { showErrorToast, showSuccessToast } from '@/lib/error-toast';

type BannerTemplateLoadSelectProps = {
  liveFormData: BannerFormData;
  hasUnsavedLiveChanges: boolean;
  onLoadTemplate: (next: BannerFormData) => void;
  onOpenManage: () => void;
  className?: string;
};

function formatUpdatedAt(iso: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export function BannerTemplateLoadSelect({
  liveFormData,
  hasUnsavedLiveChanges,
  onLoadTemplate,
  onOpenManage,
  className,
}: BannerTemplateLoadSelectProps) {
  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['banner', 'templates'],
    queryFn: fetchBannerTemplates,
  });

  const handleLoad = (template: SystemBannerTemplate) => {
    if (hasUnsavedLiveChanges) {
      const confirmed = window.confirm(
        'Discard unsaved banner changes and load this template into the editor?'
      );
      if (!confirmed) {
        return;
      }
    }
    onLoadTemplate(templateToFormData(template, liveFormData));
    showSuccessToast('Template loaded. Save banner to apply.');
  };

  const loadPlaceholder = isLoading
    ? 'Loading templates…'
    : templates.length === 0
      ? 'No saved templates'
      : 'Load template…';

  return (
    <div className={className}>
      <div className="space-y-2">
        <Label htmlFor="banner-load-template">Template</Label>
        <div className="flex w-full">
          <div className="min-w-0 flex-1">
            <Select
              disabled={isLoading || templates.length === 0}
              value=""
              onValueChange={(templateId) => {
                const template = templates.find(
                  (entry) => String(entry.id) === templateId
                );
                if (template) {
                  handleLoad(template);
                }
              }}
            >
              <SelectTrigger
                id="banner-load-template"
                className="w-full rounded-r-none border-r-0 focus-visible:z-10"
              >
                <SelectValue placeholder={loadPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {templates.map((template) => (
                  <SelectItem key={template.id} value={String(template.id)}>
                    {template.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            size="input"
            className="shrink-0 rounded-l-none border-l-0 px-3 focus-visible:z-10"
            onClick={onOpenManage}
          >
            Manage
          </Button>
        </div>
      </div>
    </div>
  );
}

type BannerTemplatesSectionProps = {
  liveFormData: BannerFormData;
  saveDialogOpen: boolean;
  onSaveDialogOpenChange: (open: boolean) => void;
  manageDialogOpen: boolean;
  onManageDialogOpenChange: (open: boolean) => void;
};

export function BannerTemplatesSection({
  liveFormData,
  saveDialogOpen,
  onSaveDialogOpenChange,
  manageDialogOpen,
  onManageDialogOpenChange,
}: BannerTemplatesSectionProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isSystemAdmin = user?.roleId === SYSTEM_ROLE_IDS.SYSTEM_ADMIN;

  const [saveName, setSaveName] = useState('');
  const [editTemplate, setEditTemplate] = useState<SystemBannerTemplate | null>(
    null
  );
  const [editFormData, setEditFormData] = useState<BannerFormData | null>(null);
  const [editName, setEditName] = useState('');
  const [managePanel, setManagePanel] = useState<'list' | 'edit' | 'delete'>(
    'list'
  );
  const [deleteTarget, setDeleteTarget] = useState<SystemBannerTemplate | null>(
    null
  );

  const resetManagePanel = () => {
    setManagePanel('list');
    setEditTemplate(null);
    setEditFormData(null);
    setDeleteTarget(null);
  };

  const handleManageOpenChange = (open: boolean) => {
    onManageDialogOpenChange(open);
    if (!open) {
      resetManagePanel();
    }
  };

  const editTemplateContrastWarning =
    editFormData !== null
      ? customBannerContrastWarning(editFormData, isSystemAdmin)
      : null;

  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['banner', 'templates'],
    queryFn: fetchBannerTemplates,
  });

  const createMutation = useMutation({
    mutationFn: (body: CreateSystemBannerTemplateBody) =>
      createBannerTemplate(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['banner', 'templates'] });
      onSaveDialogOpenChange(false);
      setSaveName('');
      showSuccessToast('Template saved');
    },
    onError: (err) => showErrorToast(err),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: number;
      body: CreateSystemBannerTemplateBody;
    }) => updateBannerTemplate(id, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['banner', 'templates'] });
      setManagePanel('list');
      setEditTemplate(null);
      setEditFormData(null);
      showSuccessToast('Template updated');
    },
    onError: (err) => showErrorToast(err),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteBannerTemplate(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['banner', 'templates'] });
      setManagePanel('list');
      setDeleteTarget(null);
      showSuccessToast('Template deleted');
    },
    onError: (err) => showErrorToast(err),
  });

  const handleSaveTemplate = () => {
    const trimmed = saveName.trim();
    if (!trimmed) {
      toast.error('Template name is required');
      return;
    }
    const actionSlotError = incompleteBannerActionSlotMessage(
      liveFormData.actionSlots
    );
    if (actionSlotError) {
      toast.error(actionSlotError);
      return;
    }
    createMutation.mutate({
      name: trimmed,
      ...formDataToTemplateContent(liveFormData),
    });
  };

  const openEdit = (template: SystemBannerTemplate) => {
    const form = templateToFormDataForEdit(template);
    setEditTemplate(template);
    setEditFormData(form);
    setEditName(template.name);
    setManagePanel('edit');
  };

  const openDelete = (template: SystemBannerTemplate) => {
    setDeleteTarget(template);
    setManagePanel('delete');
  };

  const handleEditFieldChange = <K extends keyof BannerFormData>(
    key: K,
    value: BannerFormData[K]
  ) => {
    setEditFormData((current) =>
      current
        ? {
            ...current,
            [key]: value,
          }
        : current
    );
  };

  const handleUpdateTemplate = () => {
    if (!editTemplate || !editFormData) {
      return;
    }
    const trimmed = editName.trim();
    if (!trimmed) {
      toast.error('Template name is required');
      return;
    }
    if (isBannerFormBodyEmpty(editFormData)) {
      toast.error('Banner body cannot be empty');
      return;
    }
    const actionSlotError = incompleteBannerActionSlotMessage(
      editFormData.actionSlots
    );
    if (actionSlotError) {
      toast.error(actionSlotError);
      return;
    }
    updateMutation.mutate({
      id: editTemplate.id,
      body: {
        name: trimmed,
        ...formDataToTemplateContent(editFormData),
      },
    });
  };

  return (
    <>
      <Dialog open={manageDialogOpen} onOpenChange={handleManageOpenChange}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          {managePanel === 'list' ? (
            <>
              <DialogHeader>
                <DialogTitle>Saved templates</DialogTitle>
              </DialogHeader>
              <p className="text-sm text-slate-600">
                {templates.length}/{SYSTEM_BANNER_TEMPLATE_MAX_COUNT} templates.
                Load templates from the dropdown in the banner editor.
              </p>
              {isLoading ? (
                <p className="text-sm text-slate-600">Loading templates…</p>
              ) : templates.length === 0 ? (
                <p className="text-sm text-slate-600">
                  No saved templates yet. Use Save as template in the banner
                  footer.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="pr-3 pb-2 font-medium">Name</th>
                        <th className="pr-3 pb-2 font-medium">Updated</th>
                        <th className="pb-2 font-medium">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {templates.map((template) => (
                        <tr
                          key={template.id}
                          className="border-b border-slate-100 last:border-0"
                        >
                          <td className="py-2 pr-3 font-medium text-slate-900">
                            {template.name}
                          </td>
                          <td className="py-2 pr-3 text-slate-600">
                            {formatUpdatedAt(template.lastUpdatedDateTime)}
                          </td>
                          <td className="py-2">
                            <div className="flex flex-wrap justify-end gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => openEdit(template)}
                              >
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => openDelete(template)}
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}

          {managePanel === 'edit' ? (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="-ml-2 h-8 px-2"
                    onClick={resetManagePanel}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden />
                    Templates
                  </Button>
                </div>
                <DialogTitle>Edit template</DialogTitle>
              </DialogHeader>
              {editFormData ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="banner-template-edit-name">Name</Label>
                    <Input
                      id="banner-template-edit-name"
                      value={editName}
                      maxLength={SYSTEM_BANNER_TEMPLATE_NAME_MAX_LENGTH}
                      onChange={(e) => setEditName(e.target.value)}
                    />
                  </div>
                  <BannerAppearanceIconRow
                    formData={editFormData}
                    isSystemAdmin={isSystemAdmin}
                    onPatch={(patch) =>
                      setEditFormData((current) =>
                        current ? { ...current, ...patch } : current
                      )
                    }
                    onFieldChange={handleEditFieldChange}
                    idPrefix="banner-template-edit"
                  />
                  {editTemplateContrastWarning ? (
                    <p className="text-destructive text-sm" role="alert">
                      {editTemplateContrastWarning}
                    </p>
                  ) : null}
                  <BannerContentFormSection
                    formData={editFormData}
                    onFieldChange={handleEditFieldChange}
                    onPatch={(patch) =>
                      setEditFormData((current) =>
                        current ? { ...current, ...patch } : current
                      )
                    }
                    includeSchedule={false}
                    bodyFieldId="banner-template-edit-body"
                  />
                </div>
              ) : null}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetManagePanel}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleUpdateTemplate}
                  disabled={updateMutation.isPending}
                >
                  Save template
                </Button>
              </DialogFooter>
            </>
          ) : null}

          {managePanel === 'delete' ? (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="-ml-2 h-8 px-2"
                    onClick={resetManagePanel}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden />
                    Templates
                  </Button>
                </div>
                <DialogTitle>Delete template?</DialogTitle>
              </DialogHeader>
              <p className="text-sm text-slate-700">
                Delete &ldquo;{deleteTarget?.name}&rdquo;? This cannot be
                undone.
              </p>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetManagePanel}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    if (deleteTarget) {
                      deleteMutation.mutate(deleteTarget.id);
                    }
                  }}
                >
                  Delete
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={saveDialogOpen} onOpenChange={onSaveDialogOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save as template</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="banner-template-save-name">Name</Label>
            <Input
              id="banner-template-save-name"
              value={saveName}
              maxLength={SYSTEM_BANNER_TEMPLATE_NAME_MAX_LENGTH}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="e.g. Scheduled maintenance"
            />
            <p className="text-sm text-slate-600">
              Saves message, appearance, actions, and dismissal from the current
              editor. Schedule and active status are not included.
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onSaveDialogOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveTemplate}
              disabled={createMutation.isPending}
            >
              Save template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
