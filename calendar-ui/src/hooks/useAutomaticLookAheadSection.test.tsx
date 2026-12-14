import { act, renderHook, waitFor } from '@testing-library/react';
import { FormProvider, useForm, type UseFormReturn } from 'react-hook-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';

import type { ActivityFormData } from '@corpcal/shared/schemas';
import { ActivityEditProvider } from '@/components/activity/activity-edit-context';
import { getDefaultFormValues } from '@/lib/activity-form-defaults';

import {
  handleLookAheadSectionUserChange,
  useAutomaticLookAheadSection,
} from './useAutomaticLookAheadSection';

const showLookAheadSectionAutomaticChangeUndoToast = vi.fn();

vi.mock('@/lib/look-ahead-section-automatic-change-toast', () => ({
  showLookAheadSectionAutomaticChangeUndoToast: (...args: unknown[]) =>
    showLookAheadSectionAutomaticChangeUndoToast(...args),
}));

vi.mock('@/hooks/useLookAheadSectionRows', () => ({
  useLookAheadSectionRows: () => ({
    rows: [
      {
        sectionId: 'issues',
        order: 1,
        lookAheadKey: 'issues',
        uiLabel: 'Issues',
        legendColor: '#000',
        isLongTermOutlookSection: false,
      },
    ],
    isLoading: false,
    hasConfig: true,
  }),
  getLookAheadSectionLabelFromRows: (
    rows: Array<{ lookAheadKey: string | null; uiLabel: string }>,
    value: string | null | undefined
  ) => rows.find((r) => r.lookAheadKey === value)?.uiLabel ?? value ?? '',
}));

vi.mock('@/hooks/useLookups', () => ({
  useCategories: () => ({
    data: [{ id: 1, lookAheadSection: 'news' }],
  }),
  useDateStatuses: () => ({
    data: [
      { id: 1, name: 'tbd' },
      { id: 2, name: 'confirmed' },
    ],
  }),
}));

function createWrapper({
  canEditLookAhead = true,
  activityFormHydrated = true,
  activityFormHydrationGeneration,
  defaultValues,
  onFormReady,
}: {
  canEditLookAhead?: boolean;
  activityFormHydrated?: boolean;
  activityFormHydrationGeneration?: number;
  defaultValues?: Partial<ActivityFormData>;
  onFormReady?: (form: UseFormReturn<ActivityFormData>) => void;
} = {}) {
  return function Wrapper({ children }: { children: ReactNode }) {
    const form = useForm<ActivityFormData>({
      defaultValues: {
        ...(getDefaultFormValues() as ActivityFormData),
        categoryIds: [1],
        dateStatusId: 1,
        lookAheadSectionIsManual: false,
        isIssue: false,
        lookAheadSection: undefined,
        ...defaultValues,
      },
    });

    onFormReady?.(form);

    return (
      <FormProvider {...form}>
        <ActivityEditProvider
          value={{
            readOnly: false,
            canViewFieldScope: (scope) => scope === 'lookAhead',
            canEditFieldScope: (scope) =>
              scope === 'lookAhead' ? canEditLookAhead : false,
            activityFormHydrated,
            activityFormHydrationGeneration,
          }}
        >
          {children}
        </ActivityEditProvider>
      </FormProvider>
    );
  };
}

describe('useAutomaticLookAheadSection', () => {
  beforeEach(() => {
    showLookAheadSectionAutomaticChangeUndoToast.mockClear();
  });

  it('does not toast when reconciling the section on initial mount', () => {
    renderHook(() => useAutomaticLookAheadSection(), {
      wrapper: createWrapper({ defaultValues: { lookAheadSection: 'events' } }),
    });

    expect(showLookAheadSectionAutomaticChangeUndoToast).not.toHaveBeenCalled();
  });

  it('toasts when the section changes automatically after mount for users who can edit', async () => {
    let formRef: UseFormReturn<ActivityFormData> | undefined;

    renderHook(() => useAutomaticLookAheadSection(), {
      wrapper: createWrapper({
        onFormReady: (form) => {
          formRef = form;
        },
      }),
    });

    expect(showLookAheadSectionAutomaticChangeUndoToast).not.toHaveBeenCalled();

    act(() => {
      formRef!.setValue('isIssue', true, { shouldDirty: true });
    });

    await waitFor(() => {
      expect(formRef!.getValues('lookAheadSection')).toBe('issues');
    });

    expect(showLookAheadSectionAutomaticChangeUndoToast).toHaveBeenCalledWith(
      expect.objectContaining({
        sectionLabel: 'Issues',
        onUndo: expect.any(Function),
      })
    );
  });

  it('undo restores the previous section and marks a manual override', async () => {
    let formRef: UseFormReturn<ActivityFormData> | undefined;

    renderHook(() => useAutomaticLookAheadSection(), {
      wrapper: createWrapper({
        defaultValues: {
          lookAheadSection: 'events',
          dateStatusId: 2,
        },
        onFormReady: (form) => {
          formRef = form;
        },
      }),
    });

    await waitFor(() => {
      expect(formRef!.getValues('lookAheadSection')).toBe('news');
    });
    showLookAheadSectionAutomaticChangeUndoToast.mockClear();

    act(() => {
      formRef!.setValue('isIssue', true, { shouldDirty: true });
    });

    await waitFor(() => {
      expect(formRef!.getValues('lookAheadSection')).toBe('issues');
      expect(showLookAheadSectionAutomaticChangeUndoToast).toHaveBeenCalled();
    });

    const onUndo =
      showLookAheadSectionAutomaticChangeUndoToast.mock.calls.at(-1)?.[0]
        ?.onUndo;
    expect(onUndo).toEqual(expect.any(Function));

    act(() => {
      onUndo!();
    });

    expect(formRef!.getValues('lookAheadSection')).toBe('news');
    expect(formRef!.getValues('lookAheadSectionIsManual')).toBe(true);
  });

  it('does not apply automation or toast before the edit form is hydrated', async () => {
    let formRef: UseFormReturn<ActivityFormData> | undefined;

    renderHook(() => useAutomaticLookAheadSection(), {
      wrapper: createWrapper({
        activityFormHydrated: false,
        defaultValues: { lookAheadSection: 'events' },
        onFormReady: (form) => {
          formRef = form;
        },
      }),
    });

    act(() => {
      formRef!.setValue('isIssue', true, { shouldDirty: true });
    });

    await waitFor(() => {
      expect(formRef!.getValues('lookAheadSection')).toBe('events');
    });

    expect(showLookAheadSectionAutomaticChangeUndoToast).not.toHaveBeenCalled();
  });

  it('does not toast when the user cannot edit Look Ahead fields', async () => {
    let formRef: UseFormReturn<ActivityFormData> | undefined;

    renderHook(() => useAutomaticLookAheadSection(), {
      wrapper: createWrapper({
        canEditLookAhead: false,
        onFormReady: (form) => {
          formRef = form;
        },
      }),
    });

    act(() => {
      formRef!.setValue('isIssue', true, { shouldDirty: true });
    });

    await waitFor(() => {
      expect(formRef!.getValues('lookAheadSection')).toBe('issues');
    });

    expect(showLookAheadSectionAutomaticChangeUndoToast).not.toHaveBeenCalled();
  });

  it('keeps None when user overrides automatic category section', async () => {
    let formRef: UseFormReturn<ActivityFormData> | undefined;

    renderHook(() => useAutomaticLookAheadSection(), {
      wrapper: createWrapper({
        defaultValues: {
          dateStatusId: 2,
          lookAheadSectionIsManual: false,
        },
        onFormReady: (form) => {
          formRef = form;
        },
      }),
    });

    await waitFor(() => {
      expect(formRef!.getValues('lookAheadSection')).toBe('news');
    });

    act(() => {
      handleLookAheadSectionUserChange(formRef!, '', 'news');
    });

    await waitFor(() => {
      expect(formRef!.getValues('lookAheadSection')).toBeNull();
      expect(formRef!.getValues('lookAheadSectionIsManual')).toBe(true);
    });
  });
});
