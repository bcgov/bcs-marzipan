import { X } from 'lucide-react';
import type { ReactNode } from 'react';

import {
  ACTIVITY_LIST_LEGACY_EXCLUDED_FOOTER_MESSAGE,
  formatDeletedMatchCountForBar,
  formatTerminalMatchCountForBar,
  type ActivityListSearchTerminalUiState,
} from '@corpcal/shared';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function ActivityTableSearchTerminalBar({
  ui,
  deletedMatchCount,
  deletedMatchCountCapped,
  canViewDeleted,
  onShow,
  onShowDeleted,
  onDismiss,
  className,
}: {
  ui: ActivityListSearchTerminalUiState;
  deletedMatchCount: number;
  deletedMatchCountCapped: boolean;
  canViewDeleted: boolean;
  onShow: () => void;
  onShowDeleted: () => void;
  onDismiss: () => void;
  className?: string;
}) {
  const { barVariant, displayTerminalCount, terminalCountLabelCapped } = ui;

  if (barVariant === 'hidden' && !ui.showLegacyExcludedFooter) {
    return null;
  }

  const countLabel = formatTerminalMatchCountForBar(
    displayTerminalCount,
    terminalCountLabelCapped
  );

  const deletedLabel = formatDeletedMatchCountForBar(
    deletedMatchCount,
    deletedMatchCountCapped
  );

  let message: ReactNode = null;
  if (barVariant === 'legacyExcludedByFilters') {
    message = ACTIVITY_LIST_LEGACY_EXCLUDED_FOOTER_MESSAGE;
  } else if (barVariant === 'hiddenByStatusFilter') {
    message =
      'Completed or archived activities may match your search but are hidden by your status filter.';
  } else if (barVariant === 'noMatchesAnywhere') {
    message =
      'No activities match your search, including completed and archived.';
  } else if (barVariant === 'autoShowing') {
    message = `No active results. Showing ${countLabel} completed or archived ${
      displayTerminalCount === 1 ? 'activity' : 'activities'
    } for this search.`;
  } else if (barVariant === 'showingIncluded') {
    message = `Including ${countLabel} completed or archived ${
      displayTerminalCount === 1 ? 'result' : 'results'
    } alongside your active matches.`;
  } else if (barVariant === 'offerShow' || barVariant === 'offerShowDeleted') {
    message = (
      <>
        <span>
          {countLabel} completed or archived{' '}
          {displayTerminalCount === 1 ? 'result' : 'results'} match your search.
        </span>{' '}
        <Button
          type="button"
          variant="link"
          className="h-auto p-0 text-xs font-medium"
          onClick={onShow}
        >
          Show
        </Button>
      </>
    );
  }

  const legacyFooterLine =
    ui.showLegacyExcludedFooter && barVariant !== 'legacyExcludedByFilters' ? (
      <p className="mt-1">{ACTIVITY_LIST_LEGACY_EXCLUDED_FOOTER_MESSAGE}</p>
    ) : null;

  const showDeletedLink =
    canViewDeleted &&
    (deletedMatchCount > 0 || deletedMatchCountCapped) &&
    (barVariant === 'offerShowDeleted' ||
      barVariant === 'showingIncluded' ||
      (barVariant === 'autoShowing' && ui.shouldMergeTerminalRows));

  return (
    <div
      className={cn(
        'border-border text-muted-foreground flex items-start justify-between gap-2 border-t px-3 py-1.5 text-xs',
        'bg-[var(--fluent-brand-background-2)] shadow-[0_-2px_8px_rgba(15,23,42,0.08)]',
        className
      )}
      role="status"
    >
      <div className="min-w-0 flex-1 leading-snug">
        {message}
        {legacyFooterLine}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {showDeletedLink && !ui.shouldMergeDeletedRows ? (
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 text-xs font-medium"
            onClick={onShowDeleted}
          >
            Show deleted ({deletedLabel})
          </Button>
        ) : null}
        <button
          type="button"
          onClick={onDismiss}
          className="text-muted-foreground hover:text-foreground rounded p-0.5"
          aria-label="Dismiss"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
