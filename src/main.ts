import { waitForEvenAppBridge } from './sdk';
import { App } from './app';
import { logger } from './util/logger';

async function boot(): Promise<void> {
  try {
    const bridge = await waitForEvenAppBridge();
    const app = new App(bridge);
    await app.start();
  } catch (err) {
    logger.error('boot failed', err);
  }
}

boot();
