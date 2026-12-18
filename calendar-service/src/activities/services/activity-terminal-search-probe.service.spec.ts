import { describe, expect, it } from 'vitest';

import { parseActivityListSearchLookupIntent } from '@corpcal/shared';

describe('ActivityTerminalSearchProbeService routing', () => {
  it('recognizes display id for probe lookup path', () => {
    expect(parseActivityListSearchLookupIntent('MIN-000001')).toEqual({
      kind: 'displayId',
      displayId: 'MIN-000001',
    });
  });

  it('treats free text as general keyword path', () => {
    expect(parseActivityListSearchLookupIntent('summit briefing').kind).toBe(
      'none'
    );
  });
});
