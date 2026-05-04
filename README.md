# Home Assistant on G2 (Even Hub app)

Connects your **Even Realities G2** glasses (and **R1** ring) to your **Home Assistant** instance — display entity states and a sensor chart on the HUD, see HA notifications as toasts, and talk to HA Assist with the press of the ring.

This is a third-party Even Hub app. It runs in the companion phone WebView and renders to the glasses through the [`@evenrealities/even_hub_sdk`](https://www.npmjs.com/package/@evenrealities/even_hub_sdk). It calls **your own** Home Assistant instance — typically your Nabu Casa cloud URL (`https://<name>.ui.nabu.casa`) — using a long-lived access token you create yourself. Nothing is proxied through any third-party service.

## Features (v1)

- **Dashboard** — up to 10 entity states on the HUD, updated in real time over the HA WebSocket API.
- **Chart** — a 6-hour sparkline of one numeric sensor of your choice.
- **Notifications** — `persistent_notification` and `notify.*` calls appear as auto-dismissing HUD toasts.
- **Voice** — long-press the R1 ring (or touchbar), speak a command, and HA Assist runs the full STT → intent → TTS pipeline.

## Requirements

- A Home Assistant instance reachable from your phone — Nabu Casa cloud is the easiest option.
- A long-lived access token: in HA, open your profile → **Security** → **Long-lived access tokens** → **Create token**.
- Even Realities G2 glasses + the Even Hub companion phone app.
- Node.js 20+ to build and pack the app.

## Build and sideload

```bash
npm install
npm run typecheck  # strict TS check
npm run build      # produces dist/
```

To pack the build into an `.ehpk` and sideload it onto your G2, install the official Even Hub CLI per the [Even Hub developer docs](https://hub.evenrealities.com/docs/) and run its `pack` and `simulate` commands against this project's `dist/` directory. The CLI name and exact invocation are intentionally not pinned here so the project keeps building even as that tooling evolves.

## First-run configuration

1. Sideload the `.ehpk` to your G2 via the Even Hub app.
2. Open the **Home Assistant** app from the Even Hub launcher. The HUD will show *"Not configured yet"*.
3. On your phone, open this app's **settings** screen.
4. Paste your HA URL (e.g. `https://yourname.ui.nabu.casa`) and access token, then **Test connection**. On success, **Save**.
5. Press **Load entities** in the dashboard section, pick up to 10 entities, optionally pick one numeric entity for the chart, and **Save dashboard**.
6. The HUD will switch from *"Connecting…"* to your dashboard within a few seconds.

## Controls (R1 ring + touchbar)

The Even Hub bridge exposes four user-input events; this app maps them as follows.

| Gesture        | Action on dashboard          | Action on chart / voice      |
|----------------|-------------------------------|-------------------------------|
| Single tap     | Open chart (if configured)    | Back to dashboard / stop voice |
| Double tap     | Start voice command (HA Assist) | Back to dashboard / stop voice |
| Scroll up      | Previous page                 | Back to dashboard / stop voice |
| Scroll down    | Next page                     | Back to dashboard / stop voice |

## How it talks to HA

- **REST** `GET /api/config` and `GET /api/states` (token verify and entity discovery), `GET /api/history/period/...` for chart data.
- **WebSocket** `wss://<host>/api/websocket` — single connection, authenticated with the long-lived token. Used for `subscribe_events` (state changes + notifications), `call_service`, and `assist_pipeline/run` (voice).
- Audio comes from the bridge as 16 kHz s16le PCM and is streamed straight into the Assist pipeline. No third-party STT or TTS service is involved.

## Project layout

```
src/
  main.ts                  bridge boot
  app.ts                   state machine + page wiring
  config/                  HAConfig + DashboardConfig persisted to localStorage
  ha/                      REST + WebSocket clients, history thinning
  voice/                   audioBridge → assist_pipeline/run → tts
  dashboard/               entity list + sparkline chart
  notifications/           toast page + HA event subscriptions
  input/                   navStack + R1 gesture router
  hud/                     SDK page builders + theme
  util/                    logger + reconnect backoff
companion/                 React settings + entity picker (phone WebView)
```

## Privacy

Your HA URL and access token are stored only in the app's `localStorage`. They are sent as the `Authorization: Bearer …` header on requests to **your** Home Assistant URL only. There is no analytics, telemetry, or third-party backend in this app.

## Status

v0.1 — works against a stock Home Assistant + Nabu Casa setup. The R1 ring gesture protocol and the bridge audio frame format are reverse-engineered from public sources; if your hardware behaves differently, please open an issue.

## License

MIT (or your preferred OSS license — set in `package.json` before publishing).
