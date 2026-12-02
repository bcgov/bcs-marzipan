import {
  useFormState,
  useWatch,
  type FieldValues,
  type FormState,
  type UseFormReturn,
} from 'react-hook-form';
import { useCallback, useEffect, useState } from 'react';

import { getActivityFormSectionFieldKeys } from '@corpcal/shared';

import {
  formatMissingRequiredFieldsCountMessage,
  getMissingRequiredFieldItems,
  getMissingRequiredFieldItemsFromZodError,
  type MissingRequiredFieldItem,
} from '../lib/form-utils';

const ACTIVITY_FORM_FIELD_ORDER = getActivityFormSectionFieldKeys();

/** Trailing debounce for sticky-bar safeParse (reduces re-renders while typing). */
export const ACTIVITY_FORM_SUBMIT_STATE_DEBOUNCE_MS = 200;

type ActivityFormValidationSchema = {
  safeParse: (data: unknown) =>
    | { success: true; data: unknown }
    | {
        success: false;
        error: Parameters<typeof getMissingRequiredFieldItemsFromZodError>[0];
      };
};

type UseActivityFormSubmitStateOptions = {
  getFieldLabel?: (fieldName: string) => string;
  /**
   * When provided, validity and missing-field UI derive from live safeParse of
   * watched values so the sticky bar updates as the user edits (not only after
   * RHF async validation settles).
   */
  schema?: ActivityFormValidationSchema;
  /**
   * Debounce for schema safeParse updates. Submit still validates via handleSubmit.
   * @default ACTIVITY_FORM_SUBMIT_STATE_DEBOUNCE_MS
   */
  debounceMs?: number;
};

export type ActivityFormSubmitState = {
  isFormValid: boolean;
  missingFields: string[];
  missingFieldItems: MissingRequiredFieldItem[];
  missingFieldsHelperText: string | null;
  canSubmit: boolean;
};

const INERT_SUBMIT_STATE: ActivityFormSubmitState = {
  isFormValid: false,
  missingFields: [],
  missingFieldItems: [],
  missingFieldsHelperText: null,
  canSubmit: false,
};

function isSameSubmitState(
  a: ActivityFormSubmitState,
  b: ActivityFormSubmitState
): boolean {
  if (
    a.isFormValid !== b.isFormValid ||
    a.canSubmit !== b.canSubmit ||
    a.missingFieldsHelperText !== b.missingFieldsHelperText ||
    a.missingFields.length !== b.missingFields.length ||
    a.missingFieldItems.length !== b.missingFieldItems.length
  ) {
    return false;
  }
  return (
    a.missingFields.every((label, i) => label === b.missingFields[i]) &&
    a.missingFieldItems.every(
      (item, i) =>
        item.name === b.missingFieldItems[i]?.name &&
        item.label === b.missingFieldItems[i]?.label
    )
  );
}

function buildSubmitStateFromSchemaParse<TFieldValues extends FieldValues>(
  values: TFieldValues,
  schema: ActivityFormValidationSchema,
  getFieldLabel?: (fieldName: string) => string
): ActivityFormSubmitState {
  const result = schema.safeParse(values);
  const missingFieldItems = result.success
    ? []
    : getMissingRequiredFieldItemsFromZodError(
        result.error,
        getFieldLabel,
        ACTIVITY_FORM_FIELD_ORDER
      );

  return {
    isFormValid: result.success,
    missingFields: missingFieldItems.map((field) => field.label),
    missingFieldItems,
    missingFieldsHelperText: formatMissingRequiredFieldsCountMessage(
      missingFieldItems.length
    ),
    canSubmit: result.success,
  };
}

function useDebouncedSchemaSubmitState<TFieldValues extends FieldValues>(
  form: UseFormReturn<TFieldValues>,
  schema: ActivityFormValidationSchema | undefined,
  getFieldLabel: ((fieldName: string) => string) | undefined,
  debounceMs: number
): ActivityFormSubmitState {
  const compute = useCallback(
    (values: TFieldValues) => {
      if (!schema) return INERT_SUBMIT_STATE;
      return buildSubmitStateFromSchemaParse(values, schema, getFieldLabel);
    },
    [schema, getFieldLabel]
  );

  const [state, setState] = useState(() =>
    schema ? compute(form.getValues()) : INERT_SUBMIT_STATE
  );

  useEffect(() => {
    if (!schema) return undefined;

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const applyLatest = () => {
      if (!cancelled) {
        const next = compute(form.getValues());
        setState((prev) => (isSameSubmitState(prev, next) ? prev : next));
      }
    };

    const schedule = () => {
      if (debounceMs <= 0) {
        applyLatest();
        return;
      }
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
      timeoutId = setTimeout(applyLatest, debounceMs);
    };

    const subscription = form.watch(() => {
      schedule();
    });

    applyLatest();

    return () => {
      cancelled = true;
      subscription.unsubscribe();
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
    };
  }, [form, schema, compute, debounceMs]);

  return state;
}

function useRhfErrorsSubmitState<TFieldValues extends FieldValues>(
  form: UseFormReturn<TFieldValues>,
  getFieldLabel: ((fieldName: string) => string) | undefined,
  enabled: boolean
): ActivityFormSubmitState {
  useWatch({ control: form.control, disabled: !enabled });
  const { isValid, errors } = useFormState({
    control: form.control,
    disabled: !enabled,
  });

  if (!enabled) {
    return INERT_SUBMIT_STATE;
  }

  const missingFieldItems = getMissingRequiredFieldItems(
    { errors } as FormState<TFieldValues>,
    getFieldLabel,
    ACTIVITY_FORM_FIELD_ORDER
  );

  return {
    isFormValid: isValid,
    missingFields: missingFieldItems.map((field) => field.label),
    missingFieldItems,
    missingFieldsHelperText: formatMissingRequiredFieldsCountMessage(
      missingFieldItems.length
    ),
    canSubmit: isValid,
  };
}

/**
 * Subscribes to activity form values / validation for create/edit submit gating.
 */
export function useActivityFormSubmitState<TFieldValues extends FieldValues>(
  form: UseFormReturn<TFieldValues>,
  options?: UseActivityFormSubmitStateOptions
): ActivityFormSubmitState {
  const debounceMs =
    options?.debounceMs ?? ACTIVITY_FORM_SUBMIT_STATE_DEBOUNCE_MS;
  const useSchema = Boolean(options?.schema);

  const schemaState = useDebouncedSchemaSubmitState(
    form,
    options?.schema,
    options?.getFieldLabel,
    debounceMs
  );
  const rhfState = useRhfErrorsSubmitState(
    form,
    options?.getFieldLabel,
    !useSchema
  );

  return useSchema ? schemaState : rhfState;
}
