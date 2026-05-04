import type { HAConfig } from '../config/types';
import type { HAEvent, AssistEvent } from './types';
import { Backoff } from '../util/backoff';
import { logger } from '../util/logger';

type EventHandler = (e: HAEvent) => void;
type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };

interface Subscription {
  type: string;
  handler: EventHandler;
  serverId?: number;
}

export interface AssistRunOpts {
  startStage?: 'wake_word' | 'stt' | 'intent' | 'tts';
  endStage?: 'stt' | 'intent' | 'tts';
  sampleRate?: number;
  pipelineId?: string;
  conversationId?: string | null;
}

export interface AssistRun {
  sendAudio(chunk: Uint8Array): void;
  endAudio(): void;
  events: AsyncIterable<AssistEvent>;
  abort(): void;
}

function toWsUrl(baseUrl: string): string {
  const u = new URL(baseUrl);
  u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
  u.pathname = u.pathname.replace(/\/+$/, '') + '/api/websocket';
  return u.toString();
}

export class HAWebSocket {
  private ws: WebSocket | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private subscriptions = new Map<number, Subscription>(); // keyed by clientSubId
  private nextSubId = 1;
  private connected = false;
  private closing = false;
  private connectPromise: Promise<void> | null = null;
  private readonly backoff = new Backoff({ initialMs: 1000, maxMs: 30000 });
  private listeners = new Set<(connected: boolean) => void>();
  private pipelines = new Map<number, (e: AssistEvent) => void>();

  constructor(private readonly cfg: HAConfig) {}

  onConnectionChange(cb: (connected: boolean) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  isConnected(): boolean {
    return this.connected;
  }

  async connect(): Promise<void> {
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = this.openOnce();
    try {
      await this.connectPromise;
    } finally {
      this.connectPromise = null;
    }
  }

  private openOnce(): Promise<void> {
    return new Promise((resolve, reject) => {
      const url = toWsUrl(this.cfg.baseUrl);
      logger.info('ws connecting', url);
      const ws = new WebSocket(url);
      this.ws = ws;
      ws.binaryType = 'arraybuffer';

      const onOpen = () => {
        // wait for auth_required, then send auth
      };
      const onError = (e: Event) => {
        logger.warn('ws error', e);
        reject(new Error('ws error'));
        ws.close();
      };
      const onClose = () => {
        this.connected = false;
        this.ws = null;
        for (const l of this.listeners) l(false);
        this.failAllPending(new Error('ws closed'));
        if (!this.closing) void this.scheduleReconnect();
      };
      const onMessage = (ev: MessageEvent) => {
        if (typeof ev.data !== 'string') return;
        let msg: any;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.type === 'auth_required') {
          ws.send(JSON.stringify({ type: 'auth', access_token: this.cfg.token }));
        } else if (msg.type === 'auth_invalid') {
          reject(new Error('auth_invalid'));
          ws.close();
        } else if (msg.type === 'auth_ok') {
          this.connected = true;
          this.backoff.reset();
          for (const l of this.listeners) l(true);
          // Re-establish subscriptions
          this.resubscribeAll().catch(err => logger.warn('resubscribe failed', err));
          resolve();
        } else {
          this.handleAuthedMessage(msg);
        }
      };

      ws.addEventListener('open', onOpen);
      ws.addEventListener('error', onError);
      ws.addEventListener('close', onClose);
      ws.addEventListener('message', onMessage);
    });
  }

  private async scheduleReconnect(): Promise<void> {
    if (this.closing) return;
    await this.backoff.wait();
    try {
      await this.connect();
    } catch (err) {
      logger.warn('reconnect failed', err);
    }
  }

  private failAllPending(err: Error): void {
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
  }

  private handleAuthedMessage(msg: any): void {
    const id = msg.id as number | undefined;
    if (id == null) return;

    if (msg.type === 'event') {
      const sub = this.subscriptions.get(this.lookupClientSubByServerId(id) ?? -1);
      if (sub) sub.handler(msg.event as HAEvent);
      const pipeline = this.pipelines.get(id);
      if (pipeline && msg.event) pipeline(msg.event as AssistEvent);
      return;
    }

    if (msg.type === 'result') {
      const p = this.pending.get(id);
      if (p) {
        this.pending.delete(id);
        if (msg.success === false) p.reject(new Error(msg.error?.message ?? 'ha error'));
        else p.resolve(msg.result);
      }
    }
  }

  private lookupClientSubByServerId(serverId: number): number | undefined {
    for (const [clientId, sub] of this.subscriptions) {
      if (sub.serverId === serverId) return clientId;
    }
    return undefined;
  }

  async command<T = unknown>(payload: object): Promise<T> {
    if (!this.connected || !this.ws) await this.connect();
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.ws!.send(JSON.stringify({ id, ...payload }));
    });
  }

  private async resubscribeAll(): Promise<void> {
    for (const [clientId, sub] of this.subscriptions) {
      const id = this.nextId++;
      sub.serverId = id;
      await new Promise<void>((resolve, reject) => {
        this.pending.set(id, { resolve: () => resolve(), reject });
        this.ws!.send(JSON.stringify({ id, type: 'subscribe_events', event_type: sub.type }));
      });
      logger.debug('resubscribed', { clientId, type: sub.type, serverId: id });
    }
  }

  async subscribeEvents(type: string, handler: EventHandler): Promise<() => void> {
    if (!this.connected) await this.connect();
    const clientId = this.nextSubId++;
    const id = this.nextId++;
    this.subscriptions.set(clientId, { type, handler, serverId: id });
    await new Promise<void>((resolve, reject) => {
      this.pending.set(id, { resolve: () => resolve(), reject });
      this.ws!.send(JSON.stringify({ id, type: 'subscribe_events', event_type: type }));
    });
    return () => {
      const sub = this.subscriptions.get(clientId);
      this.subscriptions.delete(clientId);
      if (sub?.serverId != null && this.ws && this.connected) {
        const unsubId = this.nextId++;
        this.ws.send(JSON.stringify({ id: unsubId, type: 'unsubscribe_events', subscription: sub.serverId }));
      }
    };
  }

  async callService(domain: string, service: string, data: object = {}): Promise<void> {
    await this.command({ type: 'call_service', domain, service, service_data: data });
  }

  async getStates(): Promise<unknown[]> {
    return this.command<unknown[]>({ type: 'get_states' });
  }

  runAssistPipeline(opts: AssistRunOpts = {}): AssistRun {
    if (!this.connected || !this.ws) throw new Error('ws not connected');
    const id = this.nextId++;
    const queue: AssistEvent[] = [];
    const waiters: Array<(e: IteratorResult<AssistEvent>) => void> = [];
    let done = false;
    let aborted = false;

    const push = (e: AssistEvent) => {
      if (done) return;
      const w = waiters.shift();
      if (w) w({ value: e, done: false });
      else queue.push(e);
      if (e.type === 'run-end' || e.type === 'error') {
        done = true;
        this.pipelines.delete(id);
        const w2 = waiters.shift();
        if (w2) w2({ value: undefined as unknown as AssistEvent, done: true });
      }
    };
    this.pipelines.set(id, push);

    const events: AsyncIterable<AssistEvent> = {
      [Symbol.asyncIterator]: () => ({
        next: () => new Promise<IteratorResult<AssistEvent>>(resolve => {
          if (queue.length) resolve({ value: queue.shift()!, done: false });
          else if (done) resolve({ value: undefined as unknown as AssistEvent, done: true });
          else waiters.push(resolve);
        }),
      }),
    };

    this.ws.send(JSON.stringify({
      id,
      type: 'assist_pipeline/run',
      start_stage: opts.startStage ?? 'stt',
      end_stage: opts.endStage ?? 'tts',
      input: opts.startStage === 'intent'
        ? { text: '' }
        : { sample_rate: opts.sampleRate ?? 16000 },
      pipeline: opts.pipelineId,
      conversation_id: opts.conversationId ?? null,
    }));

    return {
      sendAudio: (chunk: Uint8Array) => {
        if (aborted || done || !this.ws) return;
        // HA expects: 1-byte handler id (low byte of pipeline id) + audio bytes.
        const frame = new Uint8Array(chunk.length + 1);
        frame[0] = id & 0xff;
        frame.set(chunk, 1);
        this.ws.send(frame);
      },
      endAudio: () => {
        if (aborted || done || !this.ws) return;
        const frame = new Uint8Array(1);
        frame[0] = id & 0xff;
        this.ws.send(frame);
      },
      abort: () => {
        aborted = true;
        done = true;
        this.pipelines.delete(id);
      },
      events,
    };
  }

  close(): void {
    this.closing = true;
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }
}
