import type { EvenAppBridge } from '../sdk';
import { showText } from '../hud/pageBuilders';
import { loadThinnedHistory, sparkline, type ThinPoint } from '../ha/historyClient';
import type { HARestClient } from '../ha/restClient';
import type { EntityRef } from '../config/types';

const CHART_BUCKETS = 48;
const WINDOW_MS = 6 * 60 * 60 * 1000; // 6h

export async function renderChart(
  bridge: EvenAppBridge,
  rest: HARestClient,
  ref: EntityRef,
): Promise<void> {
  showText(bridge, { title: ref.label ?? ref.entityId, lines: ['Loading history…'] });
  let points: ThinPoint[] = [];
  try {
    points = await loadThinnedHistory(rest, ref.entityId, WINDOW_MS, CHART_BUCKETS);
  } catch (err) {
    showText(bridge, {
      title: ref.label ?? ref.entityId,
      lines: ['History unavailable.', err instanceof Error ? err.message : String(err)],
    });
    return;
  }
  if (points.length === 0) {
    showText(bridge, {
      title: ref.label ?? ref.entityId,
      lines: ['No numeric history in last 6h.'],
    });
    return;
  }
  const last = points[points.length - 1].v;
  const min = points.reduce((m, p) => Math.min(m, p.v), Infinity);
  const max = points.reduce((m, p) => Math.max(m, p.v), -Infinity);
  const unit = ref.unit ?? '';
  const spark = sparkline(points, CHART_BUCKETS);
  showText(bridge, {
    title: ref.label ?? ref.entityId,
    lines: [
      `now ${last.toFixed(1)}${unit}`,
      `min ${min.toFixed(1)}${unit}  max ${max.toFixed(1)}${unit}`,
      '',
      spark,
      '',
      'last 6 hours',
    ],
  });
}
