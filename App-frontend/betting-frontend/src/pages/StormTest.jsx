// /storm-test: storm video background with a glass "Pryzm" that lights up with
// the lightning, canvas rain, and three market cards in dark theme off to the side.
// With reduced motion on, it shows a still frame, a faint title and no rain.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { MarketCard } from "../components/ui.jsx";
import RainCanvas from "../components/RainCanvas.jsx";
import StormTitle from "../components/StormTitle.jsx";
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

// Layers, back to front: video, glass title, dark overlay. Rain and cards sit above.
function StormBackground({ still, videoRef }) {
  // Set muted on the element itself so browsers allow autoplay.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    v.play().catch(() => { /* autoplay blocked: the poster stays up */ });
  }, [still, videoRef]);

  return (
    <div className="fixed inset-0 overflow-hidden" aria-hidden="true">
      {still ? (
        <img src={POSTER} alt="" className="w-full h-full object-cover" />
      ) : (
        <video ref={videoRef} src={VIDEO} poster={POSTER} autoPlay muted loop playsInline preload="auto" className="w-full h-full object-cover" />
      )}
      {/* Below the navbar, so the title is centred in the visible storm. */}
      <div className="absolute inset-x-0 bottom-0 top-[60px]">
        <StormTitle videoRef={videoRef} animate={!still} />
      </div>
      <div className="absolute inset-0 bg-black/45" />
    </div>
  );
}

export default function StormTest() {
  const reduced = usePrefersReducedMotion();
  const cardRefs = useRef([]);
  const videoRef = useRef(null);
  const markets = MARKET_IDS.map((id) => FIXTURE_MARKETS.find((m) => m.id === id)).filter(Boolean);

  return (
    <div data-theme="dark" className="relative min-h-[calc(100vh-60px)] text-tx">
      <StormBackground still={reduced} videoRef={videoRef} />
      {!reduced && <RainCanvas targets={cardRefs} />}
      <main className="relative max-w-page lg:max-w-none mx-auto px-6 py-8 min-h-[calc(100vh-60px)] flex flex-col lg:flex-row lg:items-center lg:justify-end">
        <h1 className="sr-only">Pryzm</h1>
        {/* Small screens: the title gets the first screen; the cards scroll up over it. */}
        <div className="lg:hidden h-[calc(100svh-60px-64px)] flex-none" />
        <div className="flex flex-col gap-3.5 w-full lg:w-[340px]">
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
