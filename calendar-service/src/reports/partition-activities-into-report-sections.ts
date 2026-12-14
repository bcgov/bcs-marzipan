import {
  activityScheduledRangeOverlaps,
  compareActivitiesForReport,
} from '@corpcal/shared';
import type {
  ReportResponse,
  ReportSectionData,
} from '@corpcal/shared/api/types';
import {
  activityQualifiesForLongTermOutlookSection,
  LONG_TERM_LOOK_AHEAD_FILTER_KEY,
} from '@corpcal/shared/reports/look-ahead';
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

export type PartitionActivitiesIntoReportSectionsOptions = {
  /** Report-level scheduled window start (`YYYY-MM-DD`) for long-term qualification. */
  reportWindowStart?: string;
};

/**
 * Assigns pre-loaded activities into report section buckets (in-memory).
 *
 * Look Ahead family routes use this after a single report-level SQL window.
 * Section `filter.dateRange` overlaps are applied here only (not query overrides).
 * Non–Look Ahead reports still resolve section date pins per query in `reports.service`.
 */
export function partitionActivitiesIntoReportSections(
  report: ReportResponse,
  activities: ActivityListItem[],
  options: PartitionActivitiesIntoReportSectionsOptions = {}
): ReportSectionData[] {
  if (!report.config?.sections?.length) {
    return [];
  }

  const sortedSections = [...report.config.sections].sort(
    (a, b) => a.order - b.order
  );

  const reportWindowStart = options.reportWindowStart;

  return sortedSections.map((sectionConfig) => {
    const mergedFilter = mergeReportFilters(
      report.config!.globalFilter,
      sectionConfig.filter
    );
    const isLongTermSection = mergedFilter?.longTermOutlook === true;
    const bucketKey = isLongTermSection
      ? null
      : (mergedFilter?.lookAheadSection ?? null);
    const pinnedDateRange = mergedFilter?.dateRange ?? null;
    const sectionPinsDates = pinnedDateRange != null;

    const filtered = activities
      .filter((activity) => {
        if (isLongTermSection) {
          return activityQualifiesForLongTermOutlookSection({
            isLongTermOutlook: activity.isLongTermOutlook ?? false,
            lookAheadSection: activity.lookAheadSection ?? null,
            startDate: activity.startDate,
            reportWindowStart: reportWindowStart ?? null,
          });
        }

        if (bucketKey != null && activity.lookAheadSection !== bucketKey) {
          return false;
        }

        if (
          bucketKey != null &&
          activityQualifiesForLongTermOutlookSection({
            isLongTermOutlook: activity.isLongTermOutlook ?? false,
            lookAheadSection: activity.lookAheadSection ?? null,
            startDate: activity.startDate,
            reportWindowStart: reportWindowStart ?? null,
          })
        ) {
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
      })
      .sort(compareActivitiesForReport);

    return {
      id: sectionConfig.id,
      name: sectionConfig.name,
      order: sectionConfig.order,
      activities: filtered,
    };
  });
}

/** Filter sentinel used in activity list UI for the long-term outlook flag. */
export { LONG_TERM_LOOK_AHEAD_FILTER_KEY };
