export type WhitespaceCollapseReplacement = ' ' | '_' | '';

function isWhitespaceChar(char: string): boolean {
  return /\s/u.test(char);
}

/**
 * Collapses each run of whitespace to `replacement` (default single space).
 * Use `replacement: ''` to remove whitespace runs entirely.
 *
 * Matches `String.prototype.replace(/\s+/g, …)` without regex on the full
 * string, to avoid CodeQL ReDoS warnings on user-controlled input.
 */
export function collapseWhitespaceRuns(
  s: string,
  replacement: WhitespaceCollapseReplacement = ' '
): string {
  if (s.length === 0) {
    return s;
  }

  let result = '';
  let i = 0;
  while (i < s.length) {
    const char = s[i];
    if (isWhitespaceChar(char)) {
      if (replacement !== '') {
        result += replacement;
      }
      i += 1;
      while (i < s.length && isWhitespaceChar(s[i])) {
        i += 1;
      }
      continue;
    }
    result += char;
    i += 1;
  }
  return result;
}

/** Removes all whitespace characters from `s`. */
export function removeWhitespace(s: string): string {
  return collapseWhitespaceRuns(s, '');
}
