import { http } from './http';

export type ReportType = 'period' | 'category' | 'group';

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

export interface ReportQueryParams {
  type: ReportType;
  from?: string;
  to?: string;
  categoryId?: string;
  groupId?: string;
}

function buildCleanReportParams(params: ReportQueryParams): Record<string, string> {
  const out: Record<string, string> = { type: params.type };
  if (params.from) out.from = params.from;
  if (params.to) out.to = params.to;
  if (params.categoryId && params.type === 'category') {
    out.categoryId = params.categoryId;
  }
  if (params.groupId && params.type === 'group') {
    out.groupId = params.groupId;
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
