import type { ReactNode, RefObject } from 'react';

import { TableScrollContainer } from '@/components/table/TableScrollContainer';
import { cn } from '@/lib/utils';

/** Reserve space so the last rows can scroll above the search terminal bar overlay. */
const SEARCH_TERMINAL_BAR_SCROLL_PADDING_CLASS = 'pb-11';

export interface ActivityTableLayoutProps {
  /** Ref forwarded to the scroll container for scroll-to-top on pagination. */
  scrollRef: RefObject<HTMLDivElement | null>;
  /** Content inside the scroll area (table, loading spinner, or empty state). */
  children: ReactNode;
  /** Pinned to the bottom of the table block, overlaying scroll content (e.g. terminal search bar). */
  bottomOverlay?: ReactNode;
}

/**
 * Shared layout shell for ActivityTable: scroll container only.
 * Filter and summary rows live in the parent above this layout.
 */
export function ActivityTableLayout({
  scrollRef,
  children,
  bottomOverlay,
}: ActivityTableLayoutProps) {
  const hasBottomOverlay = bottomOverlay != null;

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
      <TableScrollContainer
        ref={scrollRef}
        layout="fill"
        scrollClassName={cn(
          hasBottomOverlay && SEARCH_TERMINAL_BAR_SCROLL_PADDING_CLASS
        )}
      >
        {children}
      </TableScrollContainer>
      {hasBottomOverlay ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 overflow-hidden rounded-b-lg">
          <div className="pointer-events-auto">{bottomOverlay}</div>
        </div>
      ) : null}
    </div>
  );
}
