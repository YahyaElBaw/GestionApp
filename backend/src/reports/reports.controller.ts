import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AUTH_COOKIE_NAME } from '../common/cookie.util';
import { ReportQueryDto } from './dto/report.dto';
import { PdfRenderOptions, PdfService } from './pdf.service';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly pdfService: PdfService,
  ) {}

  @Get('preview')
  @ApiOperation({ summary: 'Preview aggregated report data (period, category, or group)' })
  @ApiOkResponse({ description: 'Structured report preview JSON' })
  async preview(@Query() query: ReportQueryDto) {
    const report = await this.reportsService.buildReport(query);
    return { report };
  }

  @Get('pdf')
  @ApiOperation({
    summary: 'Download printable A4 PDF report (period, category, group, entries, or extracts)',
  })
  @ApiProduces('application/pdf')
  @ApiOkResponse({ description: 'PDF document stream' })
  async downloadPdf(@Query() query: ReportQueryDto, @Res() res: Response) {
    const report = await this.reportsService.buildReport(query);
    const options: PdfRenderOptions = {
      includeLogo: query.includeLogo,
      includeCompanyInfo: query.includeCompanyInfo,
      includeSummary: query.includeSummary,
      includeDescriptions: query.includeDescriptions,
      includeCategory: query.includeCategory,
      includeGroup: query.includeGroup,
      includeGeneratedAt: query.includeGeneratedAt,
      customTitle: query.customTitle,
      customNote: query.customNote,
    };
    const pdfBuffer = await this.pdfService.generateReportPdf(report, options);
    const fileName = this.pdfService.buildPdfFileName(report);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  }
}
