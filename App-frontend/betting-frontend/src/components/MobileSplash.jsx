// Full-screen intro video shown when Pryzm is opened on a phone: the prism splits
// light into Yes/No arrows, then settles on the Pryzm wordmark (5 s).
//
// Shown once per browser session, only on screens up to 767px wide, and never with
// reduced motion. It plays muted (phones block autoplay with sound), can be skipped,
// and fades into the app when it ends. If the video can't play (an error, or low
// power mode blocking autoplay) or stalls, the app is shown anyway.
import { useCallback, useEffect, useRef, useState } from "react";

const SEEN_KEY = "pryzm-splash-seen";
const VIDEO = "/storm/pryzm-splash-mobile.mp4";
const POSTER = "/storm/pryzm-splash-mobile-poster.jpg";
const BG = "#061222"; // the video's own background, so its edges blend in
const FADE_MS = 450;
const MAX_MS = 8000; // give up if the video stalls

function shouldShow() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false;
  } catch {
    // Storage blocked: still show it, just without remembering.
  }
  return (
    window.matchMedia("(max-width: 767px)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export default function MobileSplash() {
  // Decided before the first paint, so the app never flashes before the splash.
  const [phase, setPhase] = useState(() => (shouldShow() ? "playing" : "done"));
  const videoRef = useRef(null);
  const skipRef = useRef(null);

  const leave = useCallback(() => {
    setPhase((p) => (p === "playing" ? "leaving" : p));
  }, []);

  // While it plays: remember it was seen, lock scrolling, start the video, set the stall timer.
  useEffect(() => {
    if (phase !== "playing") return;
    try { sessionStorage.setItem(SEEN_KEY, "1"); } catch { /* ignore */ }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    skipRef.current?.focus({ preventScroll: true });

    const v = videoRef.current;
    const p = v?.play();
    let blocked;
    if (p && typeof p.catch === "function") {
      p.catch(() => { blocked = setTimeout(leave, 700); });
    }
    const stall = setTimeout(leave, MAX_MS);
    return () => {
      clearTimeout(stall);
      clearTimeout(blocked);
      document.body.style.overflow = prevOverflow;
    };
  }, [phase, leave]);

  useEffect(() => {
    if (phase !== "leaving") return;
    const t = setTimeout(() => setPhase("done"), FADE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === "done") return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center transition-opacity ease-out"
      style={{ background: BG, opacity: phase === "leaving" ? 0 : 1, transitionDuration: `${FADE_MS}ms` }}
    >
      <span className="sr-only" role="status">Loading Pryzm</span>
      <video
        ref={videoRef}
        src={VIDEO}
        poster={POSTER}
        muted
        playsInline
        autoPlay
        preload="auto"
        aria-hidden="true"
        onEnded={leave}
        onError={leave}
        // The whole frame fits the screen (nothing cropped); its top and bottom edges fade into BG.
        className="block w-full max-h-full aspect-[720/1278] object-contain max-w-none [mask-image:linear-gradient(transparent,#000_7%,#000_93%,transparent)]"
      />
      <button
        ref={skipRef}
        type="button"
        onClick={leave}
        className="absolute right-4 bottom-[max(20px,env(safe-area-inset-bottom))] h-10 px-4 rounded-full border border-white/20 bg-white/10 text-white/85 text-[14px] font-medium backdrop-blur-sm active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        Skip
      </button>
    </div>
  );
}
