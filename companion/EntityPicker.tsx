import { useEffect, useMemo, useState } from 'react';
import { configStore } from '../src/config/configStore';
import { HARestClient } from '../src/ha/restClient';
import type { EntityRef } from '../src/config/types';
import type { HAEntityState } from '../src/ha/types';

const MAX_DASHBOARD_ENTITIES = 10;

export function EntityPicker() {
  const cfg = configStore.get();
  const [entities, setEntities] = useState<HAEntityState[]>([]);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string[]>(cfg.dashboard.entities.map(e => e.entityId));
  const [chartEntity, setChartEntity] = useState<string | undefined>(cfg.dashboard.chartEntity);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const off = configStore.subscribe(c => {
      setSelected(c.dashboard.entities.map(e => e.entityId));
      setChartEntity(c.dashboard.chartEntity);
    });
    return () => { off(); };
  }, []);

  async function loadEntities() {
    const ha = configStore.get().ha;
    if (!ha) { setError('Configure HA URL + token first.'); return; }
    setLoading(true);
    setError(null);
    try {
      const list = await new HARestClient(ha).listStates();
      list.sort((a, b) => a.entity_id.localeCompare(b.entity_id));
      setEntities(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entities.slice(0, 200);
    return entities.filter(e =>
      e.entity_id.toLowerCase().includes(q) ||
      (e.attributes.friendly_name?.toLowerCase().includes(q) ?? false),
    ).slice(0, 200);
  }, [entities, filter]);

  function toggle(entityId: string) {
    setSelected(prev => {
      if (prev.includes(entityId)) return prev.filter(id => id !== entityId);
      if (prev.length >= MAX_DASHBOARD_ENTITIES) return prev;
      return [...prev, entityId];
    });
  }

  function save() {
    const refs: EntityRef[] = selected.map(id => {
      const e = entities.find(x => x.entity_id === id);
      return {
        entityId: id,
        label: e?.attributes.friendly_name,
        unit: e?.attributes.unit_of_measurement,
      };
    });
    configStore.setDashboard({ entities: refs, chartEntity });
  }

  return (
    <div>
      <h2 style={{ fontSize: 18 }}>Dashboard entities</h2>
      <p style={{ fontSize: 13, color: '#555' }}>
        Pick up to {MAX_DASHBOARD_ENTITIES} entities to show on the glasses HUD.
      </p>

      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button onClick={loadEntities} disabled={loading} style={{ padding: '6px 12px' }}>
          {loading ? 'Loading…' : entities.length ? 'Reload' : 'Load entities'}
        </button>
        <input
          placeholder="filter…"
          value={filter}
          onChange={e => setFilter(e.target.value)}
          style={{ flex: 1, padding: 6, fontSize: 14 }}
        />
      </div>

      {error && <p style={{ color: '#c00', fontSize: 13 }}>{error}</p>}

      <div style={{ maxHeight: 320, overflow: 'auto', border: '1px solid #ddd', padding: 6 }}>
        {filtered.map(e => {
          const checked = selected.includes(e.entity_id);
          const isChart = chartEntity === e.entity_id;
          return (
            <div key={e.entity_id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 4 }}>
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(e.entity_id)}
                disabled={!checked && selected.length >= MAX_DASHBOARD_ENTITIES}
              />
              <span style={{ flex: 1, fontSize: 13 }}>
                <strong>{e.attributes.friendly_name ?? e.entity_id}</strong>
                <span style={{ color: '#888' }}> — {e.entity_id} = {e.state}</span>
              </span>
              <label style={{ fontSize: 12, color: '#555' }}>
                <input
                  type="radio"
                  name="chartEntity"
                  checked={isChart}
                  onChange={() => setChartEntity(e.entity_id)}
                /> chart
              </label>
            </div>
          );
        })}
        {filtered.length === 0 && !loading && (
          <p style={{ fontSize: 13, color: '#888' }}>No entities loaded yet.</p>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button onClick={save} style={{ padding: '6px 12px' }}>Save dashboard</button>
        <button onClick={() => setChartEntity(undefined)} style={{ padding: '6px 12px' }}>
          Clear chart
        </button>
      </div>
    </div>
  );
}
