/**
 * Inline edit pattern for activity forms (edit page).
 *
 * On {@link ActivityPage}, users who are allowed to edit may change values
 * before holding the edit lock; the lock is acquired optimistically on the
 * first real change ({@link useEditLockIntent}).
 *
 * `readOnly` is true when:
 * - Another user holds the edit lock, or
 * - The current user may not edit this activity (API `canEdit` false, or
 *   delete-requested/deleted without permission to edit in that state), or
 * - The activity is in a blocked status and the user cannot edit in that state.
 *
 * For new fields: wire `readOnly` from {@link useActivityEdit} for standard
 * controls. Pass `readOnly={readOnly}` to primitives that support it
 * (`FormSelectSafe`, `Combobox`, `Checkbox`, `ScheduledDatePopoverField`, etc.)
 * so view-only users see full-contrast fields. For Radix Select fields with
 * async-loaded options, prefer `FormSelectSafe` over `FormSelect` to suppress
 * phantom `onValueChange` emissions during option reconciliation. Use `disabled`
 * when the control should look muted (field scope view-but-not-edit:
 * `useActivityFieldScopeControl` and `ActivityFieldScopePermissionTooltip`),
 * not for activity-level read-only alone.
 */
import { createContext, useContext, type ReactNode } from 'react';

import type { ActivityFieldScope } from '@corpcal/shared';

export type ActivityEditContextValue = {
  readOnly: boolean;
  /** When omitted, scoped fields fail closed (not shown as editable). `ActivityFormBody` wires auth-based callbacks. */
  canViewFieldScope?: (scope: ActivityFieldScope) => boolean;
  /** When omitted, scoped fields fail closed. */
  canEditFieldScope?: (scope: ActivityFieldScope) => boolean;
  /**
   * Edit page: false until server activity + lookups have hydrated the form.
   * Omitted on create (treated as hydrated).
   */
  activityFormHydrated?: boolean;
  /**
   * Edit page: increments on each `form.reset` from server data. Used to suppress
   * spurious Look Ahead automation toasts during hydration.
   */
  activityFormHydrationGeneration?: number;
};

const defaultValue: ActivityEditContextValue = {
  readOnly: false,
};

const ActivityEditContext =
  createContext<ActivityEditContextValue>(defaultValue);

export function ActivityEditProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: ActivityEditContextValue;
}): React.ReactElement {
  return (
    <ActivityEditContext.Provider value={value}>
      {children}
    </ActivityEditContext.Provider>
  );
}

export function useActivityEdit(): ActivityEditContextValue {
  return useContext(ActivityEditContext);
}
