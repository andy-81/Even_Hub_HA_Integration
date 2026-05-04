import type { EvenAppBridge } from '../sdk';
import type { HAWebSocket } from '../ha/wsClient';
import type { PersistentNotification } from '../ha/types';
import { renderToast } from './notificationView';
import { HUD } from '../hud/theme';
import { logger } from '../util/logger';

type OnEnter = () => void;
type OnExit = () => void;

export class NotificationController {
  private unsubs: Array<() => void> = [];
  private dismissTimer?: ReturnType<typeof setTimeout>;
  private seenIds = new Set<string>();

  constructor(
    private readonly bridge: EvenAppBridge,
    private readonly ws: HAWebSocket,
    private readonly hooks: { onEnter: OnEnter; onExit: OnExit },
  ) {}

  async start(): Promise<void> {
    const persistUnsub = await this.ws.subscribeEvents('persistent_notifications_updated', () => {
      this.fetchAndShowLatest().catch(err => logger.warn('notif fetch failed', err));
    });
    this.unsubs.push(persistUnsub);

    const callUnsub = await this.ws.subscribeEvents('call_service', e => {
      const data = (e.data ?? {}) as { domain?: string; service?: string; service_data?: { title?: string; message?: string } };
      if (data.domain === 'notify' || (data.domain === 'persistent_notification' && data.service === 'create')) {
        const sd = data.service_data ?? {};
        if (sd.message) this.show({ title: sd.title, message: sd.message });
      }
    });
    this.unsubs.push(callUnsub);
  }

  private async fetchAndShowLatest(): Promise<void> {
    try {
      const list = await this.ws.command<PersistentNotification[]>({ type: 'persistent_notification/get' });
      const fresh = list.find(n => !this.seenIds.has(n.notification_id));
      if (fresh) {
        this.seenIds.add(fresh.notification_id);
        this.show({ title: fresh.title, message: fresh.message });
      }
    } catch (err) {
      logger.debug('persistent_notification/get unsupported, falling back', err);
    }
  }

  show(payload: { title?: string; message: string }): void {
    this.hooks.onEnter();
    renderToast(this.bridge, payload);
    if (this.dismissTimer) clearTimeout(this.dismissTimer);
    this.dismissTimer = setTimeout(() => this.hooks.onExit(), HUD.toastDismissMs);
  }

  stop(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    if (this.dismissTimer) clearTimeout(this.dismissTimer);
  }
}
