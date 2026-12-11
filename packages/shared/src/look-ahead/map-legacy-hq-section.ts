const LEGACY_HQ_SECTION_TO_KEY: Record<number, string | null> = {
  1: 'issues',
  2: 'events',
  3: 'news',
  4: null,
};

export function mapLegacyHqSection(value: unknown): {
  lookAheadSection: string | null;
  isLongTermOutlook: boolean;
} {
  if (typeof value === 'number' && Number.isSafeInteger(value)) {
    const isLongTermOutlook = value < 0;
    const abs = Math.abs(value);
    return {
      lookAheadSection: LEGACY_HQ_SECTION_TO_KEY[abs] ?? null,
      isLongTermOutlook,
    };
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const parsed = Number(trimmed);
    if (trimmed !== '' && Number.isSafeInteger(parsed)) {
      return mapLegacyHqSection(parsed);
    }
    if (trimmed === 'longTerm') {
      return { lookAheadSection: null, isLongTermOutlook: true };
    }
    return { lookAheadSection: trimmed || null, isLongTermOutlook: false };
  }
  return { lookAheadSection: null, isLongTermOutlook: false };
}
