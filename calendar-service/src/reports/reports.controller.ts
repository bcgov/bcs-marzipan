import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';

import { PERMISSIONS } from '@corpcal/shared';
import type {
  LookAheadFamilyReportDataResponse,
  ReportDataResponse,
} from '@corpcal/shared/api/types';
import {
  reportDataQuerySchema,
  type ReportDataQueryParams,
} from '@corpcal/shared/schemas';

import { ReportDataResponseWrapperDto } from '../common/dto';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ApiZodQueries } from '../common/swagger/zod-query.openapi';
import { RequestContext } from '../policy/decorators/request-context.decorator';
import {
  RequireAnyPermission,
  RequirePermission,
} from '../policy/decorators/require-permission.decorator';
import type { RequestContext as RequestContextType } from '../policy/dto/user-context.dto';
import { assertLookAheadPdfExportAccess } from './assert-report-type-access';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('data/look-ahead-family')
  @RequireAnyPermission(PERMISSIONS.REPORTS.VIEW, PERMISSIONS.LOOK_AHEAD.VIEW)
  @ApiOperation({
    summary:
      'Curated Look Ahead family data (corporate and optional exec) in one request',
  })
  @ApiZodQueries(reportDataQuerySchema)
  @ApiResponse({
    status: 200,
    description: 'Look Ahead family report payloads',
  })
  async getLookAheadFamilyReportData(
    @Query(new ZodValidationPipe(reportDataQuerySchema))
    query: ReportDataQueryParams,
    @RequestContext() ctx: RequestContextType
  ): Promise<{ success: true; data: LookAheadFamilyReportDataResponse }> {
    const data = await this.reportsService.getLookAheadFamilyReportData(
      query,
      ctx
    );
    return { success: true, data };
  }

  @Get('data/:type')
  @RequireAnyPermission(PERMISSIONS.REPORTS.VIEW, PERMISSIONS.LOOK_AHEAD.VIEW)
  @ApiOperation({ summary: 'Get report data by type' })
  @ApiZodQueries(reportDataQuerySchema)
  @ApiResponse({
    status: 200,
    description: 'Report data with sections and activities',
    type: ReportDataResponseWrapperDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Report not found',
  })
  async getReportData(
    @Param('type') type: string,
    @Query(new ZodValidationPipe(reportDataQuerySchema))
    query: ReportDataQueryParams,
    @RequestContext() ctx: RequestContextType
  ): Promise<{ success: true; data: ReportDataResponse }> {
    const data = await this.reportsService.getReportData(type, query, ctx);
    return { success: true, data };
  }

  @Get('export/:type/csv')
  @RequirePermission(PERMISSIONS.REPORTS.VIEW)
  @ApiOperation({ summary: 'Export report as CSV' })
  @ApiZodQueries(reportDataQuerySchema)
  @ApiResponse({
    status: 200,
    description: 'CSV file download',
  })
  async exportReportCsv(
    @Param('type') type: string,
    @Res() res: Response,
    @Query(new ZodValidationPipe(reportDataQuerySchema))
    query: ReportDataQueryParams,
    @RequestContext() ctx: RequestContextType
  ): Promise<void> {
    const data = await this.reportsService.getReportData(type, query, ctx);

    const csvContent = this.reportsService.generateReportCsv(data);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${type}-report.csv"`
    );
    res.send(csvContent);
  }

  @Get('export/:type/xlsx')
  @RequirePermission(PERMISSIONS.REPORTS.VIEW)
  @ApiOperation({ summary: 'Export report as Excel (XLSX)' })
  @ApiZodQueries(reportDataQuerySchema)
  @ApiResponse({
    status: 200,
    description: 'Excel workbook download',
  })
  async exportReportXlsx(
    @Param('type') type: string,
    @Res() res: Response,
    @Query(new ZodValidationPipe(reportDataQuerySchema))
    query: ReportDataQueryParams,
    @RequestContext() ctx: RequestContextType
  ): Promise<void> {
    const data = await this.reportsService.getReportData(type, query, ctx);
    const buffer = await this.reportsService.generateReportExcelBuffer(data);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${type}-report.xlsx"`
    );
    res.send(buffer);
  }

  @Get('export/:type/pdf')
  @RequireAnyPermission(PERMISSIONS.REPORTS.VIEW, PERMISSIONS.LOOK_AHEAD.VIEW)
  @ApiOperation({ summary: 'Export report as PDF' })
  @ApiZodQueries(reportDataQuerySchema)
  @ApiResponse({
    status: 200,
    description: 'PDF file download',
  })
  async exportReportPdf(
    @Param('type') type: string,
    @Res() res: Response,
    @Query(new ZodValidationPipe(reportDataQuerySchema))
    query: ReportDataQueryParams,
    @RequestContext() ctx: RequestContextType
  ): Promise<void> {
    assertLookAheadPdfExportAccess(type, ctx.user?.permissions);
    const data = await this.reportsService.getReportData(type, query, ctx);
    const buffer = await this.reportsService.generateReportPdfBuffer(
      type,
      data
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${type}-report.pdf"`
    );
    res.setHeader(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, private'
    );
    res.send(buffer);
  }
}
