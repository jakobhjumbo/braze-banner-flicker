import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// React 16 has no automatic JSX runtime, so we force the classic runtime
// (and every JSX file does `import React from "react"`). See RESEARCH.md.
export default defineConfig({
  plugins: [react({ jsxRuntime: "classic" })],
  // webui runs under webpack where `global` is defined; Vite targets the
  // browser where it isn't. Segment attaches the Braze SDK to window/global,
  // so alias `global` -> `globalThis` to keep the ported code verbatim.
  define: {
    global: "globalThis",
  },
});
