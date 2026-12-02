import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { useEffect, useState } from 'react';

/**
 * Tracks RHF isDirty without subscribing the parent to every formState update
 * (avoids full ActivityPage re-renders on each keystroke while dirty).
 */
export function useActivityFormDirtyFlag<TFieldValues extends FieldValues>(
  form: UseFormReturn<TFieldValues>
): boolean {
  const [isDirty, setIsDirty] = useState(() => form.formState.isDirty);

  useEffect(() => {
    let current = form.formState.isDirty;
    return form.subscribe({
      formState: { isDirty: true },
      callback: ({ isDirty: next }) => {
        if (next !== current) {
          current = next;
          setIsDirty(next);
        }
      },
    });
  }, [form]);

  return isDirty;
}
