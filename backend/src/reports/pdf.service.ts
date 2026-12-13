import { Injectable } from '@nestjs/common';
import type { Content, TableCell, TDocumentDefinitions, TFontDictionary } from 'pdfmake/interfaces';
import { formatDateDisplay } from '../common/date.util';
import { formatTND } from '../common/money.util';
import { SettingsService, SettingsView } from '../settings/settings.service';
import {
  CategoryReportData,
  GroupReportData,
  PeriodReportData,
  ReportData,
} from './reports.service';

interface PdfKitDocStream {
  on(event: 'data', listener: (chunk: Buffer) => void): void;
  on(event: 'end', listener: () => void): void;
  on(event: 'error', listener: (err: Error) => void): void;
  end(): void;
}

interface PdfPrinterConstructor {
  new (fontDescriptors: TFontDictionary): {
    createPdfKitDocument(docDefinition: TDocumentDefinitions): PdfKitDocStream;
  };
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const PdfPrinter = require('pdfmake') as PdfPrinterConstructor;

// Load built-in pdfmake Roboto virtual fonts into Node Buffers
// eslint-disable-next-line @typescript-eslint/no-require-imports
const vfsFonts = require('pdfmake/build/vfs_fonts') as {
  pdfMake?: { vfs: Record<string, string> };
} & Record<string, string>;

const vfsDictionary: Record<string, string> = vfsFonts.pdfMake ? vfsFonts.pdfMake.vfs : vfsFonts;

const ROBOTO_FONTS = {
  Roboto: {
    normal: Buffer.from(vfsDictionary['Roboto-Regular.ttf'], 'base64'),
    bold: Buffer.from(vfsDictionary['Roboto-Medium.ttf'], 'base64'),
    italics: Buffer.from(vfsDictionary['Roboto-Italic.ttf'], 'base64'),
    bolditalics: Buffer.from(vfsDictionary['Roboto-MediumItalic.ttf'], 'base64'),
  },
};

function formatGeneratedAt(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function formatMonthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-');
  return `${m}/${y}`;
}

function formatPercent(pct: number): string {
  return `${pct.toFixed(2).replace('.', ',')} %`;
}

@Injectable()
export class PdfService {
  private readonly printer = new PdfPrinter(ROBOTO_FONTS);

  constructor(private readonly settingsService: SettingsService) {}

  buildPdfFileName(report: ReportData): string {
    const fromSlug = report.from ?? 'debut';
    const toSlug = report.to ?? 'fin';
    return `rapport-${report.type}-${fromSlug}-${toSlug}.pdf`;
  }

  async generateReportPdf(report: ReportData): Promise<Buffer> {
    const [settings, logoDataUri] = await Promise.all([
      this.settingsService.getSettings(),
      this.settingsService.getLogoDataUri(),
    ]);

    const docDefinition = this.buildDocDefinition(report, settings, logoDataUri);

    return new Promise<Buffer>((resolve, reject) => {
      const pdfDoc = this.printer.createPdfKitDocument(docDefinition);
      const chunks: Buffer[] = [];
      pdfDoc.on('data', (chunk: Buffer) => chunks.push(chunk));
      pdfDoc.on('end', () => resolve(Buffer.concat(chunks)));
      pdfDoc.on('error', (err: Error) => reject(err));
      pdfDoc.end();
    });
  }

  private buildHeaderBlock(
    title: string,
    filterDescription: string,
    settings: SettingsView,
    logoDataUri: string | null,
  ): Content {
    const companyLines: Content[] = [
      { text: settings.companyName || 'Gestion', style: 'companyName' },
    ];
    if (settings.address) {
      companyLines.push({ text: settings.address, style: 'companyMeta' });
    }
    if (settings.phone) {
      companyLines.push({
        text: `Tél : ${settings.phone}`,
        style: 'companyMeta',
      });
    }

    const leftColumn: Content = logoDataUri
      ? {
          columns: [
            { image: logoDataUri, width: 44, margin: [0, 0, 10, 0] },
            { stack: companyLines, width: '*' },
          ],
        }
      : { stack: companyLines };

    return {
      stack: [
        {
          columns: [
            { width: '*', stack: [leftColumn] },
            {
              width: 'auto',
              alignment: 'right',
              stack: [
                { text: title, style: 'reportTitle' },
                { text: filterDescription, style: 'filterMeta' },
                {
                  text: `Généré le ${formatGeneratedAt()}`,
                  style: 'generatedMeta',
                },
              ],
            },
          ],
        },
        {
          canvas: [
            {
              type: 'line',
              x1: 0,
              y1: 8,
              x2: 515,
              y2: 8,
              lineWidth: 1.5,
              lineColor: '#4F46E5',
            },
          ],
          margin: [0, 4, 0, 14],
        },
      ],
    };
  }

  private buildDocDefinition(
    report: ReportData,
    settings: SettingsView,
    logoDataUri: string | null,
  ): TDocumentDefinitions {
    const currency = settings.currency || 'TND';
    let bodyContent: Content[];

    if (report.type === 'period') {
      bodyContent = this.buildPeriodContent(report, settings, logoDataUri, currency);
    } else if (report.type === 'category') {
      bodyContent = this.buildCategoryContent(report, settings, logoDataUri, currency);
    } else {
      bodyContent = this.buildGroupContent(report, settings, logoDataUri, currency);
    }

    return {
      pageSize: 'A4',
      pageOrientation: 'portrait',
      pageMargins: [40, 36, 40, 48],
      defaultStyle: {
        font: 'Roboto',
        fontSize: 9,
        color: '#0f172a',
      },
      footer: (currentPage: number, pageCount: number): Content => ({
        columns: [
          {
            text: settings.companyName || 'Gestion',
            alignment: 'left',
            style: 'footerText',
          },
          {
            text: `Page ${currentPage} / ${pageCount}`,
            alignment: 'right',
            style: 'footerText',
          },
        ],
        margin: [40, 14, 40, 0],
      }),
      content: bodyContent,
      styles: {
        companyName: { fontSize: 13, bold: true, color: '#0f172a' },
        companyMeta: { fontSize: 8.5, color: '#475569', margin: [0, 1, 0, 0] },
        reportTitle: { fontSize: 13, bold: true, color: '#4F46E5' },
        filterMeta: { fontSize: 9, color: '#334155', margin: [0, 2, 0, 0] },
        generatedMeta: { fontSize: 8, color: '#64748b', margin: [0, 2, 0, 0] },
        sectionTitle: {
          fontSize: 11,
          bold: true,
          color: '#0f172a',
          margin: [0, 14, 0, 6],
        },
        tableHeader: {
          bold: true,
          fontSize: 8.5,
          color: '#334155',
          fillColor: '#f1f5f9',
        },
        totalCell: {
          bold: true,
          fontSize: 9,
          fillColor: '#f8fafc',
        },
        footerText: { fontSize: 8, color: '#64748b' },
      },
    };
  }

  private formatRangeLabel(from: string | null, to: string | null): string {
    if (from && to) {
      return `Période : du ${formatDateDisplay(from)} au ${formatDateDisplay(to)}`;
    }
    if (from) {
      return `Période : à partir du ${formatDateDisplay(from)}`;
    }
    if (to) {
      return `Période : jusqu'au ${formatDateDisplay(to)}`;
    }
    return 'Période : Toutes les dates';
  }

  private buildPeriodContent(
    report: PeriodReportData,
    settings: SettingsView,
    logoDataUri: string | null,
    currency: string,
  ): Content[] {
    const header = this.buildHeaderBlock(
      'Rapport de trésorerie par période',
      this.formatRangeLabel(report.from, report.to),
      settings,
      logoDataUri,
    );

    const summaryBox: Content = {
      table: {
        widths: ['*', '*', '*', '*'],
        body: [
          [
            { text: 'Solde initial', style: 'tableHeader' },
            { text: 'Total entrées', style: 'tableHeader' },
            { text: 'Total sorties', style: 'tableHeader' },
            { text: 'Solde final', style: 'tableHeader' },
          ],
          [
            {
              text: formatTND(report.summary.openingBalanceMillimes, currency),
              alignment: 'right',
              bold: true,
            },
            {
              text: formatTND(report.summary.totalEntriesMillimes, currency),
              alignment: 'right',
              color: '#059669',
              bold: true,
            },
            {
              text: formatTND(report.summary.totalExtractsMillimes, currency),
              alignment: 'right',
              color: '#E11D48',
              bold: true,
            },
            {
              text: formatTND(report.summary.closingBalanceMillimes, currency),
              alignment: 'right',
              bold: true,
            },
          ],
        ],
      },
      layout: 'lightHorizontalLines',
    };

    const entriesBody: TableCell[][] = [
      [
        { text: 'Date', style: 'tableHeader' },
        { text: 'Description', style: 'tableHeader' },
        { text: 'Montant', style: 'tableHeader', alignment: 'right' },
      ],
    ];

    if (report.entries.length === 0) {
      entriesBody.push([
        {
          text: 'Aucune entrée sur cette période.',
          colSpan: 3,
          italics: true,
          color: '#64748b',
        },
        {},
        {},
      ]);
    } else {
      for (const row of report.entries) {
        entriesBody.push([
          formatDateDisplay(row.date),
          row.description,
          {
            text: formatTND(row.amountMillimes, currency),
            alignment: 'right',
          },
        ]);
      }
    }
    entriesBody.push([
      { text: 'Total des entrées', colSpan: 2, style: 'totalCell' },
      {},
      {
        text: formatTND(report.summary.totalEntriesMillimes, currency),
        alignment: 'right',
        style: 'totalCell',
      },
    ]);

    const extractsBody: TableCell[][] = [
      [
        { text: 'Date', style: 'tableHeader' },
        { text: 'Description', style: 'tableHeader' },
        { text: 'Catégorie', style: 'tableHeader' },
        { text: 'Groupe', style: 'tableHeader' },
        { text: 'Montant', style: 'tableHeader', alignment: 'right' },
      ],
    ];

    if (report.extracts.length === 0) {
      extractsBody.push([
        {
          text: 'Aucune sortie sur cette période.',
          colSpan: 5,
          italics: true,
          color: '#64748b',
        },
        {},
        {},
        {},
        {},
      ]);
    } else {
      for (const row of report.extracts) {
        extractsBody.push([
          formatDateDisplay(row.date),
          row.description,
          row.categoryName,
          row.groupName,
          {
            text: formatTND(row.amountMillimes, currency),
            alignment: 'right',
          },
        ]);
      }
    }
    extractsBody.push([
      { text: 'Total des sorties', colSpan: 4, style: 'totalCell' },
      {},
      {},
      {},
      {
        text: formatTND(report.summary.totalExtractsMillimes, currency),
        alignment: 'right',
        style: 'totalCell',
      },
    ]);

    const breakdownBody: TableCell[][] = [
      [
        { text: 'Catégorie', style: 'tableHeader' },
        { text: 'Total', style: 'tableHeader', alignment: 'right' },
        { text: '% des sorties', style: 'tableHeader', alignment: 'right' },
      ],
    ];
    if (report.categoryBreakdown.length === 0) {
      breakdownBody.push([
        {
          text: 'Aucune répartition disponible.',
          colSpan: 3,
          italics: true,
          color: '#64748b',
        },
        {},
        {},
      ]);
    } else {
      for (const item of report.categoryBreakdown) {
        breakdownBody.push([
          item.categoryName,
          {
            text: formatTND(item.totalMillimes, currency),
            alignment: 'right',
          },
          { text: formatPercent(item.percentage), alignment: 'right' },
        ]);
      }
    }

    return [
      header,
      summaryBox,
      { text: `Entrées (${report.entries.length})`, style: 'sectionTitle' },
      {
        table: { headerRows: 1, widths: [65, '*', 110], body: entriesBody },
        layout: 'lightHorizontalLines',
      },
      { text: `Sorties (${report.extracts.length})`, style: 'sectionTitle' },
      {
        table: {
          headerRows: 1,
          widths: [60, '*', 85, 85, 100],
          body: extractsBody,
        },
        layout: 'lightHorizontalLines',
      },
      { text: 'Répartition des sorties par catégorie', style: 'sectionTitle' },
      {
        table: { headerRows: 1, widths: ['*', 120, 90], body: breakdownBody },
        layout: 'lightHorizontalLines',
      },
    ];
  }

  private buildCategoryContent(
    report: CategoryReportData,
    settings: SettingsView,
    logoDataUri: string | null,
    currency: string,
  ): Content[] {
    const catLabel = `${report.category.name}${report.category.isArchived ? ' (archivé)' : ''}`;
    const header = this.buildHeaderBlock(
      `Rapport par catégorie : ${catLabel}`,
      this.formatRangeLabel(report.from, report.to),
      settings,
      logoDataUri,
    );

    const summaryBox: Content = {
      table: {
        widths: ['*', '*', '*'],
        body: [
          [
            { text: 'Total de la catégorie', style: 'tableHeader' },
            { text: 'Total sorties (période)', style: 'tableHeader' },
            { text: 'Part des sorties', style: 'tableHeader' },
          ],
          [
            {
              text: formatTND(report.summary.totalCategoryExtractsMillimes, currency),
              alignment: 'right',
              bold: true,
            },
            {
              text: formatTND(report.summary.allPeriodExtractsMillimes, currency),
              alignment: 'right',
            },
            {
              text: formatPercent(report.summary.percentageOfAllExtracts),
              alignment: 'right',
              bold: true,
            },
          ],
        ],
      },
      layout: 'lightHorizontalLines',
    };

    const extractsBody: TableCell[][] = [
      [
        { text: 'Date', style: 'tableHeader' },
        { text: 'Description', style: 'tableHeader' },
        { text: 'Groupe', style: 'tableHeader' },
        { text: 'Montant', style: 'tableHeader', alignment: 'right' },
      ],
    ];
    if (report.extracts.length === 0) {
      extractsBody.push([
        {
          text: 'Aucune sortie pour cette catégorie.',
          colSpan: 4,
          italics: true,
          color: '#64748b',
        },
        {},
        {},
        {},
      ]);
    } else {
      for (const row of report.extracts) {
        extractsBody.push([
          formatDateDisplay(row.date),
          row.description,
          row.groupName,
          {
            text: formatTND(row.amountMillimes, currency),
            alignment: 'right',
          },
        ]);
      }
    }
    extractsBody.push([
      { text: 'Total catégorie', colSpan: 3, style: 'totalCell' },
      {},
      {},
      {
        text: formatTND(report.summary.totalCategoryExtractsMillimes, currency),
        alignment: 'right',
        style: 'totalCell',
      },
    ]);

    const monthlyBody: TableCell[][] = [
      [
        { text: 'Mois', style: 'tableHeader' },
        { text: 'Nombre de sorties', style: 'tableHeader', alignment: 'right' },
        { text: 'Sous-total', style: 'tableHeader', alignment: 'right' },
      ],
    ];
    if (report.subtotalsByMonth.length === 0) {
      monthlyBody.push([
        {
          text: 'Aucun sous-total mensuel.',
          colSpan: 3,
          italics: true,
          color: '#64748b',
        },
        {},
        {},
      ]);
    } else {
      for (const m of report.subtotalsByMonth) {
        monthlyBody.push([
          formatMonthLabel(m.month),
          { text: String(m.count), alignment: 'right' },
          { text: formatTND(m.totalMillimes, currency), alignment: 'right' },
        ]);
      }
    }

    return [
      header,
      summaryBox,
      {
        text: `Sorties de la catégorie (${report.extracts.length})`,
        style: 'sectionTitle',
      },
      {
        table: { headerRows: 1, widths: [65, '*', 100, 110], body: extractsBody },
        layout: 'lightHorizontalLines',
      },
      { text: 'Sous-totaux par mois', style: 'sectionTitle' },
      {
        table: { headerRows: 1, widths: ['*', 110, 120], body: monthlyBody },
        layout: 'lightHorizontalLines',
      },
    ];
  }

  private buildGroupContent(
    report: GroupReportData,
    settings: SettingsView,
    logoDataUri: string | null,
    currency: string,
  ): Content[] {
    const grpLabel = `${report.group.name}${report.group.isArchived ? ' (archivé)' : ''}`;
    const header = this.buildHeaderBlock(
      `Rapport par groupe : ${grpLabel}`,
      this.formatRangeLabel(report.from, report.to),
      settings,
      logoDataUri,
    );

    const summaryBox: Content = {
      table: {
        widths: ['*', '*', '*', '*'],
        body: [
          [
            { text: 'Montant du groupe', style: 'tableHeader' },
            { text: 'Total dépensé', style: 'tableHeader' },
            { text: 'Reste', style: 'tableHeader' },
            { text: 'Part des sorties', style: 'tableHeader' },
          ],
          [
            {
              text: formatTND(report.group.amountMillimes, currency),
              alignment: 'right',
              bold: true,
            },
            {
              text: formatTND(report.summary.totalGroupExtractsMillimes, currency),
              alignment: 'right',
              color: '#E11D48',
              bold: true,
            },
            {
              text: formatTND(report.group.remainingAmountMillimes, currency),
              alignment: 'right',
              bold: true,
            },
            {
              text: formatPercent(report.summary.percentageOfAllExtracts),
              alignment: 'right',
              bold: true,
            },
          ],
        ],
      },
      layout: 'lightHorizontalLines',
    };

    const extractsBody: TableCell[][] = [
      [
        { text: 'Date', style: 'tableHeader' },
        { text: 'Description', style: 'tableHeader' },
        { text: 'Catégorie', style: 'tableHeader' },
        { text: 'Montant', style: 'tableHeader', alignment: 'right' },
      ],
    ];
    if (report.extracts.length === 0) {
      extractsBody.push([
        {
          text: 'Aucune sortie pour ce groupe.',
          colSpan: 4,
          italics: true,
          color: '#64748b',
        },
        {},
        {},
        {},
      ]);
    } else {
      for (const row of report.extracts) {
        extractsBody.push([
          formatDateDisplay(row.date),
          row.description,
          row.categoryName,
          {
            text: formatTND(row.amountMillimes, currency),
            alignment: 'right',
          },
        ]);
      }
    }
    extractsBody.push([
      { text: 'Total groupe', colSpan: 3, style: 'totalCell' },
      {},
      {},
      {
        text: formatTND(report.summary.totalGroupExtractsMillimes, currency),
        alignment: 'right',
        style: 'totalCell',
      },
    ]);

    const subtotalsBody: TableCell[][] = [
      [
        { text: 'Catégorie', style: 'tableHeader' },
        { text: 'Nombre', style: 'tableHeader', alignment: 'right' },
        { text: '% du groupe', style: 'tableHeader', alignment: 'right' },
        { text: 'Sous-total', style: 'tableHeader', alignment: 'right' },
      ],
    ];
    if (report.subtotalsByCategory.length === 0) {
      subtotalsBody.push([
        {
          text: 'Aucun sous-total par catégorie.',
          colSpan: 4,
          italics: true,
          color: '#64748b',
        },
        {},
        {},
        {},
      ]);
    } else {
      for (const c of report.subtotalsByCategory) {
        subtotalsBody.push([
          c.categoryName,
          { text: String(c.count), alignment: 'right' },
          { text: formatPercent(c.percentage), alignment: 'right' },
          { text: formatTND(c.totalMillimes, currency), alignment: 'right' },
        ]);
      }
    }

    return [
      header,
      summaryBox,
      {
        text: `Sorties du groupe (${report.extracts.length})`,
        style: 'sectionTitle',
      },
      {
        table: { headerRows: 1, widths: [65, '*', 100, 110], body: extractsBody },
        layout: 'lightHorizontalLines',
      },
      { text: 'Sous-totaux par catégorie', style: 'sectionTitle' },
      {
        table: {
          headerRows: 1,
          widths: ['*', 75, 85, 110],
          body: subtotalsBody,
        },
        layout: 'lightHorizontalLines',
      },
    ];
  }
}
