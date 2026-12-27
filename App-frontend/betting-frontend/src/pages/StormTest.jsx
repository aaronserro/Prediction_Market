// /storm-test: the Pryzm storm video (glass "PRYZM" lit by lightning, built into
// the footage), canvas rain, and three market cards in dark theme. With reduced
// motion on, it shows a still frame and no rain.
//
// Layers, back to front. The video is a fixed, full-screen background: nothing
// on the page moves or resizes it. Put new content in the content layer.
//   z-0   background: video (or still) + 45% dark overlay
//   z-10  rain canvas
//   z-20  content: cards and anything else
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
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#0c0f1c]" aria-hidden="true">
      {/* max-w-none undoes Tailwind's base "img, video { max-width: 100% }". */}
      {still ? (
        <img src={STILL} alt="" className="absolute inset-0 w-full h-full max-w-none object-cover" />
      ) : (
        <video ref={videoRef} src={VIDEO} poster={POSTER} autoPlay muted loop playsInline preload="auto" className="absolute inset-0 w-full h-full max-w-none object-cover" />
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
      {!reduced && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          <RainCanvas targets={cardRefs} />
        </div>
      )}
      <main className="relative z-20 px-6 py-8 min-h-[calc(100vh-60px)] flex flex-col lg:flex-row lg:items-center lg:justify-end">
        <h1 className="sr-only">Pryzm</h1>
        {/* Small screens: leave the first screen to the storm; the cards scroll up over it. */}
        <div className="lg:hidden h-[calc(100svh-60px-64px)] flex-none" />
        <div className="flex flex-col gap-3.5 w-full max-w-[560px] mx-auto lg:mx-0 lg:w-[340px]">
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
