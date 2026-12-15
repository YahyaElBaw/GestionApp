import { http } from './http';

export type ReportType = 'period' | 'category' | 'group';
export type PdfExportType = ReportType | 'entries' | 'extracts';

export interface ReportEntryRow {
  id: string;
  date: string;
  description: string;
  amount: string;
  amountMillimes: number;
}

export interface ReportExtractRow {
  id: string;
  date: string;
  description: string;
  categoryName: string;
  categoryColor: string;
  groupName: string;
  amount: string;
  amountMillimes: number;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  categoryName: string;
  color: string;
  count: number;
  total: string;
  totalMillimes: number;
  percentage: number;
}

export interface MonthlySubtotalItem {
  month: string;
  count: number;
  total: string;
  totalMillimes: number;
}

export interface PeriodReport {
  type: 'period';
  from: string;
  to: string;
  summary: {
    openingBalance: string;
    totalEntries: string;
    totalExtracts: string;
    netPeriod: string;
    closingBalance: string;
  };
  entries: ReportEntryRow[];
  extracts: ReportExtractRow[];
  categoryBreakdown: CategoryBreakdownItem[];
}

export interface CategoryReport {
  type: 'category';
  from: string | null;
  to: string | null;
  category: {
    id: string;
    name: string;
    color: string;
    isArchived: boolean;
  };
  summary: {
    totalCategoryExtracts: string;
    allPeriodExtracts: string;
    percentageOfAllExtracts: number;
    count: number;
  };
  extracts: ReportExtractRow[];
  subtotalsByMonth: MonthlySubtotalItem[];
}

export interface GroupReport {
  type: 'group';
  from: string | null;
  to: string | null;
  group: {
    id: string;
    name: string;
    amount: string;
    entriesAmount: string;
    spentAmount: string;
    remainingAmount: string;
    remainingAmountMillimes: number;
    isArchived: boolean;
  };
  summary: {
    totalGroupExtracts: string;
    allPeriodExtracts: string;
    percentageOfAllExtracts: number;
    count: number;
  };
  extracts: ReportExtractRow[];
  subtotalsByCategory: CategoryBreakdownItem[];
}

export type ReportPreviewData = PeriodReport | CategoryReport | GroupReport;

export interface PdfCustomizationOptions {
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
  headerId?: string;
  customHeaderTitle?: string;
  customHeaderSubtitle?: string;
  customHeaderDetails?: string;
  customHeaderColor?: string;
  customHeaderAlign?: 'left' | 'center' | 'right';
  customHeaderShowLogo?: boolean;
}

export interface ReportQueryParams extends PdfCustomizationOptions {
  type: PdfExportType;
  from?: string;
  to?: string;
  categoryId?: string;
  categoryIds?: string[];
  groupId?: string;
  q?: string;
  importBatchId?: string;
}

function buildCleanReportParams(params: ReportQueryParams): Record<string, string> {
  const out: Record<string, string> = { type: params.type };
  if (params.from) out.from = params.from;
  if (params.to) out.to = params.to;
  if (params.categoryIds && params.categoryIds.length > 0) {
    out.categoryIds = params.categoryIds.join(',');
  } else if (params.categoryId) {
    out.categoryId = params.categoryId;
  }
  if (params.groupId) {
    out.groupId = params.groupId;
  }
  if (params.q?.trim()) out.q = params.q.trim();
  if (params.importBatchId) out.importBatchId = params.importBatchId;

  if (params.includeLogo !== undefined) out.includeLogo = String(params.includeLogo);
  if (params.includeCompanyName !== undefined) {
    out.includeCompanyName = String(params.includeCompanyName);
  }
  if (params.includeCompanyInfo !== undefined) {
    out.includeCompanyInfo = String(params.includeCompanyInfo);
  }
  if (params.includeSummary !== undefined) out.includeSummary = String(params.includeSummary);
  if (params.includeDescriptions !== undefined) {
    out.includeDescriptions = String(params.includeDescriptions);
  }
  if (params.includeCategory !== undefined) out.includeCategory = String(params.includeCategory);
  if (params.includeGroup !== undefined) out.includeGroup = String(params.includeGroup);
  if (params.includeGeneratedAt !== undefined) {
    out.includeGeneratedAt = String(params.includeGeneratedAt);
  }
  if (params.includeFilterInfo !== undefined) {
    out.includeFilterInfo = String(params.includeFilterInfo);
  }
  if (params.includeEntriesSection !== undefined) {
    out.includeEntriesSection = String(params.includeEntriesSection);
  }
  if (params.includeExtractsSection !== undefined) {
    out.includeExtractsSection = String(params.includeExtractsSection);
  }
  if (params.includeBreakdown !== undefined) {
    out.includeBreakdown = String(params.includeBreakdown);
  }
  if (params.includeFooter !== undefined) {
    out.includeFooter = String(params.includeFooter);
  }
  if (params.customTitle?.trim()) out.customTitle = params.customTitle.trim();
  if (params.customNote?.trim()) out.customNote = params.customNote.trim();

  if (params.useCustomHeader !== undefined) {
    out.useCustomHeader = String(params.useCustomHeader);
  }
  if (params.headerId) out.headerId = params.headerId;
  if (params.customHeaderTitle?.trim()) out.customHeaderTitle = params.customHeaderTitle.trim();
  if (params.customHeaderSubtitle?.trim()) {
    out.customHeaderSubtitle = params.customHeaderSubtitle.trim();
  }
  if (params.customHeaderDetails?.trim()) {
    out.customHeaderDetails = params.customHeaderDetails.trim();
  }
  if (params.customHeaderColor) out.customHeaderColor = params.customHeaderColor;
  if (params.customHeaderAlign) out.customHeaderAlign = params.customHeaderAlign;
  if (params.customHeaderShowLogo !== undefined) {
    out.customHeaderShowLogo = String(params.customHeaderShowLogo);
  }
  return out;
}

export async function fetchReportPreviewApi(params: ReportQueryParams): Promise<ReportPreviewData> {
  const { data } = await http.get<{ report: ReportPreviewData }>('/reports/preview', {
    params: buildCleanReportParams(params),
  });
  return data.report;
}

export async function downloadReportPdfApi(
  params: ReportQueryParams,
): Promise<{ blob: Blob; fileName: string }> {
  const response = await http.get<Blob>('/reports/pdf', {
    params: buildCleanReportParams(params),
    responseType: 'blob',
  });

  const disposition = response.headers['content-disposition'] as string | undefined;
  const match = disposition ? /filename="?([^"]+)"?/.exec(disposition) : null;
  const fromSlug = params.from || 'debut';
  const toSlug = params.to || 'fin';
  const fileName = match?.[1] ?? `rapport-${params.type}-${fromSlug}-${toSlug}.pdf`;

  return { blob: response.data, fileName };
}
