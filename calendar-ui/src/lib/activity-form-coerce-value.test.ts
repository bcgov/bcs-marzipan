import { describe, expect, it } from 'vitest';

import { LOOK_AHEAD_SECTION_NONE_RADIO_VALUE } from '@/constants/form-options';

import {
  lookAheadSectionFormValue,
  lookAheadSectionRadioDisplayValue,
  lookAheadStatusFormValue,
  optionalIdSelectDisplayValue,
  optionalRadioDisplayValue,
  optionalRadioEnumValue,
  optionalSelectIdValue,
} from './activity-form-coerce-value';

describe('optionalSelectIdValue', () => {
  it('maps empty string to undefined', () => {
    expect(optionalSelectIdValue('')).toBeUndefined();
  });

  it('parses positive numeric strings', () => {
    expect(optionalSelectIdValue('42')).toBe(42);
  });

  it('maps zero to undefined (lookup IDs are positive)', () => {
    expect(optionalSelectIdValue('0')).toBeUndefined();
  });

  it('returns undefined for non-numeric strings', () => {
    expect(optionalSelectIdValue('abc')).toBeUndefined();
  });
});

describe('optionalRadioEnumValue', () => {
  const allowed = ['a', 'b'] as const;

  it('maps empty string to undefined', () => {
    expect(optionalRadioEnumValue('', allowed)).toBeUndefined();
  });

  it('returns allowed literals', () => {
    expect(optionalRadioEnumValue('a', allowed)).toBe('a');
  });

  it('rejects unknown literals', () => {
    expect(optionalRadioEnumValue('c', allowed)).toBeUndefined();
  });
});

describe('lookAheadStatusFormValue', () => {
  it('accepts schema enum values', () => {
    expect(lookAheadStatusFormValue('new')).toBe('new');
  });

  it('maps empty to undefined', () => {
    expect(lookAheadStatusFormValue('')).toBeUndefined();
  });
});

describe('lookAheadSectionFormValue', () => {
  it('preserves non-empty section keys', () => {
    expect(lookAheadSectionFormValue('events')).toBe('events');
  });

  it('maps cleared radios to null', () => {
    expect(lookAheadSectionFormValue('')).toBeNull();
    expect(
      lookAheadSectionFormValue(LOOK_AHEAD_SECTION_NONE_RADIO_VALUE)
    ).toBeNull();
  });
});

describe('lookAheadSectionRadioDisplayValue', () => {
  it('maps empty storage to the none sentinel', () => {
    expect(lookAheadSectionRadioDisplayValue(undefined)).toBe(
      LOOK_AHEAD_SECTION_NONE_RADIO_VALUE
    );
    expect(lookAheadSectionRadioDisplayValue(null)).toBe(
      LOOK_AHEAD_SECTION_NONE_RADIO_VALUE
    );
  });

  it('preserves section keys', () => {
    expect(lookAheadSectionRadioDisplayValue('news')).toBe('news');
  });
});

describe('display helpers', () => {
  it('optionalIdSelectDisplayValue formats ids', () => {
    expect(optionalIdSelectDisplayValue(undefined)).toBe('');
    expect(optionalIdSelectDisplayValue(3)).toBe('3');
  });

  it('optionalRadioDisplayValue formats strings', () => {
    expect(optionalRadioDisplayValue(undefined)).toBe('');
    expect(optionalRadioDisplayValue('new')).toBe('new');
  });
});
