export type ActivityFormSetupMode = 'create' | 'edit';

/** RHF validation timing for activity create vs edit forms. */
export function getActivityFormValidationModeConfig(
  mode: ActivityFormSetupMode
): {
  mode: 'onChange' | 'onTouched';
  reValidateMode?: 'onChange';
} {
  if (mode === 'edit') {
    return { mode: 'onTouched', reValidateMode: 'onChange' };
  }
  return { mode: 'onChange' };
}
