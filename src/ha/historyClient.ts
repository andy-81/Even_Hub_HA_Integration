import type { HARestClient } from './restClient';

export interface ThinPoint { t: number; v: number; }

export async function loadThinnedHistory(
  rest: HARestClient,
  entityId: string,
  windowMs: number,
  buckets: number,
): Promise<ThinPoint[]> {
  const since = Date.now() - windowMs;
  const raw = await rest.getHistory(entityId, since);
  const numeric: ThinPoint[] = [];
  for (const p of raw) {
    const v = Number(p.state);
    if (!Number.isFinite(v)) continue;
    numeric.push({ t: Date.parse(p.last_changed), v });
  }
  if (numeric.length <= buckets) return numeric;

  const start = numeric[0].t;
  const end = numeric[numeric.length - 1].t;
  const step = (end - start) / buckets || 1;
  const out: ThinPoint[] = [];
  let i = 0;
  for (let b = 0; b < buckets; b++) {
    const bucketEnd = start + step * (b + 1);
    let sum = 0;
    let count = 0;
    let lastT = start + step * b;
    while (i < numeric.length && numeric[i].t <= bucketEnd) {
      sum += numeric[i].v;
      count++;
      lastT = numeric[i].t;
      i++;
    }
    if (count) out.push({ t: lastT, v: sum / count });
  }
  return out;
}

export function sparkline(points: { v: number }[], width: number): string {
  if (points.length === 0) return '';
  const blocks = '▁▂▃▄▅▆▇█';
  const slice = points.slice(-width);
  let min = Infinity;
  let max = -Infinity;
  for (const p of slice) { if (p.v < min) min = p.v; if (p.v > max) max = p.v; }
  const span = max - min || 1;
  return slice.map(p => {
    const idx = Math.min(blocks.length - 1, Math.floor(((p.v - min) / span) * (blocks.length - 1)));
    return blocks[idx];
  }).join('');
}
