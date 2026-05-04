import { OsEventTypeList, type EvenHubEvent } from '@evenrealities/even_hub_sdk';
import type { EvenAppBridge } from '../sdk';
import type { NavStack, NavAction } from './navStack';
import { logger } from '../util/logger';

function classify(ev: EvenHubEvent): NavAction | null {
  if (ev.sysEvent) {
    switch (ev.sysEvent.eventType) {
      case OsEventTypeList.CLICK_EVENT:
        return 'select';
      case OsEventTypeList.DOUBLE_CLICK_EVENT:
        return 'home';
      case OsEventTypeList.SCROLL_TOP_EVENT:
        return 'prev';
      case OsEventTypeList.SCROLL_BOTTOM_EVENT:
        return 'next';
      default:
        return null;
    }
  }
  if (ev.listEvent) {
    if (ev.listEvent.eventType === OsEventTypeList.CLICK_EVENT) return 'select';
    if (ev.listEvent.eventType === OsEventTypeList.SCROLL_TOP_EVENT) return 'prev';
    if (ev.listEvent.eventType === OsEventTypeList.SCROLL_BOTTOM_EVENT) return 'next';
  }
  return null;
}

export function attachGestureRouter(bridge: EvenAppBridge, nav: NavStack): () => void {
  const unsubscribe = bridge.onEvenHubEvent(ev => {
    const action = classify(ev);
    if (!action) return;
    logger.debug('gesture', { action, evType: ev.sysEvent?.eventType ?? ev.listEvent?.eventType });
    nav.dispatch(action);
  });
  return unsubscribe;
}
