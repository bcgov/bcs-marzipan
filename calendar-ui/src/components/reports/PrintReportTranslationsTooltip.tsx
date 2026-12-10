import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react';

import type { PrintPreviewUiContextValue } from '@corpcal/shared/reports/reportPrintHtml';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

function parseTranslationTooltipLines(tooltipText: string): string[] {
  return tooltipText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** Radix tooltips need a focusable trigger; the shared print shell passes a plain `div`. */
function focusableTooltipTrigger(row: ReactNode): ReactElement {
  if (isValidElement<{ tabIndex?: number }>(row)) {
    return cloneElement(row, { tabIndex: 0 });
  }
  return <span tabIndex={0}>{row}</span>;
}

export const printReportTranslationsTooltipUi: PrintPreviewUiContextValue = {
  wrapTranslationsTooltip(row: ReactNode, tooltipText: string | null) {
    if (!tooltipText?.trim()) {
      return row;
    }
    const lines = parseTranslationTooltipLines(tooltipText);
    return (
      <Tooltip>
        <TooltipTrigger asChild>{focusableTooltipTrigger(row)}</TooltipTrigger>
        <TooltipContent variant="light" sideOffset={4} className="max-w-xs">
          <ul className="list-none space-y-0.5 text-left">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </TooltipContent>
      </Tooltip>
    );
  },
};
