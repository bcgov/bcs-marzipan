import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TOAST_DURATION_MS } from '@/lib/toast-durations';

import {
  LOOK_AHEAD_SECTION_AUTOMATIC_CHANGE_TOAST_ID,
  showLookAheadSectionAutomaticChangeUndoToast,
} from './look-ahead-section-automatic-change-toast';

const mockToastInfo = vi.fn();

vi.mock('sonner', () => ({
  toast: {
    info: (...args: unknown[]) => mockToastInfo(...args),
  },
}));

describe('showLookAheadSectionAutomaticChangeUndoToast', () => {
  beforeEach(() => {
    mockToastInfo.mockClear();
  });

  it('uses stable id, info duration, title, description, and undo action', () => {
    const onUndo = vi.fn();

    showLookAheadSectionAutomaticChangeUndoToast({
      sectionLabel: 'Issues',
      onUndo,
    });

    expect(mockToastInfo).toHaveBeenCalledWith('Look Ahead section updated', {
      id: LOOK_AHEAD_SECTION_AUTOMATIC_CHANGE_TOAST_ID,
      description: 'Section changed to Issues',
      duration: TOAST_DURATION_MS.info,
      action: { label: 'Undo', onClick: onUndo },
    });
  });
});
