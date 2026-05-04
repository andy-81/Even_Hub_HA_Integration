export interface BackoffOpts {
  initialMs?: number;
  maxMs?: number;
  factor?: number;
}

export class Backoff {
  private current: number;
  private readonly max: number;
  private readonly factor: number;
  private readonly initial: number;

  constructor(opts: BackoffOpts = {}) {
    this.initial = opts.initialMs ?? 1000;
    this.max = opts.maxMs ?? 30000;
    this.factor = opts.factor ?? 2;
    this.current = this.initial;
  }

  next(): number {
    const delay = this.current;
    this.current = Math.min(this.current * this.factor, this.max);
    return delay;
  }

  reset(): void {
    this.current = this.initial;
  }

  wait(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, this.next()));
  }
}
