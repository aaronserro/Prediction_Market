// /storm-test: storm video background, canvas rain, and three market cards in
// dark theme. With reduced motion on, it shows a still frame and no rain.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { MarketCard, MarketGrid } from "../components/ui.jsx";
import RainCanvas from "../components/RainCanvas.jsx";
import { FIXTURE_MARKETS, FIXTURE_PRICES, FIXTURE_TRADES } from "../fixtures/markets.js";
import { summarize } from "../lib/markets.js";

// storm-loop.mp4 with its last second crossfaded into the start, so the loop has no visible seam.
const VIDEO = "/storm/storm-loop-seamless.mp4";
const POSTER = "/storm/storm-loop-poster.jpg"; // same frame the seamless loop starts on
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
    <div className="fixed inset-0 overflow-hidden" aria-hidden="true">
      {still ? (
        <img src={POSTER} alt="" className="w-full h-full object-cover" />
      ) : (
        <video ref={videoRef} src={VIDEO} poster={POSTER} autoPlay muted loop playsInline preload="auto" className="w-full h-full object-cover" />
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
      <main className="relative max-w-page mx-auto px-6 py-16 min-h-[calc(100vh-60px)] flex flex-col justify-center">
        <h1 className="sr-only">Storm test</h1>
        <MarketGrid>
          {markets.map((m, i) => (
            <div key={m.id} ref={(el) => (cardRefs.current[i] = el)} className="flex flex-col [&>a]:flex-1">
              <MarketCard market={m} summary={summarize(m, FIXTURE_PRICES[m.id], FIXTURE_TRADES[m.id])} />
            </div>
          ))}
        </MarketGrid>
      </main>
    </div>
  );
}
