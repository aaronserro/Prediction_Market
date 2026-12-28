// The Pryzm storm (glass "PRYZM" lit by lightning, built into the footage), shared by
// the landing page and /storm-test.
import { useEffect, useRef } from "react";

// pryzm-storm-desktop.mp4 with its last 0.75s crossfaded into the start, so the loop has no visible seam.
const VIDEO = "/storm/pryzm-storm-desktop-loop.mp4";
const POSTER = "/storm/pryzm-storm-desktop-poster.jpg"; // first frame of the loop
const STILL = "/storm/pryzm-storm-desktop-still.jpg"; // a frame with the title lit, for reduced motion

/**
 * The storm video as a fixed, full-screen background (z-0) with a dark overlay.
 * `still` shows a single frame instead (for reduced motion); `dim` darkens it a little more.
 */
export default function StormBackground({ still, dim }) {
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
      {/* Darker while a market panel is open; the storm keeps playing. */}
      <div className={`absolute inset-0 bg-black transition-opacity duration-300 ${dim ? "opacity-60" : "opacity-45"}`} />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(70,130,255,.22),transparent_44%),radial-gradient(circle_at_82%_72%,rgba(80,255,210,.16),transparent_38%)]" />
    </div>
  );
}
