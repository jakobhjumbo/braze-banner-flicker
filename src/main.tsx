import React from "react";
import ReactDOM from "react-dom";

import App from "./App";
import { loadSegment } from "./analytics/loadSegment";

// In webui this is consent-gated and called once the user accepts non-essential
// cookies. In the standalone repro there is no consent gate — kick it off on
// startup (React 16 classic API: ReactDOM.render).
loadSegment();

ReactDOM.render(<App />, document.getElementById("root"));
