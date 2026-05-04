import type { EvenAppBridge } from './sdk';
import { configStore } from './config/configStore';
import { HARestClient, HARestError } from './ha/restClient';
import { HAWebSocket } from './ha/wsClient';
import { DashboardController } from './dashboard/dashboardController';
import { renderChart } from './dashboard/chartView';
import { NotificationController } from './notifications/notificationController';
import { VoicePipeline } from './voice/voicePipeline';
import { NavStack, type PageHandler, type NavAction } from './input/navStack';
import { attachGestureRouter } from './input/gestureRouter';
import { showText } from './hud/pageBuilders';
import { PageId } from './hud/pages';
import { logger } from './util/logger';

export type AppState = 'unconfigured' | 'connecting' | 'ready' | 'error';

export class App {
  private state: AppState = 'unconfigured';
  private statusLine = '';
  private rest?: HARestClient;
  private ws?: HAWebSocket;
  private dashboard?: DashboardController;
  private notifications?: NotificationController;
  private voice?: VoicePipeline;
  private nav = new NavStack();
  private detachInput?: () => void;
  private wired = false;

  constructor(private readonly bridge: EvenAppBridge) {}

  async start(): Promise<void> {
    configStore.load();
    configStore.subscribe(() => this.evaluate());
    await this.evaluate();
  }

  private async evaluate(): Promise<void> {
    const cfg = configStore.get();
    if (!cfg.ha?.token) {
      await this.teardown();
      this.transition('unconfigured');
      return;
    }
    if (this.state === 'ready') {
      // Already connected; refresh dashboard if entity set changed.
      if (this.dashboard) await this.dashboard.start(cfg.dashboard);
      return;
    }
    this.transition('connecting');
    try {
      this.rest = new HARestClient(cfg.ha);
      const info = await this.rest.ping();
      this.statusLine = `${info.location_name} (${info.version})`;
      this.ws = new HAWebSocket(cfg.ha);
      await this.ws.connect();
      configStore.setHA({ ...cfg.ha, verifiedAt: Date.now() });
      await this.wireUp();
      this.transition('ready');
    } catch (err) {
      const msg = err instanceof HARestError
        ? `HTTP ${err.status}`
        : err instanceof Error ? err.message : 'unknown error';
      logger.error('connect failed', err);
      this.statusLine = msg;
      this.transition('error');
    }
  }

  private async wireUp(): Promise<void> {
    if (this.wired || !this.ws || !this.rest) return;
    const cfg = configStore.get();

    this.dashboard = new DashboardController(this.bridge, this.ws, this.rest);
    this.notifications = new NotificationController(this.bridge, this.ws, {
      onEnter: () => { void this.nav.push(this.notificationPage()); },
      onExit: () => { void this.nav.pop(); },
    });
    this.voice = new VoicePipeline(this.bridge, this.ws, cfg.ha!);

    await this.dashboard.start(cfg.dashboard);
    await this.notifications.start();

    this.nav.setHome(this.homePage());
    this.detachInput = attachGestureRouter(this.bridge, this.nav);
    this.wired = true;
  }

  private async teardown(): Promise<void> {
    this.dashboard?.stop();
    this.notifications?.stop();
    this.voice?.stop();
    this.ws?.close();
    this.detachInput?.();
    this.dashboard = undefined;
    this.notifications = undefined;
    this.voice = undefined;
    this.ws = undefined;
    this.rest = undefined;
    this.detachInput = undefined;
    this.wired = false;
  }

  private homePage(): PageHandler {
    return {
      id: PageId.DASHBOARD,
      enter: () => { this.dashboard?.show(configStore.get().dashboard); },
      onAction: async (a: NavAction) => {
        const cfg = configStore.get();
        if (a === 'home') {
          await this.nav.push(this.voicePage());
        } else if (a === 'select') {
          if (cfg.dashboard.chartEntity) await this.nav.push(this.chartPage());
        }
      },
    };
  }

  private chartPage(): PageHandler {
    const cfg = configStore.get();
    const id = cfg.dashboard.chartEntity!;
    const ref = cfg.dashboard.entities.find(e => e.entityId === id) ?? { entityId: id };
    return {
      id: PageId.CHART,
      enter: async () => { if (this.rest) await renderChart(this.bridge, this.rest, ref); },
      onAction: a => { if (a === 'back' || a === 'select' || a === 'home') void this.nav.pop(); },
    };
  }

  private voicePage(): PageHandler {
    return {
      id: PageId.VOICE,
      enter: async () => {
        if (!this.voice) return;
        await this.voice.run();
        await this.nav.pop();
      },
      onAction: () => { this.voice?.stop(); },
    };
  }

  private notificationPage(): PageHandler {
    return {
      id: PageId.NOTIFICATION,
      onAction: a => { if (a === 'select' || a === 'back' || a === 'home') void this.nav.pop(); },
    };
  }

  private transition(next: AppState): void {
    this.state = next;
    if (next === 'unconfigured') {
      showText(this.bridge, {
        title: 'Home Assistant',
        lines: [
          'Not configured yet.',
          '',
          'Open the Home Assistant',
          'app on your phone to enter',
          'your HA URL and access token.',
        ],
      });
    } else if (next === 'connecting') {
      showText(this.bridge, { title: 'Home Assistant', lines: ['Connecting…'] });
    } else if (next === 'error') {
      showText(this.bridge, {
        title: 'Home Assistant',
        lines: ['Connection failed.', this.statusLine, '', 'Check URL and token in app.'],
      });
    }
    // 'ready' state's render comes from the dashboard via NavStack.
  }
}
