/**
 * Removes a trailing `suffix` when it is preceded by at least one whitespace
 * character (after trimming outer whitespace from `s`).
 *
 * Implemented without regex to avoid CodeQL ReDoS warnings when trimming
 * user-controlled or library strings.
 */
export function stripSuffixAfterWhitespace(
  s: string,
  suffix: string,
  options?: { ignoreCase?: boolean }
): string {
  const trimmed = s.trim();
  if (suffix.length === 0 || trimmed.length < suffix.length) {
    return trimmed;
  }

  const ignoreCase = options?.ignoreCase ?? false;
  const matchesSuffix = ignoreCase
    ? trimmed.toLowerCase().endsWith(suffix.toLowerCase())
    : trimmed.endsWith(suffix);
  if (!matchesSuffix) {
    return trimmed;
  }

  const before = trimmed.slice(0, trimmed.length - suffix.length);
  const withoutTrailingWs = before.trimEnd();
  if (withoutTrailingWs.length === before.length) {
    return trimmed;
  }

  return withoutTrailingWs;
}
