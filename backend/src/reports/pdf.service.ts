import { Injectable } from '@nestjs/common';
import type {
  Content,
  CustomTableLayout,
  TableCell,
  TDocumentDefinitions,
  TFontDictionary,
} from 'pdfmake/interfaces';
import { formatDateDisplay } from '../common/date.util';
import { formatTND } from '../common/money.util';
import { SettingsService, SettingsView } from '../settings/settings.service';
import {
  CategoryBreakdownItem,
  CategoryReportData,
  EntriesListReportData,
  ExtractsListReportData,
  GroupReportData,
  PeriodReportData,
  ReportData,
  ReportEntryRow,
  ReportExtractRow,
} from './reports.service';

export interface CustomHeaderConfig {
  title: string;
  subtitle?: string;
  details?: string;
  showLogo?: boolean;
  accentColor?: string;
  alignment?: 'left' | 'center' | 'right';
}

export interface PdfRenderOptions {
  includeLogo?: boolean;
  includeCompanyName?: boolean;
  includeCompanyInfo?: boolean;
  includeSummary?: boolean;
  includeDescriptions?: boolean;
  includeCategory?: boolean;
  includeGroup?: boolean;
  includeGeneratedAt?: boolean;
  includeFilterInfo?: boolean;
  includeEntriesSection?: boolean;
  includeExtractsSection?: boolean;
  includeBreakdown?: boolean;
  includeFooter?: boolean;
  customTitle?: string;
  customNote?: string;
  useCustomHeader?: boolean;
  customHeader?: CustomHeaderConfig;
}

interface ResolvedPdfOptions {
  includeLogo: boolean;
  includeCompanyName: boolean;
  includeCompanyInfo: boolean;
  includeSummary: boolean;
  includeDescriptions: boolean;
  includeCategory: boolean;
  includeGroup: boolean;
  includeGeneratedAt: boolean;
  includeFilterInfo: boolean;
  includeEntriesSection: boolean;
  includeExtractsSection: boolean;
  includeBreakdown: boolean;
  includeFooter: boolean;
  customTitle?: string;
  customNote?: string;
  useCustomHeader: boolean;
  customHeader?: CustomHeaderConfig;
}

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

const SMOOTH_TABLE_LAYOUT: CustomTableLayout = {
  hLineWidth: (i, node) => (i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4),
  vLineWidth: () => 0,
  hLineColor: (i) => (i <= 1 ? '#CBD3E3' : '#E2E7F1'),
  fillColor: (rowIndex, node) => {
    if (rowIndex === 0) return '#F1F4FA';
    if (rowIndex === node.table.body.length - 1) return '#F8FAFC';
    return rowIndex % 2 === 0 ? '#FAFBFD' : null;
  },
  paddingTop: () => 6,
  paddingBottom: () => 6,
  paddingLeft: () => 7,
  paddingRight: () => 7,
};

const SUMMARY_BOX_LAYOUT: CustomTableLayout = {
  hLineWidth: () => 0.6,
  vLineWidth: () => 0.6,
  hLineColor: () => '#E2E7F1',
  vLineColor: () => '#E2E7F1',
  paddingTop: () => 8,
  paddingBottom: () => 8,
  paddingLeft: () => 10,
  paddingRight: () => 10,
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

function resolveOptions(options?: PdfRenderOptions): ResolvedPdfOptions {
  return {
    includeLogo: options?.includeLogo ?? true,
    includeCompanyName: options?.includeCompanyName ?? true,
    includeCompanyInfo: options?.includeCompanyInfo ?? true,
    includeSummary: options?.includeSummary ?? true,
    includeDescriptions: options?.includeDescriptions ?? true,
    includeCategory: options?.includeCategory ?? true,
    includeGroup: options?.includeGroup ?? true,
    includeGeneratedAt: options?.includeGeneratedAt ?? true,
    includeFilterInfo: options?.includeFilterInfo ?? true,
    includeEntriesSection: options?.includeEntriesSection ?? true,
    includeExtractsSection: options?.includeExtractsSection ?? true,
    includeBreakdown: options?.includeBreakdown ?? true,
    includeFooter: options?.includeFooter ?? true,
    customTitle: options?.customTitle?.trim() || undefined,
    customNote: options?.customNote?.trim() || undefined,
    useCustomHeader: options?.useCustomHeader ?? false,
    customHeader: options?.customHeader,
  };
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

  async generateReportPdf(report: ReportData, options?: PdfRenderOptions): Promise<Buffer> {
    const [settings, logoDataUri] = await Promise.all([
      this.settingsService.getSettings(),
      this.settingsService.getLogoDataUri(),
    ]);

    const resolved = resolveOptions(options);
    const docDefinition = this.buildDocDefinition(report, settings, logoDataUri, resolved);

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
    defaultTitle: string,
    filterDescription: string,
    settings: SettingsView,
    logoDataUri: string | null,
    opts: ResolvedPdfOptions,
  ): Content {
    if (opts.useCustomHeader) {
      const ch = opts.customHeader ?? { title: '' };
      const accent = ch.accentColor || '#4F46E5';
      const align = ch.alignment || 'left';
      const headerLines: Content[] = [];
      if (ch.title) {
        headerLines.push({
          text: ch.title,
          fontSize: 14,
          bold: true,
          color: '#111827',
          alignment: align,
        });
      }
      if (ch.subtitle) {
        headerLines.push({
          text: ch.subtitle,
          fontSize: 10,
          bold: true,
          color: accent,
          alignment: align,
          margin: [0, 2, 0, 0],
        });
      }
      if (ch.details) {
        headerLines.push({
          text: ch.details,
          fontSize: 8.5,
          color: '#4B5569',
          alignment: align,
          margin: [0, 3, 0, 0],
        });
      }
      if (headerLines.length === 0) {
        if (opts.includeFilterInfo) {
          headerLines.push({
            text: filterDescription,
            fontSize: 9,
            color: '#4B5569',
            alignment: align,
          });
        }
      } else if (opts.includeFilterInfo) {
        headerLines.push({
          text: filterDescription,
          fontSize: 8.5,
          color: '#707A8F',
          alignment: align,
          margin: [0, 5, 0, 0],
        });
      }

      const bodyBlock: Content =
        ch.showLogo && logoDataUri && align !== 'center'
          ? {
              columns:
                align === 'right'
                  ? [
                      { stack: headerLines, width: '*' },
                      { image: logoDataUri, width: 44, margin: [10, 0, 0, 0] },
                    ]
                  : [
                      { image: logoDataUri, width: 44, margin: [0, 0, 10, 0] },
                      { stack: headerLines, width: '*' },
                    ],
            }
          : ch.showLogo && logoDataUri && align === 'center'
            ? {
                stack: [
                  { image: logoDataUri, width: 42, alignment: 'center', margin: [0, 0, 0, 6] },
                  ...headerLines,
                ],
              }
            : { stack: headerLines };

      const customStack: Content[] = [
        {
          canvas: [{ type: 'rect', x: 0, y: 0, w: 515, h: 4, color: accent }],
          margin: [0, 0, 0, 10],
        },
        bodyBlock,
        {
          canvas: [
            { type: 'line', x1: 0, y1: 8, x2: 515, y2: 8, lineWidth: 0.8, lineColor: '#E2E7F1' },
          ],
          margin: [0, 4, 0, 12],
        },
      ];

      if (opts.customNote) {
        customStack.push({
          table: {
            widths: ['*'],
            body: [
              [
                {
                  text: opts.customNote,
                  fontSize: 8.5,
                  color: '#4B5569',
                  italics: true,
                  fillColor: '#EEF0FF',
                },
              ],
            ],
          },
          layout: SUMMARY_BOX_LAYOUT,
          margin: [0, 0, 0, 12],
        });
      }

      return { stack: customStack };
    }

    const title = opts.customTitle || defaultTitle;
    const companyLines: Content[] = [];
    if (opts.includeCompanyName) {
      companyLines.push({ text: settings.companyName || 'Gestion', style: 'companyName' });
    }
    if (opts.includeCompanyInfo) {
      if (settings.address) {
        companyLines.push({ text: settings.address, style: 'companyMeta' });
      }
      if (settings.phone) {
        companyLines.push({
          text: `Tél : ${settings.phone}`,
          style: 'companyMeta',
        });
      }
    }

    const leftColumn: Content =
      opts.includeLogo && logoDataUri
        ? companyLines.length > 0
          ? {
              columns: [
                { image: logoDataUri, width: 42, margin: [0, 0, 10, 0] },
                { stack: companyLines, width: '*' },
              ],
            }
          : { image: logoDataUri, width: 42 }
        : companyLines.length > 0
          ? { stack: companyLines }
          : { text: '' };

    const rightStack: Content[] = [{ text: title, style: 'reportTitle' }];
    if (opts.includeFilterInfo) {
      rightStack.push({ text: filterDescription, style: 'filterMeta' });
    }
    if (opts.includeGeneratedAt) {
      rightStack.push({
        text: `Généré le ${formatGeneratedAt()}`,
        style: 'generatedMeta',
      });
    }

    const stack: Content[] = [
      {
        canvas: [
          {
            type: 'rect',
            x: 0,
            y: 0,
            w: 515,
            h: 4,
            color: '#4F46E5',
          },
        ],
        margin: [0, 0, 0, 10],
      },
      {
        columns: [
          { width: '*', stack: [leftColumn] },
          {
            width: 'auto',
            alignment: 'right',
            stack: rightStack,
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
            lineWidth: 0.8,
            lineColor: '#E2E7F1',
          },
        ],
        margin: [0, 4, 0, 12],
      },
    ];

    if (opts.customNote) {
      stack.push({
        table: {
          widths: ['*'],
          body: [
            [
              {
                text: opts.customNote,
                fontSize: 8.5,
                color: '#4B5569',
                italics: true,
                fillColor: '#EEF0FF',
              },
            ],
          ],
        },
        layout: SUMMARY_BOX_LAYOUT,
        margin: [0, 0, 0, 12],
      });
    }

    return { stack };
  }

  private buildSummaryCards(
    cards: Array<{ label: string; value: string; fill: string; valueColor?: string }>,
  ): Content {
    return {
      table: {
        widths: cards.map(() => '*'),
        body: [
          cards.map((card) => ({
            stack: [
              {
                text: card.label.toUpperCase(),
                fontSize: 7.5,
                bold: true,
                color: '#4B5569',
                margin: [0, 0, 0, 3],
              },
              {
                text: card.value,
                fontSize: 11,
                bold: true,
                color: card.valueColor ?? '#111827',
              },
            ],
            fillColor: card.fill,
          })),
        ],
      },
      layout: SUMMARY_BOX_LAYOUT,
      margin: [0, 0, 0, 6],
    };
  }

  private buildCategoryCell(name: string, color: string): Content {
    return {
      columns: [
        {
          canvas: [{ type: 'ellipse', x: 3.5, y: 5, r1: 3, r2: 3, color: color || '#64748B' }],
          width: 10,
        },
        { text: name, width: '*' },
      ],
      columnGap: 4,
    };
  }

  private buildEntriesTable(
    entries: ReportEntryRow[],
    totalMillimes: number,
    currency: string,
    opts: ResolvedPdfOptions,
    showGroupCol: boolean,
    emptyLabel: string,
    totalLabel: string,
  ): Content {
    const widths: Array<number | string> = [68];
    const headerRow: TableCell[] = [{ text: 'Date', style: 'tableHeader' }];

    if (opts.includeDescriptions) {
      widths.push('*');
      headerRow.push({ text: 'Description', style: 'tableHeader' });
    }
    if (showGroupCol && opts.includeGroup) {
      widths.push(110);
      headerRow.push({ text: 'Groupe', style: 'tableHeader' });
    }
    widths.push(105);
    headerRow.push({ text: 'Montant', style: 'tableHeader', alignment: 'right' });

    // Ensure at least one flexible column if description & group are both hidden
    if (!opts.includeDescriptions && !(showGroupCol && opts.includeGroup)) {
      widths[0] = '*';
    }

    const body: TableCell[][] = [headerRow];
    const colCount = widths.length;

    if (entries.length === 0) {
      const emptyCells: TableCell[] = [
        {
          text: emptyLabel,
          colSpan: colCount,
          italics: true,
          color: '#707A8F',
        },
      ];
      for (let i = 1; i < colCount; i++) emptyCells.push({});
      body.push(emptyCells);
    } else {
      for (const row of entries) {
        const cells: TableCell[] = [formatDateDisplay(row.date)];
        if (opts.includeDescriptions) cells.push(row.description);
        if (showGroupCol && opts.includeGroup) cells.push(row.groupName || '—');
        cells.push({
          text: `+ ${formatTND(row.amountMillimes, currency)}`,
          alignment: 'right',
          color: '#059669',
          bold: true,
        });
        body.push(cells);
      }
    }

    const totalRow: TableCell[] = [{ text: totalLabel, colSpan: colCount - 1, style: 'totalCell' }];
    for (let i = 1; i < colCount - 1; i++) totalRow.push({});
    totalRow.push({
      text: `+ ${formatTND(totalMillimes, currency)}`,
      alignment: 'right',
      color: '#059669',
      style: 'totalCell',
    });
    body.push(totalRow);

    return {
      table: { headerRows: 1, widths, body },
      layout: SMOOTH_TABLE_LAYOUT,
    };
  }

  private buildExtractsTable(
    extracts: ReportExtractRow[],
    totalMillimes: number,
    currency: string,
    opts: ResolvedPdfOptions,
    showCategoryCol: boolean,
    showGroupCol: boolean,
    emptyLabel: string,
    totalLabel: string,
  ): Content {
    const widths: Array<number | string> = [68];
    const headerRow: TableCell[] = [{ text: 'Date', style: 'tableHeader' }];

    if (opts.includeDescriptions) {
      widths.push('*');
      headerRow.push({ text: 'Description', style: 'tableHeader' });
    }
    if (showCategoryCol && opts.includeCategory) {
      widths.push(100);
      headerRow.push({ text: 'Catégorie', style: 'tableHeader' });
    }
    if (showGroupCol && opts.includeGroup) {
      widths.push(95);
      headerRow.push({ text: 'Groupe', style: 'tableHeader' });
    }
    widths.push(105);
    headerRow.push({ text: 'Montant', style: 'tableHeader', alignment: 'right' });

    if (
      !opts.includeDescriptions &&
      !(showCategoryCol && opts.includeCategory) &&
      !(showGroupCol && opts.includeGroup)
    ) {
      widths[0] = '*';
    }

    const body: TableCell[][] = [headerRow];
    const colCount = widths.length;

    if (extracts.length === 0) {
      const emptyCells: TableCell[] = [
        {
          text: emptyLabel,
          colSpan: colCount,
          italics: true,
          color: '#707A8F',
        },
      ];
      for (let i = 1; i < colCount; i++) emptyCells.push({});
      body.push(emptyCells);
    } else {
      for (const row of extracts) {
        const cells: TableCell[] = [formatDateDisplay(row.date)];
        if (opts.includeDescriptions) cells.push(row.description);
        if (showCategoryCol && opts.includeCategory) {
          cells.push(this.buildCategoryCell(row.categoryName, row.categoryColor));
        }
        if (showGroupCol && opts.includeGroup) cells.push(row.groupName || '—');
        cells.push({
          text: `\u2212 ${formatTND(row.amountMillimes, currency)}`,
          alignment: 'right',
          color: '#E11D48',
          bold: true,
        });
        body.push(cells);
      }
    }

    const totalRow: TableCell[] = [{ text: totalLabel, colSpan: colCount - 1, style: 'totalCell' }];
    for (let i = 1; i < colCount - 1; i++) totalRow.push({});
    totalRow.push({
      text: `\u2212 ${formatTND(totalMillimes, currency)}`,
      alignment: 'right',
      color: '#E11D48',
      style: 'totalCell',
    });
    body.push(totalRow);

    return {
      table: { headerRows: 1, widths, body },
      layout: SMOOTH_TABLE_LAYOUT,
    };
  }

  private buildCategoryBreakdownTable(
    items: CategoryBreakdownItem[],
    currency: string,
    pctHeader: string,
    emptyLabel: string,
  ): Content {
    const body: TableCell[][] = [
      [
        { text: 'Catégorie', style: 'tableHeader' },
        { text: 'Nombre', style: 'tableHeader', alignment: 'right' },
        { text: pctHeader, style: 'tableHeader', alignment: 'right' },
        { text: 'Sous-total', style: 'tableHeader', alignment: 'right' },
      ],
    ];
    if (items.length === 0) {
      body.push([{ text: emptyLabel, colSpan: 4, italics: true, color: '#707A8F' }, {}, {}, {}]);
    } else {
      for (const c of items) {
        body.push([
          this.buildCategoryCell(c.categoryName, c.color),
          { text: String(c.count), alignment: 'right' },
          { text: formatPercent(c.percentage), alignment: 'right' },
          { text: formatTND(c.totalMillimes, currency), alignment: 'right', bold: true },
        ]);
      }
    }
    return {
      table: { headerRows: 1, widths: ['*', 75, 85, 110], body },
      layout: SMOOTH_TABLE_LAYOUT,
    };
  }

  private buildDocDefinition(
    report: ReportData,
    settings: SettingsView,
    logoDataUri: string | null,
    opts: ResolvedPdfOptions,
  ): TDocumentDefinitions {
    const currency = settings.currency || 'TND';
    let bodyContent: Content[];

    if (report.type === 'period') {
      bodyContent = this.buildPeriodContent(report, settings, logoDataUri, currency, opts);
    } else if (report.type === 'category') {
      bodyContent = this.buildCategoryContent(report, settings, logoDataUri, currency, opts);
    } else if (report.type === 'entries') {
      bodyContent = this.buildEntriesListContent(report, settings, logoDataUri, currency, opts);
    } else if (report.type === 'extracts') {
      bodyContent = this.buildExtractsListContent(report, settings, logoDataUri, currency, opts);
    } else {
      bodyContent = this.buildGroupContent(report, settings, logoDataUri, currency, opts);
    }

    return {
      pageSize: 'A4',
      pageOrientation: 'portrait',
      pageMargins: [40, 32, 40, 48],
      defaultStyle: {
        font: 'Roboto',
        fontSize: 9,
        color: '#111827',
      },
      footer: opts.includeFooter
        ? (currentPage: number, pageCount: number): Content => ({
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
          })
        : undefined,
      content: bodyContent,
      styles: {
        companyName: { fontSize: 13, bold: true, color: '#111827' },
        companyMeta: { fontSize: 8.5, color: '#4B5569', margin: [0, 1, 0, 0] },
        reportTitle: { fontSize: 13, bold: true, color: '#4F46E5' },
        filterMeta: { fontSize: 8.5, color: '#4B5569', margin: [0, 2, 0, 0] },
        generatedMeta: { fontSize: 7.5, color: '#707A8F', margin: [0, 2, 0, 0] },
        sectionTitle: {
          fontSize: 10.5,
          bold: true,
          color: '#111827',
          margin: [0, 14, 0, 6],
        },
        tableHeader: {
          bold: true,
          fontSize: 8,
          color: '#4B5569',
          fillColor: '#F1F4FA',
        },
        totalCell: {
          bold: true,
          fontSize: 9,
          fillColor: '#F8FAFC',
        },
        footerText: { fontSize: 8, color: '#707A8F' },
      },
    };
  }

  private formatRangeLabel(from: string | null, to: string | null, q?: string | null): string {
    let base: string;
    if (from && to) {
      base = `Période : du ${formatDateDisplay(from)} au ${formatDateDisplay(to)}`;
    } else if (from) {
      base = `Période : à partir du ${formatDateDisplay(from)}`;
    } else if (to) {
      base = `Période : jusqu'au ${formatDateDisplay(to)}`;
    } else {
      base = 'Période : Toutes les dates';
    }
    if (q) {
      return `${base} · Recherche : « ${q} »`;
    }
    return base;
  }

  private buildPeriodContent(
    report: PeriodReportData,
    settings: SettingsView,
    logoDataUri: string | null,
    currency: string,
    opts: ResolvedPdfOptions,
  ): Content[] {
    const content: Content[] = [
      this.buildHeaderBlock(
        'Rapport de trésorerie par période',
        this.formatRangeLabel(report.from, report.to),
        settings,
        logoDataUri,
        opts,
      ),
    ];

    if (opts.includeSummary) {
      content.push(
        this.buildSummaryCards([
          {
            label: 'Solde initial',
            value: formatTND(report.summary.openingBalanceMillimes, currency),
            fill: '#F1F4FA',
          },
          {
            label: 'Total entrées',
            value: `+ ${formatTND(report.summary.totalEntriesMillimes, currency)}`,
            fill: '#E6FAF2',
            valueColor: '#059669',
          },
          {
            label: 'Total sorties',
            value: `\u2212 ${formatTND(report.summary.totalExtractsMillimes, currency)}`,
            fill: '#FFEEF1',
            valueColor: '#E11D48',
          },
          {
            label: 'Solde final',
            value: formatTND(report.summary.closingBalanceMillimes, currency),
            fill: '#EEF0FF',
            valueColor: '#4F46E5',
          },
        ]),
      );
    }

    if (opts.includeEntriesSection) {
      content.push(
        { text: `Entrées (${report.entries.length})`, style: 'sectionTitle' },
        this.buildEntriesTable(
          report.entries,
          report.summary.totalEntriesMillimes,
          currency,
          opts,
          false,
          'Aucune entrée sur cette période.',
          'Total des entrées',
        ),
      );
    }

    if (opts.includeExtractsSection) {
      content.push(
        { text: `Sorties (${report.extracts.length})`, style: 'sectionTitle' },
        this.buildExtractsTable(
          report.extracts,
          report.summary.totalExtractsMillimes,
          currency,
          opts,
          true,
          true,
          'Aucune sortie sur cette période.',
          'Total des sorties',
        ),
      );
    }

    if (opts.includeBreakdown) {
      content.push(
        { text: 'Sous-totaux par catégorie', style: 'sectionTitle' },
        this.buildCategoryBreakdownTable(
          report.categoryBreakdown,
          currency,
          '% des sorties',
          'Aucune sortie catégorisée sur cette période.',
        ),
      );
    }

    return content;
  }

  private buildCategoryContent(
    report: CategoryReportData,
    settings: SettingsView,
    logoDataUri: string | null,
    currency: string,
    opts: ResolvedPdfOptions,
  ): Content[] {
    const content: Content[] = [
      this.buildHeaderBlock(
        `Rapport catégorie : ${report.category.name}`,
        this.formatRangeLabel(report.from, report.to),
        settings,
        logoDataUri,
        opts,
      ),
    ];

    if (opts.includeSummary) {
      content.push(
        this.buildSummaryCards([
          {
            label: 'Total catégorie',
            value: `\u2212 ${formatTND(report.summary.totalCategoryExtractsMillimes, currency)}`,
            fill: '#FFEEF1',
            valueColor: '#E11D48',
          },
          {
            label: 'Total toutes sorties',
            value: formatTND(report.summary.allPeriodExtractsMillimes, currency),
            fill: '#F1F4FA',
          },
          {
            label: 'Part des sorties',
            value: formatPercent(report.summary.percentageOfAllExtracts),
            fill: '#EEF0FF',
            valueColor: '#4F46E5',
          },
          {
            label: 'Nombre de lignes',
            value: String(report.summary.count),
            fill: '#F1F4FA',
          },
        ]),
      );
    }

    const monthlyBody: TableCell[][] = [
      [
        { text: 'Mois', style: 'tableHeader' },
        { text: 'Nombre', style: 'tableHeader', alignment: 'right' },
        { text: 'Sous-total', style: 'tableHeader', alignment: 'right' },
      ],
    ];
    if (report.subtotalsByMonth.length === 0) {
      monthlyBody.push([
        { text: 'Aucun sous-total mensuel.', colSpan: 3, italics: true, color: '#707A8F' },
        {},
        {},
      ]);
    } else {
      for (const m of report.subtotalsByMonth) {
        monthlyBody.push([
          formatMonthLabel(m.month),
          { text: String(m.count), alignment: 'right' },
          { text: formatTND(m.totalMillimes, currency), alignment: 'right', bold: true },
        ]);
      }
    }

    content.push(
      { text: `Détail des sorties (${report.extracts.length})`, style: 'sectionTitle' },
      this.buildExtractsTable(
        report.extracts,
        report.summary.totalCategoryExtractsMillimes,
        currency,
        opts,
        false,
        true,
        'Aucune sortie pour cette catégorie.',
        'Total catégorie',
      ),
    );

    if (opts.includeBreakdown) {
      content.push(
        { text: 'Sous-totaux par mois', style: 'sectionTitle' },
        {
          table: { headerRows: 1, widths: ['*', 80, 120], body: monthlyBody },
          layout: SMOOTH_TABLE_LAYOUT,
        },
      );
    }

    return content;
  }

  private buildGroupContent(
    report: GroupReportData,
    settings: SettingsView,
    logoDataUri: string | null,
    currency: string,
    opts: ResolvedPdfOptions,
  ): Content[] {
    const content: Content[] = [
      this.buildHeaderBlock(
        `Rapport groupe : ${report.group.name}`,
        this.formatRangeLabel(report.from, report.to),
        settings,
        logoDataUri,
        opts,
      ),
    ];

    if (opts.includeSummary) {
      content.push(
        this.buildSummaryCards([
          {
            label: 'Montant du groupe',
            value: formatTND(report.group.amountMillimes, currency),
            fill: '#F1F4FA',
          },
          {
            label: 'Total dépensé',
            value: `\u2212 ${formatTND(report.summary.totalGroupExtractsMillimes, currency)}`,
            fill: '#FFEEF1',
            valueColor: '#E11D48',
          },
          {
            label: 'Reste',
            value: formatTND(report.group.remainingAmountMillimes, currency),
            fill: '#EEF0FF',
            valueColor: report.group.remainingAmountMillimes < 0 ? '#E11D48' : '#4F46E5',
          },
          {
            label: 'Part des sorties',
            value: formatPercent(report.summary.percentageOfAllExtracts),
            fill: '#F1F4FA',
          },
        ]),
      );
    }

    if (opts.includeEntriesSection && report.entries && report.entries.length > 0) {
      const entriesTotal = report.entries.reduce((acc, e) => acc + e.amountMillimes, 0);
      content.push(
        { text: `Entrées du groupe (${report.entries.length})`, style: 'sectionTitle' },
        this.buildEntriesTable(
          report.entries,
          entriesTotal,
          currency,
          opts,
          false,
          'Aucune entrée pour ce groupe.',
          'Total entrées du groupe',
        ),
      );
    }

    if (opts.includeExtractsSection) {
      content.push(
        { text: `Sorties du groupe (${report.extracts.length})`, style: 'sectionTitle' },
        this.buildExtractsTable(
          report.extracts,
          report.summary.totalGroupExtractsMillimes,
          currency,
          opts,
          true,
          false,
          'Aucune sortie pour ce groupe.',
          'Total groupe',
        ),
      );
    }

    if (opts.includeBreakdown) {
      content.push(
        { text: 'Sous-totaux par catégorie', style: 'sectionTitle' },
        this.buildCategoryBreakdownTable(
          report.subtotalsByCategory,
          currency,
          '% du groupe',
          'Aucun sous-total par catégorie.',
        ),
      );
    }

    return content;
  }

  private buildEntriesListContent(
    report: EntriesListReportData,
    settings: SettingsView,
    logoDataUri: string | null,
    currency: string,
    opts: ResolvedPdfOptions,
  ): Content[] {
    const content: Content[] = [
      this.buildHeaderBlock(
        'État des entrées',
        this.formatRangeLabel(report.from, report.to, report.q),
        settings,
        logoDataUri,
        opts,
      ),
    ];

    if (opts.includeSummary) {
      content.push(
        this.buildSummaryCards([
          {
            label: 'Total des entrées',
            value: `+ ${formatTND(report.summary.totalEntriesMillimes, currency)}`,
            fill: '#E6FAF2',
            valueColor: '#059669',
          },
          {
            label: "Nombre d'opérations",
            value: String(report.summary.count),
            fill: '#F1F4FA',
          },
          {
            label: 'Moyenne par entrée',
            value: formatTND(report.summary.averageMillimes, currency),
            fill: '#EEF0FF',
            valueColor: '#4F46E5',
          },
        ]),
      );
    }

    content.push(
      { text: `Liste des entrées (${report.entries.length})`, style: 'sectionTitle' },
      this.buildEntriesTable(
        report.entries,
        report.summary.totalEntriesMillimes,
        currency,
        opts,
        true,
        'Aucune entrée ne correspond aux critères sélectionnés.',
        'Total des entrées',
      ),
    );

    return content;
  }

  private buildExtractsListContent(
    report: ExtractsListReportData,
    settings: SettingsView,
    logoDataUri: string | null,
    currency: string,
    opts: ResolvedPdfOptions,
  ): Content[] {
    const content: Content[] = [
      this.buildHeaderBlock(
        'État des sorties',
        this.formatRangeLabel(report.from, report.to, report.q),
        settings,
        logoDataUri,
        opts,
      ),
    ];

    if (opts.includeSummary) {
      content.push(
        this.buildSummaryCards([
          {
            label: 'Total des sorties',
            value: `\u2212 ${formatTND(report.summary.totalExtractsMillimes, currency)}`,
            fill: '#FFEEF1',
            valueColor: '#E11D48',
          },
          {
            label: "Nombre d'opérations",
            value: String(report.summary.count),
            fill: '#F1F4FA',
          },
          {
            label: 'Moyenne par sortie',
            value: formatTND(report.summary.averageMillimes, currency),
            fill: '#EEF0FF',
            valueColor: '#4F46E5',
          },
        ]),
      );
    }

    content.push(
      { text: `Liste des sorties (${report.extracts.length})`, style: 'sectionTitle' },
      this.buildExtractsTable(
        report.extracts,
        report.summary.totalExtractsMillimes,
        currency,
        opts,
        true,
        true,
        'Aucune sortie ne correspond aux critères sélectionnés.',
        'Total des sorties',
      ),
    );

    if (opts.includeBreakdown) {
      content.push(
        { text: 'Répartition par catégorie', style: 'sectionTitle' },
        this.buildCategoryBreakdownTable(
          report.categoryBreakdown,
          currency,
          '% des sorties',
          'Aucune catégorie à afficher.',
        ),
      );
    }

    return content;
  }
}
