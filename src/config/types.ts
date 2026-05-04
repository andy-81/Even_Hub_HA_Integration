export interface HAConfig {
  baseUrl: string;
  token: string;
  verifiedAt?: number;
}

export interface EntityRef {
  entityId: string;
  label?: string;
  unit?: string;
}

export interface DashboardConfig {
  entities: EntityRef[];
  chartEntity?: string;
}

export interface AppConfig {
  ha?: HAConfig;
  dashboard: DashboardConfig;
}

export const DEFAULT_DASHBOARD: DashboardConfig = { entities: [] };
