import type {
  ReportDataMeta,
  ReportDataResponse,
  ReportSectionData,
} from '@corpcal/shared/api/types';
import {
  EXEC_LOOK_AHEAD_REPORT_NAME,
  LOOK_AHEAD_REPORT_NAME,
} from '@corpcal/shared/reports/look-ahead';
import {
  LOOK_AHEAD_LARGE_RANGE_WARNING_DAYS,
  shouldWarnLargeReportRange,
  type NormalizedReportDateRange,
} from '@corpcal/shared/reports/reportDateRange';

export function buildReportDataMeta(
  reportName: string,
  dateWindow: NormalizedReportDateRange,
  sections: ReportSectionData[]
): ReportDataMeta {
  const activityCount = sections.reduce(
    (total, section) => total + section.activities.length,
    0
  );
  const isLookAheadFamily =
    reportName === LOOK_AHEAD_REPORT_NAME ||
    reportName === EXEC_LOOK_AHEAD_REPORT_NAME;

  return {
    resolvedDateRange: {
      start: dateWindow.start,
      end: dateWindow.end,
    },
    wasClamped: dateWindow.wasClamped,
    inferredBound: dateWindow.inferredBound,
    activityCount,
    largeResultWarning: shouldWarnLargeReportRange({
      spanDays: dateWindow.spanDays,
      warningDays: isLookAheadFamily
        ? LOOK_AHEAD_LARGE_RANGE_WARNING_DAYS
        : undefined,
    }),
  };
}

export function withReportMeta(
  reportName: string,
  response: Omit<ReportDataResponse, 'meta'>,
  dateWindow: NormalizedReportDateRange
): ReportDataResponse {
  return {
    ...response,
    meta: buildReportDataMeta(reportName, dateWindow, response.sections),
  };
}
