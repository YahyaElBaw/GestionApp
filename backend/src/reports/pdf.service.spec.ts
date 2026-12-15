import { Test, TestingModule } from '@nestjs/testing';
import { SettingsService } from '../settings/settings.service';
import { PdfService } from './pdf.service';
import {
  CategoryReportData,
  EntriesListReportData,
  ExtractsListReportData,
  GroupReportData,
  PeriodReportData,
} from './reports.service';

describe('PdfService', () => {
  let pdfService: PdfService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PdfService,
        {
          provide: SettingsService,
          useValue: {
            getSettings: jest.fn().mockResolvedValue({
              id: 's1',
              companyName: 'Gestion SARL',
              address: 'Tunis',
              phone: '+216 71 000 000',
              logoUrl: null,
              currency: 'TND',
            }),
            getLogoDataUri: jest.fn().mockResolvedValue(null),
          },
        },
      ],
    }).compile();

    pdfService = module.get<PdfService>(PdfService);
  });

  it('generates valid PDF buffers for Period, Category, and Group reports', async () => {
    const periodReport: PeriodReportData = {
      type: 'period',
      from: '2026-11-01',
      to: '2026-11-30',
      summary: {
        openingBalance: '1000.000',
        openingBalanceMillimes: 1000000,
        totalEntries: '1250.500',
        totalEntriesMillimes: 1250500,
        totalExtracts: '350.000',
        totalExtractsMillimes: 350000,
        netPeriod: '900.500',
        netPeriodMillimes: 900500,
        closingBalance: '1900.500',
        closingBalanceMillimes: 1900500,
      },
      entries: [
        {
          id: 'e1',
          date: '2026-11-03',
          description: 'Vente',
          amount: '1250.500',
          amountMillimes: 1250500,
        },
      ],
      extracts: [
        {
          id: 'x1',
          date: '2026-11-05',
          description: 'Loyer novembre',
          categoryName: 'Loyer',
          categoryColor: '#6366f1',
          groupName: 'Charges fixes',
          amount: '350.000',
          amountMillimes: 350000,
        },
      ],
      categoryBreakdown: [
        {
          categoryId: 'c1',
          categoryName: 'Loyer',
          color: '#6366f1',
          count: 1,
          total: '350.000',
          totalMillimes: 350000,
          percentage: 100,
        },
      ],
    };

    const catReport: CategoryReportData = {
      type: 'category',
      from: null,
      to: null,
      category: { id: 'c1', name: 'Loyer', color: '#6366f1', isArchived: false },
      summary: {
        totalCategoryExtracts: '350.000',
        totalCategoryExtractsMillimes: 350000,
        allPeriodExtracts: '350.000',
        allPeriodExtractsMillimes: 350000,
        percentageOfAllExtracts: 100,
        count: 1,
      },
      extracts: periodReport.extracts,
      subtotalsByMonth: [
        {
          month: '2026-11',
          count: 1,
          total: '350.000',
          totalMillimes: 350000,
        },
      ],
    };

    const grpReport: GroupReportData = {
      type: 'group',
      from: '2026-11-01',
      to: '2026-11-30',
      group: {
        id: 'g1',
        name: 'dep-nov-2026 [dépenses novembre 2026]',
        createdDate: '2026-11-01',
        closedAt: null,
        isClosed: false,
        amount: '1000.000',
        amountMillimes: 1000000,
        entriesAmount: '0.000',
        entriesAmountMillimes: 0,
        spentAmount: '350.000',
        spentAmountMillimes: 350000,
        remainingAmount: '650.000',
        remainingAmountMillimes: 650000,
        isArchived: false,
      },
      summary: {
        totalGroupExtracts: '350.000',
        totalGroupExtractsMillimes: 350000,
        allPeriodExtracts: '350.000',
        allPeriodExtractsMillimes: 350000,
        percentageOfAllExtracts: 100,
        count: 1,
      },
      extracts: periodReport.extracts,
      subtotalsByCategory: periodReport.categoryBreakdown,
    };

    for (const r of [periodReport, catReport, grpReport]) {
      const buf = await pdfService.generateReportPdf(r);
      expect(buf.slice(0, 5).toString()).toBe('%PDF-');
      expect(buf.length).toBeGreaterThan(2000);
    }

    expect(pdfService.buildPdfFileName(periodReport)).toBe(
      'rapport-period-2026-11-01-2026-11-30.pdf',
    );
    expect(pdfService.buildPdfFileName(catReport)).toBe('rapport-category-debut-fin.pdf');

    const entriesReport: EntriesListReportData = {
      type: 'entries',
      from: null,
      to: null,
      q: null,
      summary: {
        totalEntries: '1250.500',
        totalEntriesMillimes: 1250500,
        count: 1,
        average: '1250.500',
        averageMillimes: 1250500,
      },
      entries: periodReport.entries,
    };

    const extractsReport: ExtractsListReportData = {
      type: 'extracts',
      from: null,
      to: null,
      q: null,
      summary: {
        totalExtracts: '350.000',
        totalExtractsMillimes: 350000,
        count: 1,
        average: '350.000',
        averageMillimes: 350000,
      },
      extracts: periodReport.extracts,
      categoryBreakdown: periodReport.categoryBreakdown,
    };

    for (const r of [entriesReport, extractsReport]) {
      const buf = await pdfService.generateReportPdf(r, {
        includeCompanyName: false,
        includeFilterInfo: false,
        includeFooter: false,
        useCustomHeader: true,
        customHeader: {
          title: 'En-tête test',
          subtitle: 'Sous-titre',
          details: 'Détails',
          alignment: 'center',
          accentColor: '#4F46E5',
          showLogo: false,
        },
      });
      expect(buf.slice(0, 5).toString()).toBe('%PDF-');
      expect(buf.length).toBeGreaterThan(1500);
    }
  });
});
