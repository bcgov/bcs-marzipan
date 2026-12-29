import { describe, expect, it } from 'vitest';

import {
  escapePostgresLikePattern,
  postgresIlikeContainsPattern,
} from './postgres-like-escape';

describe('escapePostgresLikePattern', () => {
  it('escapes backslash, percent, and underscore', () => {
    expect(escapePostgresLikePattern('a%b_c\\d')).toBe('a\\%b\\_c\\\\d');
  });

  it('leaves plain text unchanged', () => {
    expect(escapePostgresLikePattern('hello world')).toBe('hello world');
  });
});

describe('postgresIlikeContainsPattern', () => {
  it('wraps escaped term with percent wildcards', () => {
    expect(postgresIlikeContainsPattern('50% off')).toBe('%50\\% off%');
  });
});
