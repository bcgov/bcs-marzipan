import { describe, expect, it } from 'vitest';

import {
  collapseWhitespaceRuns,
  removeWhitespace,
} from './collapseWhitespaceRuns';

describe('collapseWhitespaceRuns', () => {
  it('collapses runs to a single space', () => {
    expect(collapseWhitespaceRuns('9:15\t\tam')).toBe('9:15 am');
    expect(collapseWhitespaceRuns('a  b   c')).toBe('a b c');
  });

  it('collapses runs to underscore', () => {
    expect(collapseWhitespaceRuns('delete  requested', '_')).toBe(
      'delete_requested'
    );
  });

  it('leaves strings without whitespace unchanged', () => {
    expect(collapseWhitespaceRuns('HLTH')).toBe('HLTH');
  });

  it('preserves leading and trailing whitespace as a single separator', () => {
    expect(collapseWhitespaceRuns('  hello  ')).toBe(' hello ');
  });
});

describe('removeWhitespace', () => {
  it('removes all whitespace', () => {
    expect(removeWhitespace('H L T H')).toBe('HLTH');
    expect(removeWhitespace('  ab  c  ')).toBe('abc');
  });
});
