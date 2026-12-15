import { forwardRef, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import {
  TABLE_SCROLL_HEIGHT,
  tableContainer,
  tableScrollWrapper,
} from './tableConstants';

export interface TableScrollContainerProps {
  children: ReactNode;
  className?: string;
  /** Class names for the inner scroll element (merged with {@link tableScrollWrapper}). */
  scrollClassName?: string;
  /**
   * `fixed` — explicit height from {@link scrollHeight} (default).
   * `fill` — grow in a flex parent (`flex-1 min-h-0`); optional {@link scrollHeight} when parent sets height (e.g. dialogs).
   */
  layout?: 'fixed' | 'fill';
  /** Defaults to {@link TABLE_SCROLL_HEIGHT} when {@link layout} is `fixed`. */
  scrollHeight?: string;
  scrollAriaLabel?: string;
}

/**
 * Bordered flex column shell around a scrollable inner div ({@link tableScrollWrapper}).
 *
 * - `layout="fixed"` (default): outer height from {@link scrollHeight} / {@link TABLE_SCROLL_HEIGHT}
 *   (reports, calendar entry tables, dialogs).
 * - `layout="fill"`: outer uses `flex-1 min-h-0` inside a flex parent (management tables);
 *   pass {@link scrollHeight} only when the parent already sets height (e.g. dialogs).
 *
 * Forward the ref to the inner scroll div for scroll-to-top on pagination.
 */
export const TableScrollContainer = forwardRef<
  HTMLDivElement,
  TableScrollContainerProps
>(function TableScrollContainer(
  {
    children,
    className,
    scrollClassName,
    layout = 'fixed',
    scrollHeight = TABLE_SCROLL_HEIGHT,
    scrollAriaLabel,
  },
  ref
) {
  const fill = layout === 'fill';
  const outerStyle =
    fill && scrollHeight !== TABLE_SCROLL_HEIGHT
      ? { height: scrollHeight }
      : fill
        ? undefined
        : { height: scrollHeight };

  return (
    <div
      className={cn(tableContainer, fill && 'min-h-0 flex-1', className)}
      style={outerStyle}
    >
      <div
        ref={ref}
        className={cn(tableScrollWrapper, scrollClassName)}
        aria-label={scrollAriaLabel}
      >
        {children}
      </div>
    </div>
  );
});
