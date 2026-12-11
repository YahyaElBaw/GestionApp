import { http } from './http';

export interface HealthStatus {
  status: string;
  service: string;
  database: string;
  timestamp: string;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const { data } = await http.get<HealthStatus>('/health');
  return data;
}
