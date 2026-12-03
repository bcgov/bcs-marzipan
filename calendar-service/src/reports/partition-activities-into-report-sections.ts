import { activityScheduledRangeOverlaps } from '@corpcal/shared';
import type {
  ReportResponse,
  ReportSectionData,
} from '@corpcal/shared/api/types';
import { resolveReportActivityDateWindow } from '@corpcal/shared/reports/reportDateRange';
import {
  mergeReportFilters,
  type ActivityListItem,
} from '@corpcal/shared/schemas';

function activityInSectionDateWindow(
  activity: ActivityListItem,
  reportName: string,
  pinnedDateRange: { start: string; end: string } | null
): boolean {
  if (!pinnedDateRange) {
    return true;
  }
  const window = resolveReportActivityDateWindow({
    reportName,
    pinnedDateRange,
  });
  return activityScheduledRangeOverlaps(activity.startDate, activity.endDate, {
    startDate: window.start,
    endDate: window.end,
    noStartDate: false,
    noEndDate: false,
  });
}

/**
 * Assigns pre-loaded activities into report section buckets (in-memory).
 *
 * Look Ahead family routes use this after a single report-level SQL window.
 * Section `filter.dateRange` overlaps are applied here only (not query overrides).
 * Non–Look Ahead reports still resolve section date pins per query in `reports.service`.
 */
export function partitionActivitiesIntoReportSections(
  report: ReportResponse,
  activities: ActivityListItem[]
): ReportSectionData[] {
  if (!report.config?.sections?.length) {
    return [];
  }

  const sortedSections = [...report.config.sections].sort(
    (a, b) => a.order - b.order
  );

  return sortedSections.map((sectionConfig) => {
    const mergedFilter = mergeReportFilters(
      report.config!.globalFilter,
      sectionConfig.filter
    );
    const bucketKey = mergedFilter?.lookAheadSection ?? null;
    const pinnedDateRange = mergedFilter?.dateRange ?? null;
    const sectionPinsDates = pinnedDateRange != null;

    const filtered = activities.filter((activity) => {
      if (bucketKey != null && activity.lookAheadSection !== bucketKey) {
        return false;
      }
      if (sectionPinsDates && pinnedDateRange) {
        return activityInSectionDateWindow(
          activity,
          report.name,
          pinnedDateRange
        );
      }
      return true;
    });

    return {
      id: sectionConfig.id,
      name: sectionConfig.name,
      order: sectionConfig.order,
      activities: filtered,
    };
  });
}
