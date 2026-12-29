/** Escape `\`, `%`, and `_` for use in PostgreSQL LIKE / ILIKE patterns with `ESCAPE '\'`. */
export function escapePostgresLikePattern(segment: string): string {
  return segment
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');
}

/** Builds a case-insensitive contains pattern `%term%` with wildcards escaped. */
export function postgresIlikeContainsPattern(keyword: string): string {
  return `%${escapePostgresLikePattern(keyword)}%`;
}
