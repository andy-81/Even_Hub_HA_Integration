import type { EvenAppBridge } from '../sdk';
import type { HAWebSocket } from '../ha/wsClient';
import type { HAConfig } from '../config/types';
import type { AssistEvent } from '../ha/types';
import { captureAudio } from './audioBridge';
import { showText } from '../hud/pageBuilders';
import { logger } from '../util/logger';

export interface VoiceResult {
  transcript?: string;
  response?: string;
}

export class VoicePipeline {
  private running = false;

  constructor(
    private readonly bridge: EvenAppBridge,
    private readonly ws: HAWebSocket,
    private readonly _cfg: HAConfig,
  ) {
    void this._cfg; // reserved for future TTS playback once SDK exposes audio out
  }

  isRunning(): boolean { return this.running; }

  async run(): Promise<VoiceResult> {
    if (this.running) return {};
    this.running = true;
    showText(this.bridge, { title: 'Voice', lines: ['Listening…'] });

    const result: VoiceResult = {};
    const audio = await captureAudio(this.bridge);
    let run;
    try {
      run = this.ws.runAssistPipeline({ startStage: 'stt', endStage: 'tts', sampleRate: 16000 });
    } catch (err) {
      await audio.stop();
      this.running = false;
      logger.warn('failed to start assist pipeline', err);
      showText(this.bridge, { title: 'Voice', lines: ['Voice unavailable.', 'Check HA connection.'] });
      return result;
    }

    const pump = (async () => {
      for await (const chunk of audio.chunks) {
        if (!this.running) break;
        run.sendAudio(chunk);
      }
      run.endAudio();
    })();

    try {
      for await (const ev of run.events) {
        this.handleEvent(ev, result);
      }
    } catch (err) {
      logger.warn('assist pipeline failed', err);
      showText(this.bridge, {
        title: 'Voice',
        lines: ['Voice failed.', err instanceof Error ? err.message : String(err)],
      });
    } finally {
      await audio.stop();
      this.running = false;
      await pump.catch(() => {});
    }

    if (result.response || result.transcript) {
      showText(this.bridge, {
        title: 'Voice',
        lines: [
          'You: ' + (result.transcript ?? ''),
          '',
          'HA: ' + (result.response ?? '(no reply)'),
        ],
      });
    }
    return result;
  }

  stop(): void {
    this.running = false;
  }

  private handleEvent(ev: AssistEvent, result: VoiceResult): void {
    switch (ev.type) {
      case 'stt-end':
        result.transcript = ev.data?.stt_output?.text;
        showText(this.bridge, { title: 'Voice', lines: ['Heard:', result.transcript ?? ''] });
        return;
      case 'intent-end':
        result.response = ev.data?.intent_output?.response?.speech?.plain?.speech;
        return;
      case 'error':
        logger.warn('assist error', ev.data);
        showText(this.bridge, {
          title: 'Voice',
          lines: ['Error', ev.data?.message ?? ev.data?.code ?? ''],
        });
        return;
      default:
        return;
    }
  }
}
