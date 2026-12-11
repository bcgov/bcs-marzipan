import { useFormContext, useWatch, type UseFormReturn } from 'react-hook-form';
import { useEffect, useMemo, useRef } from 'react';

import {
  isConfirmedStatusLabel,
  resolveAutomaticLookAheadSection,
  type LookAheadSectionRule,
} from '@corpcal/shared/reports/look-ahead';
import type { ActivityFormData } from '@corpcal/shared/schemas';
import { useActivityEdit } from '@/components/activity/activity-edit-context';
import { lookAheadSectionNoneOption } from '@/constants/form-options';
import { lookAheadSectionFormValue } from '@/lib/activity-form-coerce-value';
import { setActivityFormFieldValue } from '@/lib/activity-form-set-field';
import { showLookAheadSectionAutomaticChangeUndoToast } from '@/lib/look-ahead-section-automatic-change-toast';

import {
  getLookAheadSectionLabelFromRows,
  useLookAheadSectionRows,
} from './useLookAheadSectionRows';
import { useCategories, useDateStatuses } from './useLookups';

function formatLookAheadSectionToastLabel(
  section: string | null,
  sectionRows: ReturnType<typeof useLookAheadSectionRows>['rows']
): string {
  if (section == null) {
    return lookAheadSectionNoneOption.label;
  }
  const label = getLookAheadSectionLabelFromRows(sectionRows, section);
  return label || section;
}

export type AutomaticLookAheadSectionState = {
  automaticSection: string | null;
  activeRule: LookAheadSectionRule;
  isManualOverride: boolean;
  resetToAutomatic: () => void;
};

export function useAutomaticLookAheadSection(): AutomaticLookAheadSectionState {
  const form = useFormContext<ActivityFormData>();
  const {
    canEditFieldScope,
    activityFormHydrated,
    activityFormHydrationGeneration,
  } = useActivityEdit();
  const formHydrated = activityFormHydrated ?? true;
  const canEditLookAhead = canEditFieldScope?.('lookAhead') ?? false;
  const { rows: lookAheadSectionRows } = useLookAheadSectionRows();
  const { data: categories = [] } = useCategories();
  const { data: dateStatuses = [] } = useDateStatuses();
  const skipAutomaticChangeToastRef = useRef(true);
  const lastHydrationGenerationRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (activityFormHydrationGeneration === undefined) return;
    if (
      lastHydrationGenerationRef.current !== activityFormHydrationGeneration
    ) {
      lastHydrationGenerationRef.current = activityFormHydrationGeneration;
      skipAutomaticChangeToastRef.current = true;
    }
  }, [activityFormHydrationGeneration]);

  const isConfidential = useWatch({
    control: form.control,
    name: 'isConfidential',
  });
  const isIssue = useWatch({ control: form.control, name: 'isIssue' });
  const dateStatusId = useWatch({
    control: form.control,
    name: 'dateStatusId',
  });
  const categoryIds = useWatch({ control: form.control, name: 'categoryIds' });
  const lookAheadSection = useWatch({
    control: form.control,
    name: 'lookAheadSection',
  });
  const lookAheadSectionIsManual = useWatch({
    control: form.control,
    name: 'lookAheadSectionIsManual',
  });

  const categoryLookAheadSection = useMemo(() => {
    const categoryId = categoryIds?.[0];
    if (categoryId == null) return null;
    return (
      categories.find((category) => category.id === categoryId)
        ?.lookAheadSection ?? null
    );
  }, [categories, categoryIds]);

  const isDateConfirmed = useMemo(() => {
    if (dateStatusId == null) return false;
    const status = dateStatuses.find((entry) => entry.id === dateStatusId);
    return isConfirmedStatusLabel(status?.name);
  }, [dateStatuses, dateStatusId]);

  const automatic = useMemo(
    () =>
      resolveAutomaticLookAheadSection({
        isConfidential: isConfidential ?? false,
        isIssue: isIssue ?? false,
        isDateConfirmed,
        categoryLookAheadSection,
        currentSection: lookAheadSection ?? null,
      }),
    [
      isConfidential,
      isIssue,
      isDateConfirmed,
      categoryLookAheadSection,
      lookAheadSection,
    ]
  );

  useEffect(() => {
    if (!formHydrated) return;
    if (lookAheadSectionIsManual) return;
    const next = automatic.section;
    const currentSection = lookAheadSection ?? null;
    if (currentSection === next) {
      skipAutomaticChangeToastRef.current = false;
      return;
    }
    const previousSection = lookAheadSection;
    setActivityFormFieldValue(form, 'lookAheadSection', next);
    if (
      !skipAutomaticChangeToastRef.current &&
      canEditLookAhead &&
      formHydrated
    ) {
      const sectionLabel = formatLookAheadSectionToastLabel(
        automatic.section,
        lookAheadSectionRows
      );
      showLookAheadSectionAutomaticChangeUndoToast({
        sectionLabel,
        onUndo: () => {
          setActivityFormFieldValue(form, 'lookAheadSection', previousSection);
          setActivityFormFieldValue(form, 'lookAheadSectionIsManual', true);
        },
      });
    }
    skipAutomaticChangeToastRef.current = false;
  }, [
    automatic.section,
    canEditLookAhead,
    form,
    formHydrated,
    lookAheadSection,
    lookAheadSectionIsManual,
    lookAheadSectionRows,
  ]);

  const resetToAutomatic = () => {
    setActivityFormFieldValue(form, 'lookAheadSectionIsManual', false);
    setActivityFormFieldValue(form, 'lookAheadSection', automatic.section);
  };

  return {
    automaticSection: automatic.section,
    activeRule: automatic.rule,
    isManualOverride: lookAheadSectionIsManual ?? false,
    resetToAutomatic,
  };
}

export function handleLookAheadSectionUserChange(
  form: UseFormReturn<ActivityFormData>,
  value: string,
  automaticSection: string | null
): void {
  const coerced = lookAheadSectionFormValue(value);
  const isManual = (coerced ?? null) !== automaticSection;
  // Set manual flag before section so automation does not win the race on None.
  setActivityFormFieldValue(form, 'lookAheadSectionIsManual', isManual);
  setActivityFormFieldValue(form, 'lookAheadSection', coerced);
}
