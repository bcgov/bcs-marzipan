import { useCallback, useEffect, useRef, useState } from 'react';

import {
  idsWithPositionChange,
  REORDER_ROW_HIGHLIGHT_MS,
} from '@/lib/reorderRowHighlight';

export function useReorderRowHighlight() {
  const [highlightedRowIds, setHighlightedRowIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [highlightTicks, setHighlightTicks] = useState<
    ReadonlyMap<string, number>
  >(() => new Map());
  const clearTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHighlight = useCallback(() => {
    if (clearTimeoutRef.current != null) {
      clearTimeout(clearTimeoutRef.current);
      clearTimeoutRef.current = null;
    }
    setHighlightedRowIds(new Set());
  }, []);

  const flashReorderedRows = useCallback(
    (before: readonly number[], after: readonly number[]) => {
      const changed = idsWithPositionChange(before, after);
      if (changed.length === 0) return;

      const idStrs = changed.map(String);
      if (clearTimeoutRef.current != null) {
        clearTimeout(clearTimeoutRef.current);
      }

      setHighlightTicks((prev) => {
        const next = new Map(prev);
        for (const id of idStrs) {
          next.set(id, (prev.get(id) ?? 0) + 1);
        }
        return next;
      });
      setHighlightedRowIds(new Set(idStrs));

      clearTimeoutRef.current = setTimeout(() => {
        setHighlightedRowIds(new Set());
        clearTimeoutRef.current = null;
      }, REORDER_ROW_HIGHLIGHT_MS);
    },
    []
  );

  useEffect(
    () => () => {
      if (clearTimeoutRef.current != null) {
        clearTimeout(clearTimeoutRef.current);
      }
    },
    []
  );

  return {
    highlightedRowIds,
    highlightTicks,
    flashReorderedRows,
    clearHighlight,
  };
}
