import type { EvenHubEvent } from '@evenrealities/even_hub_sdk';
import type { EvenAppBridge } from '../sdk';
import { logger } from '../util/logger';

export interface AudioStream {
  chunks: AsyncIterable<Uint8Array>;
  stop(): Promise<void>;
}

export async function captureAudio(bridge: EvenAppBridge): Promise<AudioStream> {
  const queue: Uint8Array[] = [];
  const waiters: Array<(r: IteratorResult<Uint8Array>) => void> = [];
  let done = false;

  const unsubscribe = bridge.onEvenHubEvent((ev: EvenHubEvent) => {
    if (done) return;
    const audio = ev.audioEvent;
    if (!audio?.audioPcm) return;
    const chunk = audio.audioPcm instanceof Uint8Array ? audio.audioPcm : new Uint8Array(audio.audioPcm);
    if (chunk.length === 0) return;
    const w = waiters.shift();
    if (w) w({ value: chunk, done: false });
    else queue.push(chunk);
  });

  try {
    const ok = await bridge.audioControl(true);
    if (!ok) logger.warn('audioControl(true) returned false');
  } catch (err) {
    logger.warn('audioControl(true) threw', err);
  }

  async function stop(): Promise<void> {
    if (done) return;
    done = true;
    unsubscribe();
    try { await bridge.audioControl(false); } catch (err) { logger.warn('audioControl(false) threw', err); }
    while (waiters.length) waiters.shift()!({ value: new Uint8Array(), done: true });
  }

  const chunks: AsyncIterable<Uint8Array> = {
    [Symbol.asyncIterator]: () => ({
      next: () => new Promise<IteratorResult<Uint8Array>>(resolve => {
        if (queue.length) resolve({ value: queue.shift()!, done: false });
        else if (done) resolve({ value: new Uint8Array(), done: true });
        else waiters.push(resolve);
      }),
    }),
  };

  return { chunks, stop };
}
