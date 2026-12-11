import { readFile } from 'fs/promises';
import { Readable } from 'stream';
import { Workbook } from 'exceljs';
import * as iconv from 'iconv-lite';

const SOURCE = 'corporate-calendar-legacy-csv-v1';
const REQUIRED_HEADERS = [
  'Id',
  'Title',
  'StartDateTime',
  'EndDateTime',
  'Details',
  'Status',
  'IsActive',
];

type SourceColumn = { header: string; value: string };
type LegacyRow = {
  displayId: string;
  externalReference: string;
  title: string | null;
  summary: string | null;
  startDate: string | null;
  endDate: string | null;
  lookAheadStatus: string | null;
  createdDateTime: string | null;
  leadOrgName: string | null;
  ministryName: string | null;
  locationName: string | null;
  searchableText: string;
  rawRecord: object;
};

function optional(value: string | undefined): string | null {
  const text = value?.trim();
  return !text || text.toUpperCase() === 'NULL' ? null : text;
}

function csvText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value !== 'string')
    throw new Error('CSV contains a non-text cell');
  return value;
}

function bounded(
  value: string | null,
  max: number,
  field: string
): string | null {
  if (value !== null && [...value].length > max) {
    throw new Error(`${field} exceeds its ${max}-character limit`);
  }
  return value;
}

function calendarDate(value: string | undefined, field: string): string | null {
  const text = optional(value);
  if (!text) return null;
  const isoMatch =
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?)?$/.exec(
      text
    );
  const slashMatch =
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AP]M))?)?$/i.exec(
      text
    );
  const parts = isoMatch
    ? {
        yearText: isoMatch[1],
        monthText: isoMatch[2],
        dayText: isoMatch[3],
        hour: isoMatch[4],
        minute: isoMatch[5],
        second: isoMatch[6],
        meridiem: undefined,
      }
    : slashMatch
      ? {
          yearText: slashMatch[3],
          monthText: slashMatch[1],
          dayText: slashMatch[2],
          hour: slashMatch[4],
          minute: slashMatch[5],
          second: slashMatch[6],
          meridiem: slashMatch[7],
        }
      : null;
  if (!parts) throw new Error(`${field} is not a valid supported date`);
  const { yearText, monthText, dayText, hour, minute, second, meridiem } =
    parts;
  const month = Number(monthText);
  const day = Number(dayText);
  const year = Number(yearText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    year < 100 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    (hour !== undefined &&
      (Number(hour) > (meridiem ? 12 : 23) ||
        (meridiem !== undefined && Number(hour) === 0) ||
        Number(minute) > 59 ||
        (second !== undefined && Number(second) > 59)))
  ) {
    throw new Error(`${field} is not a valid supported date`);
  }
  return `${yearText}-${monthText.padStart(2, '0')}-${dayText.padStart(2, '0')}`;
}

function booleanValue(
  value: string | undefined,
  field: string
): boolean | null {
  const text = optional(value);
  if (!text) return null;
  if (text === '1' || text.toLowerCase() === 'true') return true;
  if (text === '0' || text.toLowerCase() === 'false') return false;
  throw new Error(`${field} must be 0, 1, true, or false`);
}

function legacyInstant(
  value: string | undefined,
  field: string
): string | null {
  const text = optional(value);
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?$/.test(text)) {
    throw new Error(`${field} must be a timezone-free timestamp`);
  }
  calendarDate(text, field);
  const instant = new Date(`${text.replace(' ', 'T')}-07:00`);
  if (Number.isNaN(instant.getTime())) {
    throw new Error(`${field} must be a valid timestamp`);
  }
  return instant.toISOString();
}

function transform(columns: SourceColumn[]): LegacyRow {
  const source = Object.fromEntries(
    columns
      .filter((column) => column.header)
      .map(({ header, value }) => [header, value])
  );
  const id = optional(source.Id);
  if (!id) throw new Error('Id is required');
  const displayId = bounded(`LEGACY-${id}`, 128, 'displayId');
  if (!displayId) throw new Error('Id is required');
  bounded(id, 128, 'Id');
  const title = bounded(optional(source.Title), 255, 'Title');
  const summary = optional(source.Details);
  const startDate = calendarDate(source.StartDateTime, 'StartDateTime');
  const endDate = calendarDate(source.EndDateTime, 'EndDateTime');
  const leadOrgName = bounded(
    optional(source.LeadOrganization),
    255,
    'LeadOrganization'
  );
  const ministryName = bounded(
    optional(source.LeadMinistry) ?? optional(source.ContactMinistry),
    255,
    'LeadMinistry or ContactMinistry'
  );
  const locationName = bounded(
    optional(source.City) ?? optional(source.OtherCity),
    255,
    'City'
  );

  const isConfirmed = booleanValue(source.IsConfirmed, 'IsConfirmed');
  const isAllDay = booleanValue(source.IsAllDay, 'IsAllDay');
  const isCrossGovernment = booleanValue(
    source.IsCrossGovernment,
    'IsCrossGovernment'
  );
  const sharedWith = optional(source.SharedWith);
  const rawRecord = {
    __legacyImport: { source: SOURCE },
    sourceColumns: columns,
    category: optional(source.Categories),
    confidential: booleanValue(source.IsConfidential, 'IsConfidential'),
    issue: booleanValue(source.IsIssue, 'IsIssue'),
    tags: optional(source.Tags),
    significance: optional(source.Significance),
    notes: optional(source.Comments),
    executiveSummary: optional(source.HqComments),
    lookAheadSection: optional(source['Look Ahead Section']),
    dateStatus:
      isConfirmed === true || isAllDay === true
        ? 'Confirmed'
        : isConfirmed === false && isAllDay === false
          ? 'Not confirmed'
          : null,
    sharedWith: [
      ...(sharedWith ? [sharedWith] : []),
      ...(isCrossGovernment ? ['Share with All'] : []),
    ],
    lastUpdatedDateTime: legacyInstant(
      source['Last Updated at'],
      'Last Updated at'
    ),
    commsMaterials: optional(source.CommunicationMaterials),
    commsContactName: optional(source.CommContact),
    newsReleaseOrigin: optional(source.NROrigins),
    newsReleaseDistribution: optional(source.Distribution),
    translations: optional(source.Translations),
    premierStatus: optional(source.PremierRequested),
    governmentRepresentatives: optional(source.GovRep),
    eventPlanners: optional(source.EventPlanner),
    venueCity:
      [optional(source.Venue), locationName].filter(Boolean).join(', ') || null,
  };
  return {
    displayId,
    externalReference: id,
    title,
    summary,
    startDate,
    endDate,
    lookAheadStatus: bounded(optional(source.HqStatusId), 64, 'HqStatusId'),
    createdDateTime: legacyInstant(source['Created at'], 'Created at'),
    leadOrgName,
    ministryName,
    locationName,
    searchableText: [
      displayId,
      title,
      summary,
      leadOrgName,
      ministryName,
      locationName,
      optional(source.Keywords),
      optional(source.Tags),
    ]
      .filter(Boolean)
      .join(' '),
    rawRecord,
  };
}

export async function readLegacyCsv(
  path: string,
  encoding: 'utf-8' | 'windows-1252'
): Promise<LegacyRow[]> {
  const workbook = new Workbook();
  let sheet;
  try {
    const bytes = await readFile(path);
    let text: string;
    if (encoding === 'windows-1252') {
      text = iconv.decode(bytes, 'cp1252');
    } else {
      text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    }
    sheet = await workbook.csv.read(Readable.from([text]), {
      map: (value: string) => value,
    });
  } catch {
    throw new Error(
      'Could not read the CSV. Check its encoding and CSV syntax.'
    );
  }
  const headerRow = sheet.getRow(1);
  const headers = Array.from({ length: headerRow.cellCount }, (_, index) =>
    csvText(headerRow.getCell(index + 1).value)
      .replace(/^\uFEFF/, '')
      .trim()
  );
  const names = headers.filter(Boolean);
  if (new Set(names).size !== names.length)
    throw new Error('Duplicate CSV headers');
  for (const required of REQUIRED_HEADERS) {
    if (!names.includes(required))
      throw new Error(`Missing required column: ${required}`);
  }
  const rows: LegacyRow[] = [];
  const ids = new Set<string>();
  for (let index = 2; index <= sheet.rowCount; index++) {
    const row = sheet.getRow(index);
    if (row.cellCount > headers.length)
      throw new Error(`Row ${index}: too many columns`);
    const columns = headers.map((header, column) => ({
      header,
      value: csvText(row.getCell(column + 1).value),
    }));
    if (columns.every(({ value }) => value === '')) continue;
    if (columns.some(({ value }) => value.includes('\0'))) {
      throw new Error(`Row ${index}: NUL characters are not supported`);
    }
    let result: LegacyRow;
    try {
      result = transform(columns);
    } catch (error) {
      if (error instanceof Error)
        throw new Error(`Row ${index}: ${error.message}`);
      throw error;
    }
    if (ids.has(result.displayId))
      throw new Error(`Row ${index}: duplicate Id`);
    ids.add(result.displayId);
    rows.push(result);
  }
  if (rows.length === 0) throw new Error('CSV contains no activity rows');
  return rows;
}

function literal(value: string | null): string {
  return value === null ? 'NULL' : `'${value.replace(/'/g, "''")}'`;
}

export function generateLegacySql(rows: LegacyRow[]): string {
  const batches: string[] = [];
  for (let i = 0; i < rows.length; i += 500) {
    const values = rows
      .slice(i, i + 500)
      .map((row) =>
        [
          row.displayId,
          row.externalReference,
          row.title,
          row.summary,
          row.startDate,
          row.endDate,
          row.lookAheadStatus,
          row.createdDateTime,
          row.leadOrgName,
          row.ministryName,
          row.locationName,
          row.searchableText,
          JSON.stringify(row.rawRecord),
        ]
          .map(literal)
          .join(', ')
      );
    batches.push(
      `INSERT INTO legacy_import_stage VALUES\n(${values.join('),\n(')});`
    );
  }
  return `BEGIN;
SET LOCAL standard_conforming_strings = on;
SET LOCAL client_encoding = 'UTF8';
LOCK TABLE legacy_activities IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE legacy_import_stage (
  display_id text PRIMARY KEY, external_reference text, title text, summary text,
  start_date date, end_date date, look_ahead_status text, created_date_time timestamptz,
  lead_org_name text, ministry_name text,
  location_name text, searchable_text text, raw_record jsonb
) ON COMMIT DROP;
${batches.join('\n')}
DO $legacy_import$
BEGIN
  IF (SELECT count(*) FROM activity_statuses WHERE name = 'archived') <> 1 THEN
    RAISE EXCEPTION 'The archived activity status must exist exactly once';
  END IF;
  IF EXISTS (
    SELECT 1 FROM legacy_import_stage s
    JOIN legacy_activities a ON a.display_id = s.display_id
    WHERE (a.raw_record #>> '{__legacyImport,source}') IS NOT NULL
      AND (a.raw_record #>> '{__legacyImport,source}') <> '${SOURCE}'
  ) THEN
    RAISE EXCEPTION 'A legacy display ID belongs to another source; no records imported';
  END IF;
END
$legacy_import$;
INSERT INTO legacy_activities (
  display_id, external_reference, title, summary, start_date, end_date,
  activity_status_id, look_ahead_status, created_date_time,
  lead_org_name, ministry_name, location_name, searchable_text, raw_record
)
SELECT display_id, external_reference, title, summary, start_date, end_date,
  (SELECT id FROM activity_statuses WHERE name = 'archived'),
  look_ahead_status, created_date_time,
  lead_org_name, ministry_name, location_name, searchable_text, raw_record
FROM legacy_import_stage
ON CONFLICT (display_id) DO UPDATE SET
  external_reference = EXCLUDED.external_reference, title = EXCLUDED.title,
  summary = EXCLUDED.summary, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date,
  activity_status_id = EXCLUDED.activity_status_id, look_ahead_status = EXCLUDED.look_ahead_status,
  created_date_time = EXCLUDED.created_date_time, lead_org_name = EXCLUDED.lead_org_name,
  ministry_name = EXCLUDED.ministry_name, location_name = EXCLUDED.location_name,
  searchable_text = EXCLUDED.searchable_text, raw_record = EXCLUDED.raw_record;
COMMIT;
`;
}
