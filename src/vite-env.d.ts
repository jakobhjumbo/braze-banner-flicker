/// <reference types="vite/client" />

// In webui, `global.braze` is typed as `any` (declaration.d.ts:121); the Braze
// Web SDK is never imported as an npm dependency — Segment injects it at
// runtime and attaches it to window/global. Mirror that loose typing here.
declare const global: any;
