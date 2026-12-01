import { TriangleAlert } from 'lucide-react';

export interface ReportLargeRangeWarningProps {
  showLargeRangeWarning: boolean;
  wasClamped?: boolean;
}

/** Joined copy for large-range / clamp warnings (tooltip, aria-describedby, inline). */
export function getReportRangeWarningMessage(options: {
  showLargeRangeWarning: boolean;
  wasClamped?: boolean;
}): string | null {
  const { showLargeRangeWarning, wasClamped = false } = options;
  if (!showLargeRangeWarning && !wasClamped) {
    return null;
  }
  const messages: string[] = [];
  if (wasClamped) {
    messages.push('Date range adjusted to 2-year maximum.');
  }
  if (showLargeRangeWarning) {
    messages.push('Large date range — report may load slowly.');
  }
  return messages.join(' ');
}

export function ReportLargeRangeWarning({
  showLargeRangeWarning,
  wasClamped = false,
}: ReportLargeRangeWarningProps) {
  const message = getReportRangeWarningMessage({
    showLargeRangeWarning,
    wasClamped,
  });
  if (message == null) {
    return null;
  }

  return (
    <p className="text-bc-gold-dark flex items-center gap-1.5 text-sm">
      <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </p>
  );
}
