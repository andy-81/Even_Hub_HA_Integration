import type { HAConfig } from '../config/types';
import type { HAEntityState, HAConfigInfo, HistoryPoint } from './types';

export class HARestError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'HARestError';
  }
}

function normalize(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

export class HARestClient {
  constructor(private readonly cfg: HAConfig) {}

  private url(path: string): string {
    return `${normalize(this.cfg.baseUrl)}${path}`;
  }

  private headers(): HeadersInit {
    return {
      Authorization: `Bearer ${this.cfg.token}`,
      'Content-Type': 'application/json',
    };
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(this.url(path), {
      ...init,
      headers: { ...this.headers(), ...(init.headers ?? {}) },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new HARestError(res.status, `HA ${res.status}: ${text || res.statusText}`);
    }
    return (await res.json()) as T;
  }

  async ping(): Promise<HAConfigInfo> {
    return this.request<HAConfigInfo>('/api/config');
  }

  async listStates(): Promise<HAEntityState[]> {
    return this.request<HAEntityState[]>('/api/states');
  }

  async getState(entityId: string): Promise<HAEntityState> {
    return this.request<HAEntityState>(`/api/states/${encodeURIComponent(entityId)}`);
  }

  async getHistory(entityId: string, sinceMs: number): Promise<HistoryPoint[]> {
    const since = new Date(sinceMs).toISOString();
    const path = `/api/history/period/${encodeURIComponent(since)}?filter_entity_id=${encodeURIComponent(entityId)}&minimal_response`;
    const series = await this.request<HistoryPoint[][]>(path);
    return series[0] ?? [];
  }
}
