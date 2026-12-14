import { useEffect, useRef } from 'react';

const LIVE_ROW_HIGHLIGHT_CLASS = 'live-row-highlight';

/**
 * Stable row mount + restarted CSS flash when {@link highlightTicks} bumps
 * (avoids changing React `key` and losing focus on step reorder buttons).
 */
export function useReorderHighlightRow(
  rowId: string,
  highlightedRowIds?: ReadonlySet<string>,
  highlightTicks?: ReadonlyMap<string, number>
) {
  const rowRef = useRef<HTMLTableRowElement>(null);
  const isHighlighted = highlightedRowIds?.has(rowId) ?? false;
  const tick = highlightTicks?.get(rowId);

  useEffect(() => {
    const el = rowRef.current;
    if (!el || !isHighlighted) return;
    el.classList.remove(LIVE_ROW_HIGHLIGHT_CLASS);
    void el.offsetWidth;
    el.classList.add(LIVE_ROW_HIGHLIGHT_CLASS);
  }, [isHighlighted, tick, rowId]);

  return { rowRef, isHighlighted, highlightClass: LIVE_ROW_HIGHLIGHT_CLASS };
}
