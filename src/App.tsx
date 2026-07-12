import React, { useState } from "react";

import AboutPage from "./AboutPage";

// Minimal two-"page" app. Segment/Braze loads on the Home page; clicking the
// button navigates to the About page — which only then mounts and runs its
// subscribe + inject logic (mirroring webui, where the About route is reached
// after Braze has already loaded).
const App = () => {
  const [page, setPage] = useState<"home" | "about">("home");

  if (page === "about") {
    return <AboutPage />;
  }

  return (
    <div>
      <h1>Hello world (Home page)</h1>
      <button onClick={() => setPage("about")}>Go to About page</button>
    </div>
  );
};

export default App;
