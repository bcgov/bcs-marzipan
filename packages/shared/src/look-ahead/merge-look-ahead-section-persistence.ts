import { resolveAutomaticLookAheadSection } from './look-ahead-section-rules';

export interface MergeLookAheadSectionPersistenceInput {
  isConfidential: boolean;
  isIssue: boolean;
  isDateConfirmed: boolean;
  categoryLookAheadSection: string | null;
  existingSection: string | null;
  existingIsManual: boolean;
  dtoSection: string | null | undefined;
  dtoIsManual: boolean | undefined;
  hasDtoSection: boolean;
  hasDtoIsManual: boolean;
}

export interface MergeLookAheadSectionPersistenceResult {
  lookAheadSection: string | null;
  lookAheadSectionIsManual: boolean;
}

/**
 * When the persisted section stays on a manual override, category and date-status
 * lookups are not needed to compute the merge result.
 */
export function canSkipLookAheadAutomationLookups(
  input: MergeLookAheadSectionPersistenceInput
): boolean {
  if (input.hasDtoSection && !input.hasDtoIsManual) {
    return false;
  }
  const lookAheadSectionIsManual = input.hasDtoIsManual
    ? (input.dtoIsManual ?? false)
    : input.existingIsManual;
  return lookAheadSectionIsManual;
}

/**
 * Merges automatic Look Ahead section rules with user overrides for create/update.
 */
export function mergeLookAheadSectionPersistence(
  input: MergeLookAheadSectionPersistenceInput
): MergeLookAheadSectionPersistenceResult {
  let lookAheadSection =
    input.hasDtoSection && input.dtoSection !== undefined
      ? input.dtoSection
      : input.existingSection;
  let lookAheadSectionIsManual = input.hasDtoIsManual
    ? (input.dtoIsManual ?? false)
    : input.existingIsManual;

  const automatic = resolveAutomaticLookAheadSection({
    isConfidential: input.isConfidential,
    isIssue: input.isIssue,
    isDateConfirmed: input.isDateConfirmed,
    categoryLookAheadSection: input.categoryLookAheadSection,
    currentSection: lookAheadSection,
  });

  if (input.hasDtoSection && !input.hasDtoIsManual) {
    lookAheadSectionIsManual = (input.dtoSection ?? null) !== automatic.section;
  }

  if (!lookAheadSectionIsManual) {
    lookAheadSection = automatic.section;
  }

  return { lookAheadSection, lookAheadSectionIsManual };
}
