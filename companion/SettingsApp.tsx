import { useEffect, useState } from 'react';
import { configStore } from '../src/config/configStore';
import { HARestClient, HARestError } from '../src/ha/restClient';
import type { HAConfig } from '../src/config/types';
import { EntityPicker } from './EntityPicker';

type Status =
  | { kind: 'idle' }
  | { kind: 'testing' }
  | { kind: 'ok'; locationName: string; version: string }
  | { kind: 'error'; message: string };

export function SettingsApp() {
  const initial = configStore.load().ha;
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? '');
  const [token, setToken] = useState(initial?.token ?? '');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  useEffect(() => {
    const off = configStore.subscribe(cfg => {
      if (cfg.ha?.baseUrl) setBaseUrl(cfg.ha.baseUrl);
      if (cfg.ha?.token) setToken(cfg.ha.token);
    });
    return () => { off(); };
  }, []);

  const trimmedUrl = baseUrl.trim().replace(/\/+$/, '');
  const canSave = trimmedUrl.startsWith('http') && token.trim().length > 0;

  async function testConnection() {
    if (!canSave) return;
    setStatus({ kind: 'testing' });
    const cfg: HAConfig = { baseUrl: trimmedUrl, token: token.trim() };
    try {
      const info = await new HARestClient(cfg).ping();
      setStatus({ kind: 'ok', locationName: info.location_name, version: info.version });
    } catch (err) {
      const message = err instanceof HARestError
        ? `HTTP ${err.status}: ${err.message}`
        : err instanceof Error ? err.message : 'unknown error';
      setStatus({ kind: 'error', message });
    }
  }

  function save() {
    if (!canSave) return;
    configStore.setHA({ baseUrl: trimmedUrl, token: token.trim(), verifiedAt: status.kind === 'ok' ? Date.now() : undefined });
  }

  function clearAll() {
    configStore.clear();
    setBaseUrl('');
    setToken('');
    setStatus({ kind: 'idle' });
  }

  return (
    <div style={S.page}>
      <h1 style={S.h1}>Home Assistant on G2</h1>
      <p style={S.p}>
        Enter your Home Assistant URL and a long-lived access token. Use your Nabu Casa cloud URL
        (<code>https://&lt;name&gt;.ui.nabu.casa</code>) for remote access. Create a token in HA under
        your profile → Security → Long-lived access tokens.
      </p>

      <label style={S.label}>
        HA URL
        <input
          style={S.input}
          type="url"
          placeholder="https://yourname.ui.nabu.casa"
          value={baseUrl}
          onChange={e => setBaseUrl(e.target.value)}
        />
      </label>

      <label style={S.label}>
        Access token
        <input
          style={S.input}
          type="password"
          placeholder="eyJ0eXAiOiJKV1Qi…"
          value={token}
          onChange={e => setToken(e.target.value)}
        />
      </label>

      <div style={S.row}>
        <button style={S.button} onClick={testConnection} disabled={!canSave || status.kind === 'testing'}>
          Test connection
        </button>
        <button style={S.button} onClick={save} disabled={!canSave}>
          Save
        </button>
        <button style={S.buttonSubtle} onClick={clearAll}>Clear</button>
      </div>

      <StatusLine status={status} />

      <hr style={S.hr} />
      <EntityPicker />
    </div>
  );
}

function StatusLine({ status }: { status: Status }) {
  if (status.kind === 'idle') return null;
  if (status.kind === 'testing') return <p style={S.p}>Testing…</p>;
  if (status.kind === 'ok')
    return <p style={{ ...S.p, color: '#0a7' }}>Connected to {status.locationName} (HA {status.version}).</p>;
  return <p style={{ ...S.p, color: '#c00' }}>Failed: {status.message}</p>;
}

const S = {
  page: { fontFamily: 'system-ui, sans-serif', maxWidth: 520, margin: '0 auto', padding: 16 } as const,
  h1: { fontSize: 22, marginBottom: 8 } as const,
  p: { fontSize: 14, lineHeight: 1.4, color: '#333' } as const,
  label: { display: 'block', marginTop: 12, fontSize: 13, color: '#444' } as const,
  input: { display: 'block', width: '100%', boxSizing: 'border-box', padding: 8, marginTop: 4, fontSize: 14 } as const,
  row: { display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' } as const,
  button: { padding: '8px 14px', fontSize: 14, cursor: 'pointer' } as const,
  buttonSubtle: { padding: '8px 14px', fontSize: 14, cursor: 'pointer', background: '#eee', border: '1px solid #ccc' } as const,
  hr: { margin: '20px 0', border: 0, borderTop: '1px solid #eee' } as const,
};
