/**
 * React Query key factory for `/reports/data` queries.
 */

export const reportQueryKeys = {
  all: ['report-data'] as const,
  /** Curated Look Ahead page: corporate + optional exec in one fetch. */
  lookAheadFamily: (paramsKey: string) =>
    ['report-data', 'look-ahead-family', paramsKey] as const,
  data: (type: string, paramsKey: string) =>
    ['report-data', type, paramsKey] as const,
} as const;

const LOOK_AHEAD_REPORT_QUERY_TYPES = new Set([
  'look-ahead-family',
  'look-ahead',
  'exec',
]);

/** True for curated LA React Query keys (family fetch or legacy per-type). */
export function isLookAheadReportDataQueryKey(
  queryKey: readonly unknown[]
): boolean {
  return (
    queryKey[0] === reportQueryKeys.all[0] &&
    typeof queryKey[1] === 'string' &&
    LOOK_AHEAD_REPORT_QUERY_TYPES.has(queryKey[1])
  );
}
