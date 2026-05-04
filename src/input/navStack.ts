import { PageId } from '../hud/pages';

export type NavAction = 'next' | 'prev' | 'select' | 'back' | 'home' | 'voice';

export interface PageHandler {
  id: PageId;
  enter?(): void | Promise<void>;
  leave?(): void | Promise<void>;
  onAction?(action: NavAction): void | Promise<void>;
}

export class NavStack {
  private stack: PageHandler[] = [];
  private home?: PageHandler;

  setHome(p: PageHandler): void {
    this.home = p;
    if (this.stack.length === 0) {
      this.stack.push(p);
      void p.enter?.();
    }
  }

  current(): PageHandler | undefined {
    return this.stack[this.stack.length - 1];
  }

  async push(p: PageHandler): Promise<void> {
    await this.current()?.leave?.();
    this.stack.push(p);
    await p.enter?.();
  }

  async replace(p: PageHandler): Promise<void> {
    await this.current()?.leave?.();
    this.stack.pop();
    this.stack.push(p);
    await p.enter?.();
  }

  async pop(): Promise<void> {
    if (this.stack.length <= 1) return this.goHome();
    await this.current()?.leave?.();
    this.stack.pop();
    await this.current()?.enter?.();
  }

  async goHome(): Promise<void> {
    if (!this.home) return;
    while (this.stack.length > 1) {
      await this.current()?.leave?.();
      this.stack.pop();
    }
    if (this.stack[0] !== this.home) {
      await this.stack[0]?.leave?.();
      this.stack[0] = this.home;
    }
    await this.home.enter?.();
  }

  dispatch(action: NavAction): void {
    void this.current()?.onAction?.(action);
  }
}
