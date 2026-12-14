import { describe, expect, it } from 'vitest';

import { stripSuffixAfterWhitespace } from './stripSuffixAfterWhitespace';

describe('stripSuffixAfterWhitespace', () => {
  it('removes suffix when preceded by whitespace', () => {
    expect(stripSuffixAfterWhitespace('3rd party release', 'release')).toBe(
      '3rd party'
    );
    expect(stripSuffixAfterWhitespace('3rd party  release', 'release')).toBe(
      '3rd party'
    );
  });

  it('does not remove suffix glued to prior text', () => {
    expect(stripSuffixAfterWhitespace('foorelease', 'release')).toBe(
      'foorelease'
    );
  });

  it('supports case-insensitive suffix', () => {
    expect(
      stripSuffixAfterWhitespace('2:45 pm PT', 'pt', { ignoreCase: true })
    ).toBe('2:45 pm');
    expect(
      stripSuffixAfterWhitespace('2:45 pm PCT', 'pct', { ignoreCase: true })
    ).toBe('2:45 pm');
  });
});
