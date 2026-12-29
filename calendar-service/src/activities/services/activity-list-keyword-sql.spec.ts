import { describe, expect, it } from 'vitest';

import { buildActivityListKeywordSqlConditions } from './activity-list-keyword-sql';

describe('buildActivityListKeywordSqlConditions', () => {
  it('returns a single OR prefilter for general keywords', () => {
    const conditions = buildActivityListKeywordSqlConditions('stake', {
      kind: 'none',
    });
    expect(conditions).toHaveLength(1);
  });

  it('uses exact id match for numeric lookup intent', () => {
    const conditions = buildActivityListKeywordSqlConditions('42', {
      kind: 'numericId',
      activityId: 42,
    });
    expect(conditions).toHaveLength(1);
  });
});
