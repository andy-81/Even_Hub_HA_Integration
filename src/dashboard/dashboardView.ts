import type { EvenAppBridge } from '../sdk';
import { showList } from '../hud/pageBuilders';
import type { EntityRef } from '../config/types';
import type { HAEntityState } from '../ha/types';

function format(state: HAEntityState | undefined, ref: EntityRef): { primary: string; secondary?: string } {
  const label = (ref.label || state?.attributes.friendly_name || ref.entityId).slice(0, 22);
  if (!state) return { primary: label, secondary: '—' };
  const unit = ref.unit ?? state.attributes.unit_of_measurement ?? '';
  const value = `${state.state}${unit ? ' ' + unit : ''}`;
  return { primary: label, secondary: value };
}

export function renderDashboard(
  bridge: EvenAppBridge,
  refs: EntityRef[],
  states: Map<string, HAEntityState>,
): void {
  if (refs.length === 0) {
    showList(bridge, {
      title: 'Dashboard',
      items: [{ primary: 'No entities chosen.' }, { primary: 'Open companion app.' }],
    });
    return;
  }
  const items = refs.map(ref => format(states.get(ref.entityId), ref));
  showList(bridge, { title: 'Dashboard', items });
}
