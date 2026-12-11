import { useFormContext, type UseFormReturn } from 'react-hook-form';
import { useMemo } from 'react';

import {
  ACTIVITY_BRIEF_RICH_TEXT_MAX_LENGTH,
  type ActivityFormData,
} from '@corpcal/shared/schemas';
import { Checkbox } from '@/components/ui/checkbox';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { RichTextField } from '@/components/ui/rich-text-field';
import {
  lookAheadSectionNoneOption,
  lookAheadStatusOptions,
} from '@/constants/form-options';
import {
  handleLookAheadSectionUserChange,
  useAutomaticLookAheadSection,
} from '@/hooks/useAutomaticLookAheadSection';
import {
  findLongTermOutlookSectionRow,
  rowsToSectionOptions,
  useLookAheadSectionRows,
} from '@/hooks/useLookAheadSectionRows';
import {
  lookAheadSectionRadioDisplayValue,
  lookAheadStatusFormValue,
  optionalRadioDisplayValue,
} from '@/lib/activity-form-coerce-value';
import { getActivityFieldLabel } from '@/lib/activity-form-labels';
import { ACTIVITY_FORM_SECTION_LABELS } from '@/lib/activity-form-section-labels';
import { setActivityFormFieldValue } from '@/lib/activity-form-set-field';

import { useActivityEdit } from '../activity-edit-context';
import { ActivityFieldScopePermissionTooltip } from '../activity-field-scope-permission-tooltip';
import { ActivityFieldInfoIcon } from '../activity-info-icon-settings-context';
import { useActivityFieldScopeControl } from '../use-activity-field-scope-control';
import { ActivityFormSection } from './ActivityFormSection';

function LookAheadSectionSwatch({ color }: { color: string | null }) {
  if (!color) return null;
  return (
    <span
      aria-hidden
      className="border-border inline-block size-3 shrink-0 rounded-sm border"
      style={{ backgroundColor: color }}
    />
  );
}

export const ActivityLookAheadSection: React.FC = () => {
  const { canViewFieldScope } = useActivityEdit();
  const canViewLookAhead = canViewFieldScope?.('lookAhead') ?? false;
  const lookAheadScope = useActivityFieldScopeControl('lookAhead');
  const form = useFormContext<ActivityFormData>();
  const { rows: lookAheadSectionRows } = useLookAheadSectionRows();
  const lookAheadSectionOptions = useMemo(
    () => rowsToSectionOptions(lookAheadSectionRows),
    [lookAheadSectionRows]
  );
  const longTermRow = useMemo(
    () => findLongTermOutlookSectionRow(lookAheadSectionRows),
    [lookAheadSectionRows]
  );
  const { automaticSection, isManualOverride, resetToAutomatic } =
    useAutomaticLookAheadSection();

  if (!canViewLookAhead) {
    return null;
  }

  const onSectionUserChange = (value: string) => {
    handleLookAheadSectionUserChange(
      form as UseFormReturn<ActivityFormData>,
      value,
      automaticSection
    );
  };

  return (
    <ActivityFormSection title={ACTIVITY_FORM_SECTION_LABELS.lookAhead}>
      <FormField
        control={form.control}
        name="executiveSummary"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              <>
                {getActivityFieldLabel(field.name)}
                <ActivityFieldInfoIcon
                  fieldKey="executiveSummary"
                  ariaLabel="About executive summary"
                />
              </>
            </FormLabel>
            <ActivityFieldScopePermissionTooltip scope="lookAhead">
              <FormControl>
                <RichTextField
                  name={field.name}
                  value={field.value ?? ''}
                  onChange={(json) =>
                    setActivityFormFieldValue(form, field.name, json)
                  }
                  onBlur={field.onBlur}
                  maxLength={ACTIVITY_BRIEF_RICH_TEXT_MAX_LENGTH}
                  readOnly={lookAheadScope.readOnly}
                  disabled={lookAheadScope.fieldScopeDisabled}
                  data-field={field.name}
                />
              </FormControl>
            </ActivityFieldScopePermissionTooltip>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="lookAheadStatus"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              <>
                {getActivityFieldLabel(field.name)}
                <ActivityFieldInfoIcon
                  fieldKey="lookAheadStatus"
                  ariaLabel="About Look Ahead status"
                />
              </>
            </FormLabel>
            <ActivityFieldScopePermissionTooltip scope="lookAhead">
              <FormControl data-field={field.name}>
                <RadioGroup
                  readOnly={lookAheadScope.readOnly}
                  disabled={lookAheadScope.fieldScopeDisabled}
                  onValueChange={(value) =>
                    setActivityFormFieldValue(
                      form,
                      field.name,
                      lookAheadStatusFormValue(value)
                    )
                  }
                  value={optionalRadioDisplayValue(field.value)}
                  className="flex flex-row space-x-4"
                >
                  {lookAheadStatusOptions.map((option) => (
                    <div
                      key={option.value}
                      className="flex items-center space-x-2"
                    >
                      <RadioGroupItem
                        value={option.value}
                        id={`status-${option.value}`}
                      />
                      <Label
                        htmlFor={`status-${option.value}`}
                        className="cursor-pointer font-normal"
                      >
                        {option.label}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </FormControl>
            </ActivityFieldScopePermissionTooltip>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="lookAheadSection"
        render={({ field }) => (
          <FormItem>
            <div className="flex w-full items-center justify-between gap-3">
              <FormLabel className="min-w-0 flex-1">
                <>
                  {getActivityFieldLabel(field.name)}
                  <ActivityFieldInfoIcon
                    fieldKey="lookAheadSection"
                    ariaLabel="About Look Ahead section"
                  />
                </>
              </FormLabel>
              {isManualOverride ? (
                <button
                  type="button"
                  className="text-primary shrink-0 text-sm underline-offset-4 hover:underline disabled:pointer-events-none disabled:opacity-50"
                  onClick={resetToAutomatic}
                  disabled={lookAheadScope.fieldScopeDisabled}
                >
                  Use default section
                </button>
              ) : null}
            </div>
            <ActivityFieldScopePermissionTooltip scope="lookAhead">
              <FormControl data-field={field.name}>
                <div className="flex flex-row flex-wrap gap-x-4 gap-y-2">
                  <RadioGroup
                    readOnly={lookAheadScope.readOnly}
                    disabled={lookAheadScope.fieldScopeDisabled}
                    onValueChange={onSectionUserChange}
                    value={lookAheadSectionRadioDisplayValue(field.value)}
                    className="contents"
                  >
                    <div className="flex items-center gap-2">
                      <RadioGroupItem
                        value={lookAheadSectionNoneOption.value}
                        id="lookAhead-section-none"
                      />
                      <LookAheadSectionSwatch color={null} />
                      <Label
                        htmlFor="lookAhead-section-none"
                        className="cursor-pointer font-normal"
                      >
                        {lookAheadSectionNoneOption.label}
                      </Label>
                    </div>
                    {lookAheadSectionOptions.map((option) => (
                      <div
                        key={option.value}
                        className="flex items-center gap-2"
                      >
                        <RadioGroupItem
                          value={option.value}
                          id={`lookAhead-section-${option.value}`}
                        />
                        <LookAheadSectionSwatch color={option.legendColor} />
                        <Label
                          htmlFor={`lookAhead-section-${option.value}`}
                          className="cursor-pointer font-normal"
                        >
                          {option.label}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                  {longTermRow ? (
                    <FormField
                      control={form.control}
                      name="isLongTermOutlook"
                      render={({ field: longTermField }) => (
                        <FormItem className="flex flex-row items-center gap-2 space-y-0">
                          <Checkbox
                            id="lookAhead-long-term"
                            data-field="isLongTermOutlook"
                            checked={longTermField.value ?? false}
                            disabled={lookAheadScope.fieldScopeDisabled}
                            onCheckedChange={(checked) =>
                              setActivityFormFieldValue(
                                form,
                                'isLongTermOutlook',
                                checked === true
                              )
                            }
                          />
                          <LookAheadSectionSwatch
                            color={longTermRow.legendColor}
                          />
                          <Label
                            htmlFor="lookAhead-long-term"
                            className="cursor-pointer font-normal"
                          >
                            {longTermRow.uiLabel}
                          </Label>
                        </FormItem>
                      )}
                    />
                  ) : null}
                </div>
              </FormControl>
            </ActivityFieldScopePermissionTooltip>
            <FormMessage />
          </FormItem>
        )}
      />
    </ActivityFormSection>
  );
};
