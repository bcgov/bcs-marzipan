import type { ReportActivityRow, ReportResponse } from '../api/types';
import { isCalendarDateString } from '../datetime';
import {
  effectiveReportFieldsIncludeEventLead,
  getEffectiveReportDetailText,
  getEffectiveReportFields,
  getEventPlannerLeadDisplayName,
} from './reportTypeConfig';

/** Default column headers for tabular report exports (CSV, Excel, PDF table). */
export const REPORT_EXPORT_COLUMNS = [
  'Section',
  'Date',
  'Time',
  'Status',
  'Activity Details',
  'Ref #',
  'MIN',
] as const;

export interface ReportExportTable {
  columns: readonly string[];
  rows: string[][];
}

/**
 * Minimal shape needed to build export rows (API report payload, independent of UI).
 * Section `activities` must already be sorted with `compareActivitiesForReport`.
 */
export interface ReportExportSource {
  report: ReportResponse;
  sections: Array<{
    name: string;
    activities: ReportActivityRow[];
  }>;
}

function escapeCsvCell(str: string): string {
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Builds a rectangular table from report API data. Same row logic as legacy CSV.
 */
export function buildReportExportTable(
  source: ReportExportSource
): ReportExportTable {
  const effectiveFields = getEffectiveReportFields(source.report);
  const rows: string[][] = [];

  for (const section of source.sections) {
    for (const activity of section.activities) {
      // Calendar dates are wire-format `YYYY-MM-DD`; pass them through to
      // export verbatim so the column matches the API value and never depends
      // on `process.env.TZ`.
      let date = '';
      if (activity.startDate) {
        if (isCalendarDateString(activity.startDate)) {
          date = activity.startDate;
        } else {
          console.warn(
            '[@corpcal/shared reportExportFormat] activity.startDate must be YYYY-MM-DD; omitting Date column',
            { displayId: activity.displayId, startDate: activity.startDate }
          );
        }
      }
      const time = activity.startTime || '';
      const status = activity.lookAheadStatus || '';
      const detailText = getEffectiveReportDetailText(
        activity,
        effectiveFields
      );
      const detailParts = [activity.title, detailText].filter(Boolean);
      if (effectiveReportFieldsIncludeEventLead(effectiveFields)) {
        const leadName = getEventPlannerLeadDisplayName(activity);
        if (leadName) detailParts.push(`Event lead: ${leadName}`);
      }
      const details = detailParts.join(' – ');
      const ref = activity.displayId || '';
      const min = activity.displayId
        ? activity.displayId.split('-')[0] || ''
        : '';

      rows.push([section.name, date, time, status, details, ref, min]);
    }
  }

  return { columns: REPORT_EXPORT_COLUMNS, rows };
}

/**
 * Serializes a {@link ReportExportTable} to CSV text (RFC-style quoting).
 */
export function serializeReportTableToCsv(table: ReportExportTable): string {
  const lines: string[] = [
    table.columns.map((c) => escapeCsvCell(c)).join(','),
  ];
  for (const row of table.rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }
  return lines.join('\n');
}
