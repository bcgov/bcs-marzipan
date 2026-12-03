import { REPORT_LARGE_RANGE_WARNING_DAYS } from './reportDateRangePolicy';

export interface LargeReportRangeWarningInput {
  spanDays: number;
  /** Override default {@link REPORT_LARGE_RANGE_WARNING_DAYS} (e.g. Look Ahead family). */
  warningDays?: number;
}

export function shouldWarnLargeReportRange(
  input: LargeReportRangeWarningInput
): boolean {
  const threshold = input.warningDays ?? REPORT_LARGE_RANGE_WARNING_DAYS;
  return input.spanDays > threshold;
}
