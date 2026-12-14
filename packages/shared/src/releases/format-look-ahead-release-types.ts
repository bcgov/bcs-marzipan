import type { ReleaseTypeAudience } from '../constants/constants';
import type { CommsMaterialReleaseSummary } from './comms-material-release';

export const LOOK_AHEAD_RELEASE_TYPES_MAX_VISIBLE = 2;

const LOOK_AHEAD_REPORT_RELEASE_AUDIENCE: ReleaseTypeAudience = 'public';

/** Release types shown in Look Ahead / Exec Release column (excludes media audience). */
export function commsMaterialReleasesForLookAheadReportColumn(
  releases: readonly CommsMaterialReleaseSummary[] | null | undefined
): CommsMaterialReleaseSummary[] {
  return (releases ?? []).filter(
    (r) => r.audience === LOOK_AHEAD_REPORT_RELEASE_AUDIENCE
  );
}

function dedupeByReleaseTypeId(
  rows: readonly CommsMaterialReleaseSummary[]
): CommsMaterialReleaseSummary[] {
  const byId = new Map<number, CommsMaterialReleaseSummary>();
  for (const row of rows) {
    const existing = byId.get(row.releaseTypeId);
    if (!existing || row.reportSortOrder < existing.reportSortOrder) {
      byId.set(row.releaseTypeId, row);
    }
  }
  return [...byId.values()].sort((a, b) => {
    if (a.reportSortOrder !== b.reportSortOrder) {
      return a.reportSortOrder - b.reportSortOrder;
    }
    return a.reportAbbrev.localeCompare(b.reportAbbrev);
  });
}

/**
 * Formats release type abbrevs for Look Ahead: up to 2 visible, then "+N".
 */
export function formatLookAheadReleaseTypesLine(
  releases: readonly CommsMaterialReleaseSummary[] | null | undefined,
  maxVisible: number = LOOK_AHEAD_RELEASE_TYPES_MAX_VISIBLE
): string {
  const forReport = commsMaterialReleasesForLookAheadReportColumn(releases);
  if (forReport.length === 0) return '';

  const sorted = dedupeByReleaseTypeId(forReport).filter((r) =>
    r.reportAbbrev.trim()
  );
  if (sorted.length === 0) return '';

  const abbrevs = sorted.map((r) => r.reportAbbrev.trim());
  if (abbrevs.length <= maxVisible) {
    return abbrevs.join(', ');
  }

  const visible = abbrevs.slice(0, maxVisible);
  const extra = abbrevs.length - maxVisible;
  return `${visible.join(', ')} +${extra}`;
}
