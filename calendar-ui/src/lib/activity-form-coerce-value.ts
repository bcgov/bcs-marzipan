import { LOOK_AHEAD_STATUS } from '@corpcal/shared/constants/constants';
import type { ActivityFormData } from '@corpcal/shared/schemas';
import { LOOK_AHEAD_SECTION_NONE_RADIO_VALUE } from '@/constants/form-options';

/**
 * Radix Select emits `''` when cleared. Map to `undefined` for optional lookup ID fields.
 * Positive integers only — `'0'` and non-numeric strings become `undefined` (DB IDs are ≥ 1).
 */
export function optionalSelectIdValue(value: string): number | undefined {
  if (value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * Radix RadioGroup emits string values. Map empty to `undefined`; ignore unknown literals.
 */
export function optionalRadioEnumValue<T extends string>(
  value: string,
  allowed: readonly T[]
): T | undefined {
  if (value === '') return undefined;
  return (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

/** Look Ahead status radios — typed against {@link ActivityFormData}. */
export function lookAheadStatusFormValue(
  value: string
): ActivityFormData['lookAheadStatus'] {
  return optionalRadioEnumValue(value, LOOK_AHEAD_STATUS);
}

/**
 * Look Ahead section radios use dynamic lookup keys; store non-empty strings as-is.
 * Cleared selection maps to `null` so RHF persists the clear (not an undefined no-op).
 */
export function lookAheadSectionFormValue(
  value: string
): ActivityFormData['lookAheadSection'] {
  if (value === LOOK_AHEAD_SECTION_NONE_RADIO_VALUE || value === '') {
    return null;
  }
  return value;
}

/** Radix RadioGroup `value` for Look Ahead section (never pass `''` to the group). */
export function lookAheadSectionRadioDisplayValue(
  value: string | null | undefined
): string {
  if (value == null || value === '') {
    return LOOK_AHEAD_SECTION_NONE_RADIO_VALUE;
  }
  return value;
}

/** Display value for optional numeric Select fields (`undefined` → `''`). */
export function optionalIdSelectDisplayValue(
  value: number | null | undefined
): string {
  return value != null ? String(value) : '';
}

/** Display value for optional string RadioGroup fields (`undefined`/`null` → `''`). */
export function optionalRadioDisplayValue(
  value: string | null | undefined
): string {
  return value ?? '';
}
