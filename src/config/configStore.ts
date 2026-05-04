import type { AppConfig, HAConfig, DashboardConfig } from './types';
import { DEFAULT_DASHBOARD } from './types';
import { logger } from '../util/logger';

const KEY = 'even-hub-ha-integration:v1';

type Listener = (cfg: AppConfig) => void;

class ConfigStore {
  private cfg: AppConfig = { dashboard: DEFAULT_DASHBOARD };
  private listeners = new Set<Listener>();

  load(): AppConfig {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.cfg = JSON.parse(raw) as AppConfig;
    } catch (err) {
      logger.warn('config load failed', err);
    }
    if (!this.cfg.dashboard) this.cfg.dashboard = DEFAULT_DASHBOARD;
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', e => {
        if (e.key === KEY && e.newValue) {
          try {
            this.cfg = JSON.parse(e.newValue) as AppConfig;
            if (!this.cfg.dashboard) this.cfg.dashboard = DEFAULT_DASHBOARD;
            this.emit();
          } catch (err) {
            logger.warn('config sync failed', err);
          }
        }
      });
    }
    return this.cfg;
  }

  get(): AppConfig {
    return this.cfg;
  }

  setHA(ha: HAConfig): void {
    this.cfg = { ...this.cfg, ha };
    this.persist();
  }

  setDashboard(dashboard: DashboardConfig): void {
    this.cfg = { ...this.cfg, dashboard };
    this.persist();
  }

  clear(): void {
    this.cfg = { dashboard: DEFAULT_DASHBOARD };
    localStorage.removeItem(KEY);
    this.emit();
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.cfg));
    } catch (err) {
      logger.warn('config save failed', err);
    }
    this.emit();
  }

  private emit(): void {
    for (const l of this.listeners) l(this.cfg);
  }
}

export const configStore = new ConfigStore();
