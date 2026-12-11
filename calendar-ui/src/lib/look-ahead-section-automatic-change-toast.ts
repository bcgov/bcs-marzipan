import { toast } from 'sonner';

import { TOAST_DURATION_MS } from '@/lib/toast-durations';

export const LOOK_AHEAD_SECTION_AUTOMATIC_CHANGE_TOAST_ID =
  'look-ahead-section-automatic-change';

export function showLookAheadSectionAutomaticChangeUndoToast(options: {
  sectionLabel: string;
  onUndo: () => void;
}): void {
  toast.info('Look Ahead section updated', {
    id: LOOK_AHEAD_SECTION_AUTOMATIC_CHANGE_TOAST_ID,
    description: `Section changed to ${options.sectionLabel}`,
    duration: TOAST_DURATION_MS.info,
    action: {
      label: 'Undo',
      onClick: options.onUndo,
    },
  });
}
