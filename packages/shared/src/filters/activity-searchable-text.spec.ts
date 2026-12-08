import { describe, expect, it } from 'vitest';

import { createMockActivityResponse } from '../test-utils/activity-response.fixture';
import {
  activityMatchesSearchKeyword,
  activityResponseToSearchableInput,
} from './activity-searchable-text';

describe('activityMatchesSearchKeyword', () => {
  it('matches comms material display names', () => {
    const activity = createMockActivityResponse({
      title: 'Unrelated title',
      commsMaterials: ['Media advisory', 'Backgrounder'],
    });
    const input = activityResponseToSearchableInput(activity);
    expect(activityMatchesSearchKeyword(input, 'backgrounder')).toBe(true);
    expect(activityMatchesSearchKeyword(input, 'podcast')).toBe(false);
  });

  it('matches translation language names', () => {
    const activity = createMockActivityResponse({
      title: 'Unrelated title',
      translationsRequired: ['French', 'Punjabi'],
    });
    const input = activityResponseToSearchableInput(activity);
    expect(activityMatchesSearchKeyword(input, 'punjabi')).toBe(true);
    expect(activityMatchesSearchKeyword(input, 'mandarin')).toBe(false);
  });
});
