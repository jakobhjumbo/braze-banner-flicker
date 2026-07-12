const positionIds = [
  "placement_1",
  "placement_2",
  "placement_3",
  "placement_4",
  "placement_5",
];

// Polls every 500ms up to 10 times waiting for global.braze to exist, then
// calls requestBannersRefresh once and clears the interval. Ported verbatim
// from webui (src/placement/BrazeBanner/brazeBannerFunctions.ts).
export const handleBrazeRequestBannersRefresh = (source: string) => {
  console.log("refresh from " + source);

  let attempts = 0;
  const interval = setInterval(() => {
    attempts++;

    if (global.braze) {
      global.braze.requestBannersRefresh(
        positionIds,
        () => console.log("refresh success!"),
        () => console.log("refresh error!")
      );
      clearInterval(interval);
    } else if (attempts >= 10) {
      clearInterval(interval);
    }
  }, 500);
};
