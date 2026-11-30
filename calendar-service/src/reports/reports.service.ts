import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq } from 'drizzle-orm';

import { reports } from '@corpcal/database/schema';
import {
  resolveReportHydrationProfile,
  type Visibility,
} from '@corpcal/shared';
import type {
  LookAheadFamilyReportDataResponse,
  ReportDataResponse,
  ReportResponse,
  ReportSectionData,
} from '@corpcal/shared/api/types';
import { DEFAULT_CUSTOM_REPORT_FIELD_CONFIG } from '@corpcal/shared/reports/customReportFieldConfig';
import {
  allowedLookAheadSectionKeysFromReports,
  EXEC_LOOK_AHEAD_REPORT_NAME,
  LOOK_AHEAD_REPORT_NAME,
  LOOK_AHEAD_SOURCE_REPORT_NAMES,
  resolveLookAheadSectionRows,
} from '@corpcal/shared/reports/look-ahead';
import {
  buildLookAheadCoverDateRangeLine,
  buildTranslationLanguageLabelResolver,
  renderLookAheadCoverOverlayHtml,
  type LookAheadCoverOverlayRow,
} from '@corpcal/shared/reports/print/react';
import { resolveReportActivityDateWindow } from '@corpcal/shared/reports/reportDateRange';
import {
  buildReportExportTable,
  serializeReportTableToCsv,
} from '@corpcal/shared/reports/reportExportFormat';
import {
  buildLookAheadReportPdfHeaderTemplateHtml,
  buildReportPdfFooterTemplateHtml,
  getReportTemplateHtml,
  REPORT_PRINT_BODY_PDF_LAYOUT_TO_LETTER_SCALE,
  REPORT_PRINT_COVER_PDF_LAYOUT_TO_LETTER_SCALE,
  REPORT_PRINT_LANDSCAPE_PDF_LAYOUT_TO_LETTER_SCALE,
  wrapReportHtmlDocument,
} from '@corpcal/shared/reports/reportPrintHtml';
import { getEffectiveReportFields } from '@corpcal/shared/reports/reportTypeConfig';
import {
  buildCalendarMonthSections,
  groupActivitiesByMonthSection,
  resolveThirtySixtyNinetyQueryWindow,
} from '@corpcal/shared/reports/thirty-sixty-ninety';
import {
  mergeReportFilters,
  reportConfigSchema,
  reportDataQueryToActivityFindAllFilters,
  type FilterActivitiesQueryParams,
  type ReportDataQueryParams,
} from '@corpcal/shared/schemas';
import { trimTrailingSlashes } from '@corpcal/shared/utils';

import { ActivitiesService } from '../activities/services/activities.service';
import { DatabaseService } from '../database/database.service';
import { ApplicationSettingsService } from '../locks/application-settings.service';
import { LookupsService } from '../lookups/lookups.service';
import type { RequestContext as RequestContextType } from '../policy/dto/user-context.dto';
import { assertReportTypeAccess } from './assert-report-type-access';
import { finalizeLookAheadFamilyReportData } from './finalize-look-ahead-report-data';
import { renderReportTableToExcelBuffer } from './formatters/report-excel.formatter';
import {
  buildLookAheadFamilyReportData,
  canIncludeExecLookAheadSlice,
  isLookAheadFamilyReportNameForDelegate,
} from './look-ahead-family-report-data';
import { mergePinnedLookAheadSection } from './merge-pinned-look-ahead-section';
import { mergePdfBuffersInOrder } from './merge-report-pdfs';
import { PdfGeneratorService } from './pdf-generator.service';
import {
  buildLookAheadReportCoverDataUrl,
  buildPrintFontFaceCss,
} from './print-assets';
import { filterActivityResponsesBySearchKeyword } from './report-activity-search';
import { withReportMeta } from './report-data-meta';

/** Look Ahead family reports that use the shared letter-size cover in PDF export only. */
const REPORT_TYPES_WITH_LOOK_AHEAD_COVER = new Set(['look-ahead', 'exec']);

/** Reports that use the shared confidential header band in PDF body export. */
const REPORT_TYPES_WITH_LOOK_AHEAD_HEADER = new Set([
  'look-ahead',
  'exec',
  'thirty-sixty-ninety',
  'planning',
]);

/** Report types whose PDF footer omits the Changed glossary hint. */
const REPORT_TYPES_WITHOUT_CHANGED_FOOTER_HINT = new Set([
  'thirty-sixty-ninety',
  'planning',
]);

function pickDefinedActivityFilters(
  filters: FilterActivitiesQueryParams
): Partial<FilterActivitiesQueryParams> {
  return Object.fromEntries(
    Object.entries(filters).filter(([, v]) => v !== undefined)
  );
}

/** When the report section already pins the activity date window, query dates must not override it. */
function withoutActivityStartDateWindow(
  filters: Partial<FilterActivitiesQueryParams>
): Partial<FilterActivitiesQueryParams> {
  const { startDateFrom: _f, startDateTo: _t, ...rest } = filters;
  return rest;
}

function applyScheduledDateWindowToFilters(
  filters: FilterActivitiesQueryParams,
  start: string | undefined,
  end: string | undefined
): void {
  if (start) {
    filters.startDateFrom = start;
  }
  if (end) {
    filters.startDateTo = end;
  }
  if (start ?? end) {
    filters.scheduledDateRangeOverlaps = true;
  }
}

/** User query filters ready to merge onto section-scoped activity queries. */
function applyLookAheadReportInclusionFilters(
  reportName: string,
  filters: FilterActivitiesQueryParams,
  allowedLookAheadSectionKeys: string[] | undefined
): void {
  if (
    (LOOK_AHEAD_SOURCE_REPORT_NAMES as readonly string[]).includes(reportName)
  ) {
    filters.requireAssignedLookAheadSection = true;
    if (
      allowedLookAheadSectionKeys != null &&
      allowedLookAheadSectionKeys.length > 0
    ) {
      filters.allowedLookAheadSectionKeys = allowedLookAheadSectionKeys;
    }
  }
}

function buildUserActivityFilterOverlay(
  filters: FilterActivitiesQueryParams,
  sectionPinsStartDateWindow: boolean
): Partial<FilterActivitiesQueryParams> {
  const picked = pickDefinedActivityFilters(filters);
  const overlay = sectionPinsStartDateWindow
    ? withoutActivityStartDateWindow(picked)
    : picked;
  const { startDateFrom: _f, startDateTo: _t, ...withoutDates } = overlay;
  return withoutDates;
}

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly activitiesService: ActivitiesService,
    private readonly pdfGeneratorService: PdfGeneratorService,
    private readonly configService: ConfigService,
    private readonly applicationSettings: ApplicationSettingsService,
    private readonly lookupsService: LookupsService
  ) {}

  /**
   * Public URL used to build absolute activity links inside generated reports.
   * Resolved once per request from `PUBLIC_APP_BASE_URL` (see `.env.example`)
   * with a safe local fallback so development does not require extra config.
   */
  private getPublicAppBaseUrl(): string {
    const raw = this.configService.get<string>('PUBLIC_APP_BASE_URL');
    const trimmed = raw?.trim();
    if (trimmed && trimmed.length > 0) return trimTrailingSlashes(trimmed);

    if (this.configService.get<string>('NODE_ENV') === 'production') {
      throw new Error(
        'PUBLIC_APP_BASE_URL must be configured in production to generate report activity links.'
      );
    }

    return 'http://localhost:3000';
  }

  /**
   * HTML for the first PDF sheet only (not used in calendar-ui print preview).
   */
  private async buildLookAheadCoverPageHtmlForPdf(
    reportType: string,
    data: ReportDataResponse
  ): Promise<string> {
    if (!REPORT_TYPES_WITH_LOOK_AHEAD_COVER.has(reportType)) {
      return '';
    }
    const dataUrl = buildLookAheadReportCoverDataUrl();
    if (!dataUrl) {
      this.logger.warn(
        'Look Ahead cover image missing from @corpcal/shared assets/reports; PDF export continues without a cover page.'
      );
      return '';
    }
    const { contactPhone, contactEmail } =
      await this.applicationSettings.getLookAheadReportCoverContact();
    const overlay = renderLookAheadCoverOverlayHtml({
      dateRangeLine: buildLookAheadCoverDateRangeLine(data),
      contactPhone,
      contactEmail,
      sectionRows: this.buildLookAheadCoverSectionRows(data.report),
    });
    return `<div class="corpcal-print-cover-sheet" role="presentation"><div class="corpcal-print-cover-inner"><img src="${dataUrl}" alt="" decoding="async"/>${overlay}</div></div>`;
  }

  /**
   * Resolve the cover legend rows for the look-ahead PDF cover from the report's
   * config. Returns an empty list when config is missing so the cover renders
   * without a contents block (preserving prior PDF layout when seeds are stale).
   * Cover footer phone and email are loaded separately from application settings.
   */
  private buildLookAheadCoverSectionRows(
    report: ReportResponse
  ): LookAheadCoverOverlayRow[] {
    if (!report.config) return [];
    return resolveLookAheadSectionRows(report.config).map((row) => ({
      label: row.reportLegendLabel,
      legendColor: row.legendColor,
    }));
  }

  /**
   * Get a report by name
   * @param reportName - The report name (e.g., 'look-ahead')
   * @returns Report details or null if not found
   */
  async findReportByName(reportName: string): Promise<ReportResponse | null> {
    const [result] = await this.databaseService.db
      .select()
      .from(reports)
      .where(and(eq(reports.name, reportName), eq(reports.isActive, true)))
      .limit(1);

    if (!result) {
      return null;
    }

    // Validate and parse config JSONB field
    let config = null;
    if (result.config) {
      const configResult = reportConfigSchema.safeParse(result.config);
      if (configResult.success) {
        config = configResult.data;
      } else {
        // Log validation error but don't fail the request
        this.logger.warn(
          `Invalid report config for report ${result.id}: ${configResult.error.message}`
        );
      }
    }

    return {
      id: result.id,
      name: result.name,
      displayName: result.displayName,
      sortOrder: result.sortOrder,
      isActive: result.isActive,
      visibility:
        (result.visibility as Visibility) ?? ('team' satisfies Visibility),
      config,
      description: result.description,
    };
  }

  private customReportEffectiveFieldKeys(): string[] {
    return DEFAULT_CUSTOM_REPORT_FIELD_CONFIG.filter((f) => f.selected).map(
      (f) => f.key
    );
  }

  private async resolveAllowedLookAheadSectionKeysForFamily(
    loadedReport: ReportResponse
  ): Promise<string[]> {
    const configsByName = new Map<string, ReportResponse>([
      [loadedReport.name, loadedReport],
    ]);
    const missingNames = LOOK_AHEAD_SOURCE_REPORT_NAMES.filter(
      (name) => !configsByName.has(name)
    );
    if (missingNames.length > 0) {
      const extra = await Promise.all(
        missingNames.map((name) => this.findReportByName(name))
      );
      for (const report of extra) {
        if (report) {
          configsByName.set(report.name, report);
        }
      }
    }
    const configs = LOOK_AHEAD_SOURCE_REPORT_NAMES.map((name) =>
      configsByName.get(name)
    ).filter((r): r is ReportResponse => r != null);
    return allowedLookAheadSectionKeysFromReports(configs);
  }

  private hydrationFieldsForReport(report: ReportResponse): readonly string[] {
    const fields = getEffectiveReportFields(report);
    if (report.name === 'look-ahead') {
      return fields.filter((key) => key !== 'title' && key !== 'summary');
    }
    return fields;
  }

  private async findActivitiesForReport(
    reportName: string,
    filters: FilterActivitiesQueryParams,
    ctx: RequestContextType,
    effectiveFields: readonly string[],
    query: ReportDataQueryParams
  ) {
    const profile = resolveReportHydrationProfile({
      effectiveFields,
      query,
    });
    const publicationScope = (
      LOOK_AHEAD_SOURCE_REPORT_NAMES as readonly string[]
    ).includes(reportName);
    return this.activitiesService.findAll(filters, ctx, {
      profile,
      outputShape: 'list',
      publicationScope,
    });
  }

  private async withLookAheadFinalization(
    reportName: string,
    data: ReportDataResponse,
    ctx: RequestContextType
  ): Promise<ReportDataResponse> {
    return finalizeLookAheadFamilyReportData(
      this.activitiesService,
      reportName,
      data,
      ctx
    );
  }

  /**
   * Curated Look Ahead page: one activity load, corporate + optional exec payloads.
   */
  async getLookAheadFamilyReportData(
    query: ReportDataQueryParams,
    ctx: RequestContextType
  ): Promise<LookAheadFamilyReportDataResponse> {
    assertReportTypeAccess(LOOK_AHEAD_REPORT_NAME, ctx.user?.permissions);
    const includeExec = canIncludeExecLookAheadSlice(ctx.user?.permissions);
    if (includeExec) {
      assertReportTypeAccess(
        EXEC_LOOK_AHEAD_REPORT_NAME,
        ctx.user?.permissions
      );
    }
    return buildLookAheadFamilyReportData(
      {
        findReportByName: (name) => this.findReportByName(name),
        activitiesService: this.activitiesService,
      },
      query,
      ctx,
      { includeExec }
    );
  }

  private async getLookAheadFamilySlice(
    reportName: string,
    query: ReportDataQueryParams,
    ctx: RequestContextType
  ): Promise<ReportDataResponse> {
    const family = await this.getLookAheadFamilyReportData(query, ctx);
    const normalized = reportName.trim().toLowerCase();
    if (normalized === EXEC_LOOK_AHEAD_REPORT_NAME) {
      if (!family.exec) {
        throw new NotFoundException(
          'Exec Look Ahead report data not available'
        );
      }
      return family.exec;
    }
    return family.lookAhead;
  }

  /**
   * Get report data for a specific report type
   * @param reportName - The report name (e.g., 'look-ahead', 'thirty-sixty-ninety') or `custom` for a configured-free dataset
   * @param query - Activity list filters, optional `search`, and optional report `startDate`/`endDate` aliases
   * @returns Report data with sections and activities
   */
  async getReportData(
    reportName: string,
    query: ReportDataQueryParams,
    ctx: RequestContextType
  ): Promise<ReportDataResponse> {
    assertReportTypeAccess(reportName, ctx.user?.permissions);
    const { search } = query;
    const normalized = reportName.trim().toLowerCase();

    if (isLookAheadFamilyReportNameForDelegate(normalized)) {
      return this.getLookAheadFamilySlice(normalized, query, ctx);
    }

    if (normalized === 'custom') {
      const dateWindow = resolveReportActivityDateWindow({
        reportName: 'custom',
        startDateFrom: query.startDateFrom,
        startDateTo: query.startDateTo,
      });
      const filters = reportDataQueryToActivityFindAllFilters(query);
      applyScheduledDateWindowToFilters(
        filters,
        dateWindow.start,
        dateWindow.end
      );
      let activities = await this.findActivitiesForReport(
        normalized,
        filters,
        ctx,
        this.customReportEffectiveFieldKeys(),
        query
      );
      activities = filterActivityResponsesBySearchKeyword(activities, search);
      const report: ReportResponse = {
        id: -1,
        name: 'custom',
        displayName: 'Excel',
        sortOrder: 0,
        isActive: true,
        visibility: 'team' satisfies Visibility,
        config: null,
        description: null,
      };
      return withReportMeta(
        report.name,
        {
          report,
          sections: [
            {
              id: 'results',
              name: 'Results',
              order: 1,
              activities,
            },
          ],
        },
        dateWindow
      );
    }

    const report = await this.findReportByName(reportName);
    if (!report) {
      throw new NotFoundException(`Report '${reportName}' not found`);
    }

    if (!report.config) {
      throw new NotFoundException(
        `Report '${reportName}' has no configuration`
      );
    }

    const lookAheadAllowedSectionKeys = (
      LOOK_AHEAD_SOURCE_REPORT_NAMES as readonly string[]
    ).includes(report.name)
      ? await this.resolveAllowedLookAheadSectionKeysForFamily(report)
      : undefined;

    const sections: ReportSectionData[] = [];
    const queryActivityFilters = reportDataQueryToActivityFindAllFilters(query);
    const reportLevelDateWindow = resolveReportActivityDateWindow({
      reportName: report.name,
      startDateFrom: query.startDateFrom,
      startDateTo: query.startDateTo,
    });

    if (report.name === 'thirty-sixty-ninety') {
      const queryWindow = resolveThirtySixtyNinetyQueryWindow({
        startDateFrom: query.startDateFrom,
        startDateTo: query.startDateTo,
      });
      const monthSections = buildCalendarMonthSections({
        startDate: queryWindow.sectionRange.start,
        endDate: queryWindow.sectionRange.end,
      });

      const filters = {} as FilterActivitiesQueryParams;

      applyScheduledDateWindowToFilters(
        filters,
        queryWindow.queryStartDateFrom,
        queryWindow.queryStartDateTo
      );

      Object.assign(
        filters,
        buildUserActivityFilterOverlay(queryActivityFilters, true)
      );
      applyLookAheadReportInclusionFilters(
        report.name,
        filters,
        lookAheadAllowedSectionKeys
      );

      if (report.config.globalFilter?.lookAheadSection) {
        mergePinnedLookAheadSection(
          filters,
          report.config.globalFilter.lookAheadSection
        );
      }

      let activities = await this.findActivitiesForReport(
        report.name,
        filters,
        ctx,
        this.hydrationFieldsForReport(report),
        query
      );
      activities = filterActivityResponsesBySearchKeyword(activities, search);
      const activitiesByMonth = groupActivitiesByMonthSection(
        activities,
        monthSections
      );

      for (const monthSection of monthSections) {
        sections.push({
          id: monthSection.id,
          name: monthSection.name,
          order: monthSection.order,
          activities: activitiesByMonth.get(monthSection.id) ?? [],
        });
      }

      return this.withLookAheadFinalization(
        report.name,
        withReportMeta(
          report.name,
          { report, sections },
          reportLevelDateWindow
        ),
        ctx
      );
    }

    const sectionResults = await Promise.all(
      report.config.sections.map(async (sectionConfig) => {
        const mergedFilter = mergeReportFilters(
          report.config!.globalFilter,
          sectionConfig.filter
        );
        const sectionPinsDates = mergedFilter?.dateRange != null;
        const pinnedDateRange = mergedFilter?.dateRange ?? null;
        const dateWindow = resolveReportActivityDateWindow({
          reportName: report.name,
          startDateFrom: query.startDateFrom,
          startDateTo: query.startDateTo,
          pinnedDateRange: sectionPinsDates ? pinnedDateRange : null,
        });

        const filters = {} as FilterActivitiesQueryParams;

        applyScheduledDateWindowToFilters(
          filters,
          dateWindow.start,
          dateWindow.end
        );

        Object.assign(
          filters,
          buildUserActivityFilterOverlay(queryActivityFilters, sectionPinsDates)
        );
        applyLookAheadReportInclusionFilters(
          report.name,
          filters,
          lookAheadAllowedSectionKeys
        );

        if (mergedFilter?.lookAheadSection) {
          mergePinnedLookAheadSection(filters, mergedFilter.lookAheadSection);
        }

        let activities = await this.findActivitiesForReport(
          report.name,
          filters,
          ctx,
          this.hydrationFieldsForReport(report),
          query
        );
        activities = filterActivityResponsesBySearchKeyword(activities, search);

        return { sectionConfig, filtered: activities };
      })
    );

    for (const { sectionConfig, filtered } of sectionResults.sort(
      (a, b) => a.sectionConfig.order - b.sectionConfig.order
    )) {
      sections.push({
        id: sectionConfig.id,
        name: sectionConfig.name,
        order: sectionConfig.order,
        activities: filtered,
      });
    }

    return this.withLookAheadFinalization(
      report.name,
      withReportMeta(report.name, { report, sections }, reportLevelDateWindow),
      ctx
    );
  }

  /**
   * Generate CSV content for a report (uses shared table builder + serializer).
   */
  generateReportCsv(data: ReportDataResponse): string {
    return serializeReportTableToCsv(buildReportExportTable(data));
  }

  /**
   * Generate XLSX workbook bytes for a report.
   */
  async generateReportExcelBuffer(data: ReportDataResponse): Promise<Buffer> {
    const table = buildReportExportTable(data);
    return renderReportTableToExcelBuffer(table, data.report.displayName);
  }

  /**
   * Generate PDF bytes using the same HTML templates as print preview (Puppeteer).
   */
  async generateReportPdfBuffer(
    reportType: string,
    data: ReportDataResponse
  ): Promise<Buffer> {
    const activityBaseUrl = this.getPublicAppBaseUrl();
    const generatedAt = new Date();
    const translationLanguages =
      await this.lookupsService.getTranslationLanguages();
    const resolveTranslationLanguageLabel =
      buildTranslationLanguageLabelResolver(translationLanguages);
    const inner = getReportTemplateHtml(reportType, data, {
      activityBaseUrl,
      resolveTranslationLanguageLabel,
    }).trim();
    if (!inner) {
      throw new NotFoundException(
        `No printable HTML for report '${reportType}'.`
      );
    }
    const fontFaceCss = buildPrintFontFaceCss() ?? undefined;
    const coverPageHtml = await this.buildLookAheadCoverPageHtmlForPdf(
      reportType,
      data
    );
    const isLandscapePdf = reportType === 'planning';
    const bodyPdfLayoutScale = isLandscapePdf
      ? REPORT_PRINT_LANDSCAPE_PDF_LAYOUT_TO_LETTER_SCALE
      : REPORT_PRINT_BODY_PDF_LAYOUT_TO_LETTER_SCALE;
    const footerTemplate = buildReportPdfFooterTemplateHtml(generatedAt, {
      pdfLayoutToLetterScale: bodyPdfLayoutScale,
      includeChangedHint:
        !REPORT_TYPES_WITHOUT_CHANGED_FOOTER_HINT.has(reportType),
    });
    const bodyHeaderTemplate = REPORT_TYPES_WITH_LOOK_AHEAD_HEADER.has(
      reportType
    )
      ? buildLookAheadReportPdfHeaderTemplateHtml({
          pdfLayoutToLetterScale: bodyPdfLayoutScale,
        })
      : undefined;
    const coverHeaderTemplate = buildLookAheadReportPdfHeaderTemplateHtml({
      pdfLayoutToLetterScale: REPORT_PRINT_COVER_PDF_LAYOUT_TO_LETTER_SCALE,
    });

    const useSplitCoverPdf =
      REPORT_TYPES_WITH_LOOK_AHEAD_COVER.has(reportType) &&
      coverPageHtml.length > 0;

    if (useSplitCoverPdf) {
      const coverHtml = wrapReportHtmlDocument('', {
        fontFaceCss,
        coverPageHtml,
        coverStandalonePdf: true,
      });
      const bodyHtml = wrapReportHtmlDocument(inner, { fontFaceCss });
      const [coverBuffer, bodyBuffer] = await Promise.all([
        this.pdfGeneratorService.generatePdfFromHtmlCover(
          coverHtml,
          coverHeaderTemplate
        ),
        this.pdfGeneratorService.generatePdfFromHtml(bodyHtml, {
          footerTemplate,
          headerTemplate: bodyHeaderTemplate,
          landscape: isLandscapePdf,
        }),
      ]);
      return mergePdfBuffersInOrder([coverBuffer, bodyBuffer]);
    }

    const html = wrapReportHtmlDocument(inner, {
      fontFaceCss,
      coverPageHtml,
    });
    return this.pdfGeneratorService.generatePdfFromHtml(html, {
      footerTemplate,
      headerTemplate: bodyHeaderTemplate,
      landscape: isLandscapePdf,
    });
  }
}

export type {
  ReportDataResponse,
  ReportSectionData,
} from '@corpcal/shared/api/types';
