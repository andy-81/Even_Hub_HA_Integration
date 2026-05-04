type Level = 'debug' | 'info' | 'warn' | 'error';

interface Entry { level: Level; ts: number; msg: string; }

const RING_SIZE = 50;
const ring: Entry[] = [];

function push(level: Level, msg: string, extra?: unknown): void {
  const text = extra === undefined ? msg : `${msg} ${safeStringify(extra)}`;
  ring.push({ level, ts: Date.now(), msg: text });
  if (ring.length > RING_SIZE) ring.shift();
  // eslint-disable-next-line no-console
  console[level === 'debug' ? 'log' : level](`[ha-g2] ${text}`);
}

function safeStringify(v: unknown): string {
  if (v instanceof Error) return v.stack ?? v.message;
  try { return typeof v === 'string' ? v : JSON.stringify(v); } catch { return String(v); }
}

export const logger = {
  debug: (msg: string, extra?: unknown) => push('debug', msg, extra),
  info: (msg: string, extra?: unknown) => push('info', msg, extra),
  warn: (msg: string, extra?: unknown) => push('warn', msg, extra),
  error: (msg: string, extra?: unknown) => push('error', msg, extra),
  recent: (): Entry[] => ring.slice(),
};
