import { eq } from 'drizzle-orm';

import { categories, dateStatuses } from '@corpcal/database/schema';
import {
  canSkipLookAheadAutomationLookups,
  isConfirmedStatusLabel,
  mergeLookAheadSectionPersistence,
} from '@corpcal/shared/reports/look-ahead';

import type { DatabaseService } from '../database/database.service';

type Db = DatabaseService['db'];

export async function resolveCategoryLookAheadSection(
  db: Db,
  categoryId: number | null | undefined
): Promise<string | null> {
  if (categoryId == null) return null;
  const [row] = await db
    .select({ lookAheadSection: categories.lookAheadSection })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  return row?.lookAheadSection ?? null;
}

export async function isDateStatusConfirmed(
  db: Db,
  dateStatusId: number
): Promise<boolean> {
  const [row] = await db
    .select({ name: dateStatuses.name })
    .from(dateStatuses)
    .where(eq(dateStatuses.id, dateStatusId))
    .limit(1);
  return isConfirmedStatusLabel(row?.name);
}

export interface ApplyLookAheadSectionAutomationParams {
  db: Db;
  isConfidential: boolean;
  isIssue: boolean;
  dateStatusId: number;
  categoryId: number | null | undefined;
  existingSection: string | null;
  existingIsManual: boolean;
  dtoSection: string | null | undefined;
  dtoIsManual: boolean | undefined;
  hasDtoSection: boolean;
  hasDtoIsManual: boolean;
}

export async function applyLookAheadSectionAutomation(
  params: ApplyLookAheadSectionAutomationParams
): Promise<{
  lookAheadSection: string | null;
  lookAheadSectionIsManual: boolean;
}> {
  const mergeInput = {
    isConfidential: params.isConfidential,
    isIssue: params.isIssue,
    isDateConfirmed: false,
    categoryLookAheadSection: null as string | null,
    existingSection: params.existingSection,
    existingIsManual: params.existingIsManual,
    dtoSection: params.dtoSection,
    dtoIsManual: params.dtoIsManual,
    hasDtoSection: params.hasDtoSection,
    hasDtoIsManual: params.hasDtoIsManual,
  };

  if (canSkipLookAheadAutomationLookups(mergeInput)) {
    return mergeLookAheadSectionPersistence(mergeInput);
  }

  const [categoryLookAheadSection, isDateConfirmed] = await Promise.all([
    resolveCategoryLookAheadSection(params.db, params.categoryId),
    isDateStatusConfirmed(params.db, params.dateStatusId),
  ]);

  return mergeLookAheadSectionPersistence({
    isConfidential: params.isConfidential,
    isIssue: params.isIssue,
    isDateConfirmed,
    categoryLookAheadSection,
    existingSection: params.existingSection,
    existingIsManual: params.existingIsManual,
    dtoSection: params.dtoSection,
    dtoIsManual: params.dtoIsManual,
    hasDtoSection: params.hasDtoSection,
    hasDtoIsManual: params.hasDtoIsManual,
  });
}
