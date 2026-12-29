import { describe, expect, it } from 'vitest';

import {
  buildActivityListKeywordMatchSql,
  buildActivityListKeywordSqlConditions,
} from './activity-list-keyword-sql';

describe('buildActivityListKeywordSqlConditions', () => {
  it('returns a single OR prefilter for general keywords', () => {
    const conditions = buildActivityListKeywordSqlConditions(
      'stake',
      { kind: 'none' },
      {
        permissions: ['activities.view', 'activities.lookAhead.view'],
        roleName: 'Editor',
      }
    );
    expect(conditions).toHaveLength(1);
  });

  it('builds a composite match expression for general keywords', () => {
    const matchSql = buildActivityListKeywordMatchSql('stakeholders', {
      permissions: ['activities.view', 'activities.lookAhead.view'],
      roleName: 'Editor',
    });
    expect(matchSql.queryChunks.length).toBeGreaterThanOrEqual(3);
  });

  it('uses exact id match for numeric lookup intent', () => {
    const conditions = buildActivityListKeywordSqlConditions('42', {
      kind: 'numericId',
      activityId: 42,
    });
    expect(conditions).toHaveLength(1);
  });
});
