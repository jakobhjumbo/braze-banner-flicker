import { AnalyticsBrowser } from "@segment/analytics-next";

import { handleBrazeRequestBannersRefresh } from "../placement/BrazeBanner/brazeBannerFunctions";

// ---------------------------------------------------------------------------
// Drop your real Segment write key here to run the repro, then remove it again
// before committing. With "REPLACE_ME" Segment will not load the Braze Web SDK,
// so no banner (and no flicker) can appear.
// ---------------------------------------------------------------------------
const SEGMENT_WRITE_KEY = "REPLACE_ME";

// Module-level instance (lazy/delayed loading), mirroring webui.
export const segment = new AnalyticsBrowser();

export const loadSegment = () => {
  console.log("load segment was called");

  if (segment.instance?.initialized) {
	console.log("load segment exited early because it was already initialised");
	return;
  }

  segment.load(
    { writeKey: SEGMENT_WRITE_KEY },
    {
      integrations: {
        // Match production: Segment dynamically loads the Braze Web SDK via the
        // Actions destination. The CSP nonce is intentionally omitted here
        // (see RESEARCH.md Decisions).
        "Braze Web Mode (Actions)": {},
      },
    }
  );

  segment.ready(() => {
    handleBrazeRequestBannersRefresh("segment");
  });
};
