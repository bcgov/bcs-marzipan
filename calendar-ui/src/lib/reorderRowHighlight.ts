import { LIVE_ROW_HIGHLIGHT_ANIMATION_MS } from '@/lib/liveActivitySync';

/** Ids whose index changed between two orderings (e.g. after drag or step reorder). */
export function idsWithPositionChange(
  before: readonly number[],
  after: readonly number[]
): number[] {
  const prevIndex = new Map(before.map((id, index) => [id, index]));
  return after.filter((id, index) => prevIndex.get(id) !== index);
}

export { LIVE_ROW_HIGHLIGHT_ANIMATION_MS as REORDER_ROW_HIGHLIGHT_MS };
