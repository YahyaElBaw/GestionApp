import { http } from './http';

export interface DashboardSummary {
  currentBalance: string;
  thisMonth: {
    from: string;
    to: string;
    totalEntries: string;
    totalExtracts: string;
    net: string;
  };
  extractsByCategory: Array<{
    categoryId: string;
    categoryName: string;
    color: string;
    amount: string;
    percentage: number;
  }>;
  last12Months: Array<{
    month: string;
    label: string;
    entries: string;
    extracts: string;
  }>;
}

export async function fetchDashboardSummaryApi(): Promise<DashboardSummary> {
  const { data } = await http.get<DashboardSummary>('/dashboard/summary');
  return data;
}
