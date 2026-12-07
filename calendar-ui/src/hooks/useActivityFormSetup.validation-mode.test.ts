import { describe, expect, it } from 'vitest';

import { getActivityFormValidationModeConfig } from './useActivityFormSetup.validation-mode';

describe('getActivityFormValidationModeConfig', () => {
  it('uses onChange validation for create', () => {
    expect(getActivityFormValidationModeConfig('create')).toEqual({
      mode: 'onChange',
    });
  });

  it('uses onTouched with onChange revalidation for edit', () => {
    expect(getActivityFormValidationModeConfig('edit')).toEqual({
      mode: 'onTouched',
      reValidateMode: 'onChange',
    });
  });
});
