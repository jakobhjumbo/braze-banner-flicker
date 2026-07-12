# Braze Banner Flicker Repro

A minimal standalone Vite + React app that reproduces a suspected bug in the
**Braze Web SDK**: banner content **flickers after being injected**, apparently
whenever the `subscribeToBannersUpdates` callback fires — even though the app
guards against calling `insertBanner` more than once. The goal is to prove the
re-render/re-insert happens **inside the SDK**, not in our `webui` integration,
so we can hand this to Braze support.

See [`RESEARCH.md`](./RESEARCH.md) for the full background.

## What this is

A faithful **1:1 port** of the relevant `webui` code — not a redesign or a new
diagnostic harness. The Braze Web SDK is loaded **via Segment** (the
`"Braze Web Mode (Actions)"` destination), matching production, to rule out
Segment's Actions wrapper as the cause. Ported files:

- `src/analytics/loadSegment.tsx` — Segment init + Braze Actions integration; on
  `.ready()` calls `handleBrazeRequestBannersRefresh("segment")`.
- `src/placement/BrazeBanner/brazeBannerFunctions.ts` — the 500ms / 10-retry
  poll for `global.braze`, then `requestBannersRefresh(positionIds, ...)`.
- `src/App.tsx` — the `AboutPage` subscribe + inject logic for `placement_4`
  (the flickering screen), with every `console.log` kept at the same point.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Drop your real **Segment write key** into `SEGMENT_WRITE_KEY` in
   `src/analytics/loadSegment.tsx` (it ships as `"REPLACE_ME"`). Without a real
   key Segment won't load the Braze SDK, so no banner — and no flicker — can
   appear. You also need a Braze environment with a banner configured for
   `placement_4` that your test user qualifies for.
3. Run the dev server:
   ```bash
   npm run dev
   ```
4. Open the printed URL, open the browser console, and watch the banner. The
   most diagnostic line is **`"subscription callback aboutPage"`** — count how
   many times it logs relative to how many times the banner visibly flickers.
   If the callback fires repeatedly and the DOM node is replaced each time
   despite the insert-once guard, that is the SDK bug.

## Notable choices (per RESEARCH.md Decisions)

- **React 16.14.0** (and `react-dom` 16.14.0) to match webui exactly — faithful
  effect/render timing matters for the flicker. This forces Vite's **classic**
  JSX runtime (`jsxRuntime: "classic"` in `vite.config.ts`) and an explicit
  `import React from "react"` in every JSX file.
- **CSP nonce omitted.** The Braze Actions integration is initialized without a
  `contentSecurityNonce`. If injected content is blocked, revisit.
- `global.braze` is untyped (`any`), matching `declaration.d.ts:121` in webui.
  `global` is aliased to `globalThis` in `vite.config.ts` since Vite targets the
  browser (webui runs under webpack where `global` is defined).

> Prod uses TypeScript 6 / Yarn 4; this standalone repro uses npm and a recent
> TypeScript — neither affects the runtime flicker being reproduced.
