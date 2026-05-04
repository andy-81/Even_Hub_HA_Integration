import type { EvenAppBridge } from '../sdk';
import { showText } from '../hud/pageBuilders';

export interface ToastPayload {
  title?: string;
  message: string;
}

export function renderToast(bridge: EvenAppBridge, t: ToastPayload): void {
  showText(bridge, {
    title: t.title ? `🔔 ${t.title}` : '🔔 Notification',
    lines: t.message.split('\n').slice(0, 8),
  });
}
