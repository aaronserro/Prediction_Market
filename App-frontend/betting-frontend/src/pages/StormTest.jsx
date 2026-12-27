// /storm-test: the Pryzm storm video (glass "PRYZM" lit by lightning, built into
// the footage), canvas rain, and three market cards in dark theme. With reduced
// motion on, it shows a still frame and no rain.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { MarketCard } from "../components/ui.jsx";
import RainCanvas from "../components/RainCanvas.jsx";
import { FIXTURE_MARKETS, FIXTURE_PRICES, FIXTURE_TRADES } from "../fixtures/markets.js";
import { summarize } from "../lib/markets.js";

// pryzm-storm-desktop.mp4 with its last 0.75s crossfaded into the start, so the loop has no visible seam.
const VIDEO = "/storm/pryzm-storm-desktop-loop.mp4";
const POSTER = "/storm/pryzm-storm-desktop-poster.jpg"; // first frame of the loop
const STILL = "/storm/pryzm-storm-desktop-still.jpg"; // a frame with the title lit, for reduced motion
const MARKET_IDS = ["stanley-cup-2027", "raptors-playoffs", "leafs-atlantic"];

// The title is baked into the footage: it spans 57% of the frame's width and its
// centre sits 39.6% down. These rules keep the whole word on screen and clear of the cards.
//  - Wide screens (1440px+): the cards take the right 364px. The video is widened by
//    that much to the left, so the word centres in the open space beside them.
//  - Other landscape screens: full-screen video; the cards sit below the first screen.
//  - Portrait: the video is scaled so the word fits the width, centred in the first
//    screen, and its edges fade into the storm colour.
const MEDIA_CSS = `
/* max-width: none undoes Tailwind's base "img, video { max-width: 100% }", which would cancel the widening below. */
.storm-media { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; object-fit: cover; object-position: 50% 40%; }
@media (min-width: 1440px) and (min-aspect-ratio: 16/15) {
  .storm-media { left: -364px; width: calc(100% + 364px); object-position: 50% 0%; }
}
@media (max-aspect-ratio: 16/15) {
  .storm-media {
    inset: auto; left: 50%; top: calc(60px + (100svh - 60px) / 2);
    width: 160vw; height: auto; aspect-ratio: 16 / 9;
    transform: translate(-50%, -39.6%);
    -webkit-mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 60%, transparent 100%);
    mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 60%, transparent 100%);
  }
}`;

const REDUCED = "(prefers-reduced-motion: reduce)";
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches
  );
}

function StormBackground({ still }) {
  const videoRef = useRef(null);

  // Set muted on the element itself so browsers allow autoplay.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    v.play().catch(() => { /* autoplay blocked: the poster stays up */ });
  }, [still]);

  return (
    // The gradient matches the footage's top and bottom edges, for the portrait fade.
    <div className="fixed inset-0 overflow-hidden bg-[linear-gradient(#142341,#0c0f1c)]" aria-hidden="true">
      <style>{MEDIA_CSS}</style>
      {still ? (
        <img src={STILL} alt="" className="storm-media" />
      ) : (
        <video ref={videoRef} src={VIDEO} poster={POSTER} autoPlay muted loop playsInline preload="auto" className="storm-media" />
      )}
      <div className="absolute inset-0 bg-black/45" />
    </div>
  );
}

export default function StormTest() {
  const reduced = usePrefersReducedMotion();
  const cardRefs = useRef([]);
  const markets = MARKET_IDS.map((id) => FIXTURE_MARKETS.find((m) => m.id === id)).filter(Boolean);

  return (
    <div data-theme="dark" className="relative min-h-[calc(100vh-60px)] text-tx">
      <StormBackground still={reduced} />
      {!reduced && <RainCanvas targets={cardRefs} />}
      <main className="relative max-w-page min-[1440px]:max-w-none mx-auto px-6 py-8 min-h-[calc(100vh-60px)] flex flex-col min-[1440px]:flex-row min-[1440px]:items-center min-[1440px]:justify-end">
        <h1 className="sr-only">Pryzm</h1>
        {/* Below 1440px the title gets the first screen; the cards scroll up over it. */}
        <div className="min-[1440px]:hidden h-[calc(100svh-60px-64px)] flex-none" />
        <div className="flex flex-col gap-3.5 w-full max-w-[560px] mx-auto min-[1440px]:mx-0 min-[1440px]:w-[340px]">
          {markets.map((m, i) => (
            <div key={m.id} ref={(el) => (cardRefs.current[i] = el)}>
              <MarketCard market={m} summary={summarize(m, FIXTURE_PRICES[m.id], FIXTURE_TRADES[m.id])} />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
