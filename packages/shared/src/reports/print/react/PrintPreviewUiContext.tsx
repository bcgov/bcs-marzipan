import { createContext, useContext, type ReactNode } from 'react';

export type PrintPreviewUiContextValue = {
  /**
   * In-app print preview: wraps a translations row (single element) in an
   * interactive tooltip. Omit for PDF / static HTML (native `title` fallback).
   */
  wrapTranslationsTooltip?: (
    row: ReactNode,
    tooltipText: string | null
  ) => ReactNode;
};

const PrintPreviewUiContext = createContext<PrintPreviewUiContextValue>({});

export function PrintPreviewUiProvider({
  value,
  children,
}: {
  value: PrintPreviewUiContextValue;
  children: ReactNode;
}) {
  return (
    <PrintPreviewUiContext.Provider value={value}>
      {children}
    </PrintPreviewUiContext.Provider>
  );
}

export function usePrintPreviewUi(): PrintPreviewUiContextValue {
  return useContext(PrintPreviewUiContext);
}

export function PrintTranslationsTooltipShell({
  className,
  children,
  tooltipText,
}: {
  className: string;
  children: ReactNode;
  tooltipText: string | null;
}) {
  const { wrapTranslationsTooltip } = usePrintPreviewUi();
  const row = <div className={className}>{children}</div>;
  if (wrapTranslationsTooltip && tooltipText) {
    return <>{wrapTranslationsTooltip(row, tooltipText)}</>;
  }
  return (
    <div className={className} title={tooltipText ?? undefined}>
      {children}
    </div>
  );
}
