import type { ReportDataMeta } from '@corpcal/shared/api/types';
import {
  shouldWarnLargeReportRange,
  type NormalizedReportDateRange,
} from '@corpcal/shared/reports/reportDateRange';

export interface ReportRangeWarnings {
  showLargeRangeWarning: boolean;
  wasDateRangeClamped: boolean;
}

/** Derives clamp/large-range warnings from current filters or settled fetch meta. */
export function deriveReportRangeWarnings(options: {
  resolvedReportDateRange: NormalizedReportDateRange | null;
  dataMeta: ReportDataMeta | undefined;
  isPlaceholderData: boolean;
  /** e.g. {@link LOOK_AHEAD_LARGE_RANGE_WARNING_DAYS} for curated Look Ahead. */
  largeRangeWarningDays?: number;
}): ReportRangeWarnings {
  const {
    resolvedReportDateRange,
    dataMeta,
    isPlaceholderData,
    largeRangeWarningDays,
  } = options;
  const warnInput = (spanDays: number) => ({
    spanDays,
    warningDays: largeRangeWarningDays,
  });
  if (!resolvedReportDateRange) {
    return { showLargeRangeWarning: false, wasDateRangeClamped: false };
  }

  if (isPlaceholderData) {
    return {
      showLargeRangeWarning: shouldWarnLargeReportRange(
        warnInput(resolvedReportDateRange.spanDays)
      ),
      wasDateRangeClamped: resolvedReportDateRange.wasClamped ?? false,
    };
  }

  return {
    showLargeRangeWarning:
      dataMeta?.largeResultWarning ??
      shouldWarnLargeReportRange(warnInput(resolvedReportDateRange.spanDays)),
    wasDateRangeClamped:
      dataMeta?.wasClamped ?? resolvedReportDateRange.wasClamped ?? false,
  };
}
