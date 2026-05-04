import type { EvenAppBridge } from '../sdk';
import type { HAWebSocket } from '../ha/wsClient';
import type { HARestClient } from '../ha/restClient';
import type { DashboardConfig } from '../config/types';
import type { HAEntityState, StateChangedEvent } from '../ha/types';
import { renderDashboard } from './dashboardView';
import { HUD } from '../hud/theme';
import { logger } from '../util/logger';

export class DashboardController {
  private states = new Map<string, HAEntityState>();
  private unsub?: () => void;
  private debounceTimer?: ReturnType<typeof setTimeout>;
  private active = false;

  constructor(
    private readonly bridge: EvenAppBridge,
    private readonly ws: HAWebSocket,
    private readonly rest: HARestClient,
  ) {}

  async start(cfg: DashboardConfig): Promise<void> {
    this.active = true;
    const wanted = new Set(cfg.entities.map(e => e.entityId));
    const all = await this.rest.listStates();
    for (const s of all) {
      if (wanted.has(s.entity_id)) this.states.set(s.entity_id, s);
    }
    this.unsub?.();
    this.unsub = await this.ws.subscribeEvents('state_changed', e => {
      const ev = e as unknown as StateChangedEvent;
      if (!wanted.has(ev.data.entity_id)) return;
      if (ev.data.new_state) this.states.set(ev.data.entity_id, ev.data.new_state);
      else this.states.delete(ev.data.entity_id);
      this.scheduleRender(cfg);
    });
    this.render(cfg);
  }

  stop(): void {
    this.active = false;
    this.unsub?.();
    this.unsub = undefined;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
  }

  show(cfg: DashboardConfig): void {
    if (this.active) this.render(cfg);
  }

  private scheduleRender(cfg: DashboardConfig): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => this.render(cfg), HUD.redrawDebounceMs);
  }

  private render(cfg: DashboardConfig): void {
    try {
      renderDashboard(this.bridge, cfg.entities, this.states);
    } catch (err) {
      logger.warn('dashboard render failed', err);
    }
  }
}
