# RESEARCH — Braze Banner Flicker Reproduction

## Purpose

Build a **minimal standalone React app** that reproduces a suspected bug in the
Braze Web SDK, so we can prove the issue is in the SDK (not in our `webui`
integration) and hand it to Braze support.

### The bug (symptom to reproduce)

> **Banner content flickers *after* being injected.** The flicker appears to
> occur whenever the `subscribeToBannersUpdates` subscription callback runs.

The suspicion is that the SDK re-renders / re-inserts / replaces the injected
banner DOM on every banner update event — even when the consuming app guards
against calling `insertBanner` more than once — causing a visible flicker.

### Init path to use

**Match production:** initialize the Braze Web SDK **via Segment**
(`@segment/analytics-next` with the `"Braze Web Mode (Actions)"` destination),
NOT by importing `@braze/web-sdk` directly. Segment dynamically loads the Braze
Web SDK and attaches it to `window.braze` / `global.braze`. Reproducing through
Segment is important because we must rule out Segment's Actions wrapper as the
cause.

---

## How it works in `webui` today (production flow)

The whole feature is a POC on commit `9521c0aff FIELD-1 Braze Banner POC`.
`global.braze` is typed as `any` (see `declaration.d.ts:121`) — the SDK is never
imported as an npm dependency; Segment injects it at runtime.

### 1. Segment loads Braze — `src/analytics/loadSegment.tsx`

- A module-level `segment = new AnalyticsBrowser()` (lazy/delayed loading).
- `loadSegment(middlewares, contentSecurityNonce)`:
  - Guards on `segment.instance?.initialized`.
  - Calls
    `segment.load({ writeKey }, { integrations: { "Braze Web Mode (Actions)": { contentSecurityNonce } } })`.
  - `.ready(() => { handleBrazeRequestContentCardsRefresh(); handleBrazeRequestBannersRefresh("segment"); })`
- Called (not in a `useEffect`, intentionally) from
  `src/analytics/analyticsProvider.tsx:99` once the user has consented to
  non-essential cookies.

### 2. Requesting a banner refresh — `src/placement/BrazeBanner/brazeBannerFunctions.ts`

```ts
const positionIds = ["placement_1", "placement_2", "placement_3", "placement_4", "placement_5"];

export const handleBrazeRequestBannersRefresh = (source: string) => {
  // polls every 500ms up to 10 times waiting for global.braze to exist, then:
  global.braze?.requestBannersRefresh(
    positionIds,
    () => console.log("refresh success!"),
    () => console.log("refresh error!")
  );
  // clears the interval after the first successful call
};
```

### 3. Subscribing + injecting — `src/about/AboutPage.tsx` (the flickering screen)

Relevant logic (heavily console.logged during debugging; `placement_4`):

```ts
const bannerSubscriptionIdRef = useRef<string | undefined>();
const hasBannerRef = useRef(false);

useEffect(() => {
  if (bannerSubscriptionIdRef.current) return;             // guard: subscribe once

  const subscriptionId = global.braze?.subscribeToBannersUpdates(banners => {
    if (hasBannerRef.current) return;                      // guard: insert once

    const globalBanner = global.braze?.getBanner("placement_4");
    if (!globalBanner) return;

    const container = document.getElementById("placement_4");
    if (container) {
      global.braze?.insertBanner(globalBanner, container); // <-- injection point
      container.style.display = "block";
      hasBannerRef.current = true;
    }
  });

  bannerSubscriptionIdRef.current = subscriptionId;

  return () => {
    global.braze?.removeSubscription(bannerSubscriptionIdRef.current);
    bannerSubscriptionIdRef.current = undefined;
  };
}, []);

// container is only rendered when a banner already exists:
const banner = global.braze?.getBanner("placement_4");
// ...
{banner && <div id="placement_4" style={{ width: "100%", display: "none" }} />}
```

> NOTE: The `hasBannerRef` guard means *our* code calls `insertBanner` at most
> once. If flicker still occurs on subsequent subscription callbacks, the
> re-render is happening **inside the SDK**, which is the hypothesis to prove.

### Console logs to reuse verbatim in the repro

These are the exact `console.log` statements from the current investigation.
**Carry them into the minimal app at the same points** so the repro's console
output lines up with what we see in `webui`. They are the instrumentation used
to observe callback ordering / firing counts around the flicker.

From `src/placement/BrazeBanner/brazeBannerFunctions.ts`
(`handleBrazeRequestBannersRefresh`):

```ts
console.log("refresh from " + source);   // start of refresh
console.log("refresh success!");          // requestBannersRefresh success cb
console.log("refresh error!");            // requestBannersRefresh error cb
```

From `src/about/AboutPage.tsx` (the flickering page — primary instrumentation):

```ts
// on every render:
console.log("has banner component: " + hasBannerRef.current);
console.log("About page rendered");

// inside the subscribe useEffect:
console.log("exit use effect because of existing sub ID");   // subscribe-once guard hit
console.log("creating subscription aboutPage");              // before subscribeToBannersUpdates

// inside the subscription callback:
console.log("subscription callback aboutPage");              // callback fired  <-- flicker correlates here
console.log("has banner subscription: " + bannerSubscriptionIdRef.current);
console.log("returning early, has banner");                  // insert-once guard hit
console.log("banner: ", globalBanner);                       // the banner object from getBanner
console.log("inserting banner!!!");                          // just before insertBanner
```

From `src/placement/BrazeBanner/BrazeBanner.tsx` (reusable variant — same idea,
parameterized by `positionId`):

```ts
console.log("subscription call back occurred");
console.log("banner already inserted");                      // insert-once guard hit
console.log("no banner");                                    // getBanner returned falsy
console.log("no container");                                 // document.getElementById miss
console.log("inserting banner. position ID: " + positionId);
```

> The most diagnostic line is **`"subscription callback aboutPage"`** — count
> how many times it logs relative to how many times the banner visibly
> flickers. If the callback fires repeatedly (and the DOM node is
> replaced/re-rendered by the SDK each time despite the insert-once guard), that
> is the SDK bug.

### 4. Reusable component variant — `src/placement/BrazeBanner/BrazeBanner.tsx`

Same pattern parameterized by `positionId`, with `bannerInsertedRef` guard.
(The `.spec.tsx` references a `useBrazeBanner` hook / `brazeBannerHooks` that
does not exist in the committed source — the spec is stale/aspirational; ignore
it for the repro.)

---

## Braze Web SDK API surface used (what the repro must exercise)

`global.braze` is `any`. The methods relied on:

| Method | Signature (as used) | Purpose |
|---|---|---|
| `requestBannersRefresh` | `(placementIds: string[], onSuccess: () => void, onError: () => void)` | Fetch banners for placements upfront |
| `subscribeToBannersUpdates` | `(callback: (banners) => void) => string` (subscription id) | Fire callback on every banner update |
| `getBanner` | `(placementId: string) => Banner \| null` | Get the banner for a placement (`null` = user didn't qualify). A control banner has `isControl: true` |
| `insertBanner` | `(banner: Banner, container: HTMLElement) => void` | Inject banner content into a DOM node |
| `removeSubscription` | `(subscriptionId: string) => void` | Tear down the subscription |

Placement id under test: **`placement_4`**.

---

## Versions / environment

- `@segment/analytics-next`: **1.84.0** (Segment loads Braze Web SDK version per
  the Actions destination config — confirm the exact Braze SDK version at
  runtime via `braze` in the console / whatever the Actions plugin loads).
- React / React DOM: **16.14.0** (prod). A repro app may use a newer React if
  simpler — but React 16 more faithfully matches prod effect/render timing; note
  the choice in the repro README.
- TypeScript: 6.0.3. Node + Yarn 4.
- CSP: prod passes a `contentSecurityNonce` into the Braze Actions integration.
  The repro can likely omit CSP; if injected content is blocked, revisit.

---

## Reproduction plan (for the implementation agent)

**Goal: faithfully recreate the exact code the user already has in `webui`, in a
minimal standalone Vite app, and show the flicker occurs there too.** This is a
1:1 port, NOT a redesign or a new diagnostic harness. Do not add tooling the
current code doesn't have (no `MutationObserver`, no extra experiments, no new
abstractions). The only differences from prod should be the ones forced by
running standalone (Vite scaffolding, a placeholder write key, no consent gate,
no CSP nonce).

Build:

1. Minimal Vite React app (React + react-dom **16.14.0**, classic JSX runtime —
   see Decisions).
2. Add `@segment/analytics-next` (**1.84.0**). Port `loadSegment.tsx` as-is:
   initialize with the placeholder `SEGMENT_WRITE_KEY` and the
   `"Braze Web Mode (Actions)"` integration (omit the CSP nonce). On `.ready()`,
   call `handleBrazeRequestBannersRefresh("segment")`.
3. Port `brazeBannerFunctions.ts` verbatim — the 500ms/10-retry poll and the
   `requestBannersRefresh(positionIds, onSuccess, onError)` call, including its
   console logs.
4. Port the `AboutPage.tsx` banner logic verbatim into the app's single page:
   the `bannerSubscriptionIdRef` / `hasBannerRef` refs, the subscribe
   `useEffect`, the callback that does `getBanner("placement_4")` →
   `insertBanner` → `display: block`, the cleanup that calls
   `removeSubscription`, and the `{banner && <div id="placement_4" ... />}`
   render. Keep every console log at the same point (see the console-logs
   section above).
5. Run it, load the page, and observe the banner flicker in the browser while
   the `"subscription callback aboutPage"` logs fire.

Deliverable: a runnable Vite repro that mirrors the current code and visibly
reproduces the flicker — something we can hand to Braze support as proof the
issue is in their SDK.

---

## Decisions (confirmed by product owner)

1. **Credentials:** A Segment write key exists. In the repro, leave a clearly
   marked **placeholder constant** the user can drop the key into / remove
   (e.g. `const SEGMENT_WRITE_KEY = "REPLACE_ME";`). Do not hardcode a real key.
2. **React version:** Use **16.14.0** (and `react-dom` 16.14.0) to match the web
   app exactly — faithful effect/render timing matters for the flicker repro.
3. **Build tool:** **Vite standalone.** Fresh, isolated app (not this repo's
   webpack setup). Note: Vite + React 16 needs the classic JSX runtime — set
   `jsxRuntime: 'classic'` in `@vitejs/plugin-react` (React 16 has no automatic
   runtime) and `import React from "react"` in every JSX file.
4. **CSP nonce:** Omit it. Initialize the Braze Actions integration without a
   `contentSecurityNonce`.

---

## Key files (source of truth)

- `src/analytics/loadSegment.tsx` — Segment init + Braze Actions integration + `.ready()` hooks
- `src/analytics/analyticsProvider.tsx` — where `loadSegment` is invoked (consent-gated)
- `src/placement/BrazeBanner/brazeBannerFunctions.ts` — `handleBrazeRequestBannersRefresh` (polling + refresh)
- `src/about/AboutPage.tsx` — subscribe + inject for `placement_4` (the flickering page)
- `src/placement/BrazeBanner/BrazeBanner.tsx` — reusable subscribe+inject component
- `declaration.d.ts:121` — `global.braze: any`
