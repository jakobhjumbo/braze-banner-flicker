import React, { useEffect, useRef } from "react";

// Bare-minimum port of webui src/about/AboutPage.tsx — only the placement_4
// subscribe + inject logic (the flickering behaviour) and the DOM node we
// inject into. Every console.log is kept at the same point as the real page.
//
// This page is navigated to from the Home page (see App.tsx), mirroring webui
// where the About route is reached only after Segment/Braze has loaded. By the
// time it mounts, getBanner() returns the banner, so the container renders on
// the first mount and the subscription callback can inject into it.
const AboutPage = () => {
  const bannerSubscriptionIdRef = useRef<string | undefined>();

  const hasBannerRef = useRef(false);
  console.log("has banner component: " + hasBannerRef.current);

  useEffect(() => {
    if (bannerSubscriptionIdRef.current) {
      console.log("exit use effect because of existing sub ID");

      return;
    }

    console.log("creating subscription aboutPage");
    const subscriptionId = global.braze?.subscribeToBannersUpdates(
      (banners: any) => {
        console.log("subscription callback aboutPage");

        console.log(
          "has banner subscription: " + bannerSubscriptionIdRef.current
        );

        if (hasBannerRef.current) {
          console.log("returning early, has banner");

          return;
        }

        // Get this placement's banner. If it's `null`, the user did not qualify for any banners.
        const globalBanner = global.braze?.getBanner("placement_4");
        if (!globalBanner) {
          return;
        }

        const container = document.getElementById("placement_4");

        console.log("banner: ", globalBanner);

        if (container) {
          console.log("inserting banner!!!");
          global.braze?.insertBanner(globalBanner, container);
          container.style.display = "block";
          hasBannerRef.current = true;
        }
      }
    );

    bannerSubscriptionIdRef.current = subscriptionId;

    return () => {
      global.braze?.removeSubscription(bannerSubscriptionIdRef.current);
      bannerSubscriptionIdRef.current = undefined;
    };
  }, []);

  const banner = global.braze?.getBanner("placement_4");

  console.log("About page rendered");

  return (
    <div id="page_about_index">
      <div>Hello world (About page)</div>
      {banner && (
        <div id="placement_4" style={{ width: "100%", display: "none" }} />
      )}
    </div>
  );
};

export default AboutPage;
