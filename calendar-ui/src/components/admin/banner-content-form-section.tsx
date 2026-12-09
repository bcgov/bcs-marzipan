import { ChevronDown, X } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';

import {
  BANNER_BODY_PLAIN_TEXT_MAX_LENGTH,
  BANNER_CTA_LABEL_MAX_LENGTH,
} from '@corpcal/shared/schemas';
import { plainTextFromActivityRichField } from '@corpcal/shared/utils';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RequiredFieldIndicator } from '@/components/ui/form';
import { InfoIconButton } from '@/components/ui/info-icon-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { RichTextField } from '@/components/ui/rich-text-field';
import { ScheduledDatePopoverField } from '@/components/ui/scheduled-date-popover-field';
import { TimePicker } from '@/components/ui/time-picker';
import { formatExactDate } from '@/lib/datetime-utils';
import { parseIsoDateLocal } from '@/lib/scheduled-date-presets';
import { cn } from '@/lib/utils';

import {
  isBannerRepeatDailySchedule,
  patchBannerRepeatDaily,
  patchBannerScheduleDate,
  type BannerFormActionSlot,
  type BannerFormData,
} from './banner-admin-form';

type BannerContentFormSectionProps = {
  formData: BannerFormData;
  onFieldChange: <K extends keyof BannerFormData>(
    key: K,
    value: BannerFormData[K]
  ) => void;
  onPatch: (patch: Partial<BannerFormData>) => void;
  includeSchedule?: boolean;
  onRichTextBlur?: () => void;
  bodyFieldId?: string;
};

const SETTINGS_FIELD_LABEL_ROW_CLASS = 'flex min-h-[18px] items-center gap-2';

const ADD_OPTION_BUTTON_CLASS = 'h-auto px-0';

function BannerUrlInfoTrigger(): ReactElement {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <InfoIconButton aria-label="About banner link URLs" />
      </PopoverTrigger>
      <PopoverContent className="max-w-sm text-sm text-slate-700">
        <p className="font-medium text-slate-900">Link URLs</p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>
            In-app: start with <span className="font-mono">/</span> (for example{' '}
            <span className="font-mono">/settings</span>). Opens in this tab.
          </li>
          <li>
            External: use <span className="font-mono">https://</span> or{' '}
            <span className="font-mono">mailto:</span>. Opens in a new tab.
          </li>
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function BannerDismissalInfoTrigger(): ReactElement {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <InfoIconButton aria-label="About dismissing the banner" />
      </PopoverTrigger>
      <PopoverContent className="max-w-sm text-sm text-slate-700">
        <p>
          When someone dismisses the banner, that choice is stored only in their
          browser. If you change and save the banner, they may see it again.
        </p>
      </PopoverContent>
    </Popover>
  );
}

function bannerActionSlotLabelField(index: number): string {
  return index === 0 ? 'Primary button label' : 'Secondary button label';
}

function bannerActionSlotRemoveLabel(index: number): string {
  return index === 0 ? 'Remove primary button' : 'Remove secondary button';
}

function scheduleDateLabel(isoDate: string, placeholder: string): string {
  if (!isoDate.trim()) {
    return placeholder;
  }
  const date = parseIsoDateLocal(isoDate);
  if (!date) {
    return placeholder;
  }
  return formatExactDate(date);
}

export function BannerContentFormSection({
  formData,
  onFieldChange,
  onPatch,
  includeSchedule = true,
  onRichTextBlur = () => {},
  bodyFieldId = 'banner-body',
}: BannerContentFormSectionProps) {
  const [dailyStartTimeOpen, setDailyStartTimeOpen] = useState(false);
  const [dailyEndTimeOpen, setDailyEndTimeOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [scheduleExpanded, setScheduleExpanded] = useState(false);

  const { scheduleKind, scheduleStartDate, scheduleEndDate } = formData;

  useEffect(() => {
    if (
      scheduleKind === 'daily' ||
      Boolean(scheduleStartDate.trim()) ||
      Boolean(scheduleEndDate.trim())
    ) {
      setScheduleExpanded(true);
    }
  }, [scheduleKind, scheduleStartDate, scheduleEndDate]);

  const dismissibleFieldId = `${bodyFieldId}-is-dismissible`;
  const repeatDailyFieldId = `${bodyFieldId}-repeat-daily`;
  const repeatDaily = isBannerRepeatDailySchedule(formData);

  const bodyPlainTextLength = plainTextFromActivityRichField(
    formData.bodyRichText
  ).length;

  const updateActionSlot = (
    index: number,
    patch: Partial<BannerFormActionSlot>
  ) => {
    const next = [...formData.actionSlots];
    next[index] = { ...next[index], ...patch };
    onFieldChange('actionSlots', next);
  };

  const removeActionSlot = (index: number) => {
    onFieldChange(
      'actionSlots',
      formData.actionSlots.filter((_, i) => i !== index)
    );
  };

  const addActionSlot = () => {
    if (formData.actionSlots.length >= 2) {
      return;
    }
    onFieldChange('actionSlots', [
      ...formData.actionSlots,
      { label: '', href: '' },
    ]);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={bodyFieldId}>Banner message</Label>
          <span className="text-xs text-slate-500">
            {bodyPlainTextLength}/{BANNER_BODY_PLAIN_TEXT_MAX_LENGTH}
          </span>
        </div>
        <RichTextField
          id={bodyFieldId}
          name={bodyFieldId}
          value={formData.bodyRichText}
          onChange={(json) => onFieldChange('bodyRichText', json)}
          onBlur={onRichTextBlur}
          editorProfile="banner"
          toolbar="banner"
          maxLength={BANNER_BODY_PLAIN_TEXT_MAX_LENGTH}
          placeholder="Enter the banner message..."
        />
      </div>

      <div className="border-t border-slate-200 pt-2">
        <button
          type="button"
          className="flex w-full cursor-pointer items-center justify-between py-2 text-sm font-medium text-blue-600 hover:text-blue-800"
          onClick={() => setAdvancedOpen((open) => !open)}
          aria-expanded={advancedOpen}
        >
          {advancedOpen ? 'Hide options' : 'More options'}
          <ChevronDown
            className={cn(
              'h-4 w-4 transition-transform',
              advancedOpen && 'rotate-180'
            )}
          />
        </button>

        {advancedOpen ? (
          <div className="space-y-6 pb-2">
            <div className="space-y-3">
              {formData.actionSlots.map((slot, index) => (
                <div key={index}>
                  <div className="grid grid-cols-1 gap-4 gap-y-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:gap-x-4">
                    <Label
                      htmlFor={`${bodyFieldId}-button-${index}-label`}
                      className="lg:col-start-1 lg:row-start-1"
                    >
                      {bannerActionSlotLabelField(index)}
                      <RequiredFieldIndicator className="inline" />
                    </Label>
                    <div
                      className={cn(
                        SETTINGS_FIELD_LABEL_ROW_CLASS,
                        'lg:col-start-2 lg:row-start-1'
                      )}
                    >
                      <Label htmlFor={`${bodyFieldId}-button-${index}-url`}>
                        URL
                        <RequiredFieldIndicator className="inline" />
                      </Label>
                      <BannerUrlInfoTrigger />
                    </div>
                    <Input
                      id={`${bodyFieldId}-button-${index}-label`}
                      className="lg:col-start-1 lg:row-start-2"
                      value={slot.label}
                      maxLength={BANNER_CTA_LABEL_MAX_LENGTH}
                      aria-required
                      onChange={(e) =>
                        updateActionSlot(index, { label: e.target.value })
                      }
                      placeholder="Button label"
                    />
                    <Input
                      id={`${bodyFieldId}-button-${index}-url`}
                      className="lg:col-start-2 lg:row-start-2"
                      value={slot.href}
                      aria-required
                      onChange={(e) =>
                        updateActionSlot(index, { href: e.target.value })
                      }
                      placeholder="/settings or https://example.com"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="shrink-0 lg:col-start-3 lg:row-start-2 lg:self-center"
                      onClick={() => removeActionSlot(index)}
                      aria-label={bannerActionSlotRemoveLabel(index)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
              {formData.actionSlots.length < 2 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={ADD_OPTION_BUTTON_CLASS}
                  onClick={addActionSlot}
                >
                  + Add button
                </Button>
              ) : null}
            </div>

            {includeSchedule ? (
              <div className="border-t border-slate-200 pt-4">
                {scheduleExpanded ? (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Start date</Label>
                        <ScheduledDatePopoverField
                          triggerVariant="form"
                          value={formData.scheduleStartDate}
                          onChange={(iso) =>
                            onPatch(
                              patchBannerScheduleDate(
                                formData,
                                'scheduleStartDate',
                                iso
                              )
                            )
                          }
                          label={scheduleDateLabel(
                            formData.scheduleStartDate,
                            'No start'
                          )}
                          triggerMuted={!formData.scheduleStartDate}
                          popoverTitle="Start date"
                          headerRight={
                            formData.scheduleStartDate ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  onPatch(
                                    patchBannerScheduleDate(
                                      formData,
                                      'scheduleStartDate',
                                      ''
                                    )
                                  )
                                }
                              >
                                Clear
                              </Button>
                            ) : null
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>End date</Label>
                        <ScheduledDatePopoverField
                          triggerVariant="form"
                          value={formData.scheduleEndDate}
                          onChange={(iso) =>
                            onPatch(
                              patchBannerScheduleDate(
                                formData,
                                'scheduleEndDate',
                                iso
                              )
                            )
                          }
                          label={scheduleDateLabel(
                            formData.scheduleEndDate,
                            'No end'
                          )}
                          triggerMuted={!formData.scheduleEndDate}
                          popoverTitle="End date"
                          headerRight={
                            formData.scheduleEndDate ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  onPatch(
                                    patchBannerScheduleDate(
                                      formData,
                                      'scheduleEndDate',
                                      ''
                                    )
                                  )
                                }
                              >
                                Clear
                              </Button>
                            ) : null
                          }
                        />
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <Checkbox
                        id={repeatDailyFieldId}
                        checked={repeatDaily}
                        onCheckedChange={(checked) =>
                          onPatch(
                            patchBannerRepeatDaily(formData, checked === true)
                          )
                        }
                      />
                      <Label
                        htmlFor={repeatDailyFieldId}
                        className="cursor-pointer text-sm font-medium text-slate-900"
                      >
                        Daily window
                      </Label>
                    </div>

                    {repeatDaily ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Daily start</Label>
                          <TimePicker
                            ariaLabel="Daily banner start time"
                            value={formData.dailyStartTimeOfDay}
                            onChange={(value) =>
                              onFieldChange(
                                'dailyStartTimeOfDay',
                                value ?? formData.dailyStartTimeOfDay
                              )
                            }
                            popoverOpen={dailyStartTimeOpen}
                            onPopoverOpenChange={setDailyStartTimeOpen}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Daily end</Label>
                          <TimePicker
                            ariaLabel="Daily banner end time"
                            value={formData.dailyEndTimeOfDay}
                            onChange={(value) =>
                              onFieldChange(
                                'dailyEndTimeOfDay',
                                value ?? formData.dailyEndTimeOfDay
                              )
                            }
                            popoverOpen={dailyEndTimeOpen}
                            onPopoverOpenChange={setDailyEndTimeOpen}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={ADD_OPTION_BUTTON_CLASS}
                    onClick={() => setScheduleExpanded(true)}
                  >
                    + Schedule
                  </Button>
                )}
              </div>
            ) : null}

            <div className="flex items-start gap-3 border-t border-slate-200 pt-4">
              <Checkbox
                id={dismissibleFieldId}
                checked={formData.isDismissible}
                onCheckedChange={(checked) =>
                  onFieldChange('isDismissible', checked === true)
                }
              />
              <div className={SETTINGS_FIELD_LABEL_ROW_CLASS}>
                <Label
                  htmlFor={dismissibleFieldId}
                  className="cursor-pointer text-sm font-medium text-slate-900"
                >
                  Dismissible
                </Label>
                <BannerDismissalInfoTrigger />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
