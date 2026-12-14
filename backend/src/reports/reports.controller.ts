import { Controller, Get, NotFoundException, Query, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { AUTH_COOKIE_NAME } from '../common/cookie.util';
import { HeadersService } from '../headers/headers.service';
import { ReportQueryDto } from './dto/report.dto';
import { CustomHeaderConfig, PdfRenderOptions, PdfService } from './pdf.service';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly pdfService: PdfService,
    private readonly headersService: HeadersService,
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

    let customHeader: CustomHeaderConfig | undefined;
    if (query.useCustomHeader) {
      if (query.headerId) {
        const saved = await this.headersService.findById(query.headerId);
        if (!saved) {
          throw new NotFoundException('En-tête introuvable');
        }
        customHeader = {
          title: query.customHeaderTitle?.trim() || saved.title,
          subtitle: query.customHeaderSubtitle?.trim() ?? saved.subtitle,
          details: query.customHeaderDetails?.trim() ?? saved.details,
          showLogo: query.customHeaderShowLogo ?? saved.showLogo,
          accentColor: query.customHeaderColor || saved.accentColor,
          alignment: query.customHeaderAlign || saved.alignment,
        };
      } else {
        customHeader = {
          title: query.customHeaderTitle?.trim() || '',
          subtitle: query.customHeaderSubtitle?.trim() || '',
          details: query.customHeaderDetails?.trim() || '',
          showLogo: query.customHeaderShowLogo ?? true,
          accentColor: query.customHeaderColor || '#4F46E5',
          alignment: query.customHeaderAlign || 'left',
        };
      }
    }

    const options: PdfRenderOptions = {
      includeLogo: query.includeLogo,
      includeCompanyName: query.includeCompanyName,
      includeCompanyInfo: query.includeCompanyInfo,
      includeSummary: query.includeSummary,
      includeDescriptions: query.includeDescriptions,
      includeCategory: query.includeCategory,
      includeGroup: query.includeGroup,
      includeGeneratedAt: query.includeGeneratedAt,
      includeFilterInfo: query.includeFilterInfo,
      includeEntriesSection: query.includeEntriesSection,
      includeExtractsSection: query.includeExtractsSection,
      includeBreakdown: query.includeBreakdown,
      includeFooter: query.includeFooter,
      customTitle: query.customTitle,
      customNote: query.customNote,
      useCustomHeader: query.useCustomHeader,
      customHeader,
    };
    const pdfBuffer = await this.pdfService.generateReportPdf(report, options);
    const fileName = this.pdfService.buildPdfFileName(report);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  }
}
