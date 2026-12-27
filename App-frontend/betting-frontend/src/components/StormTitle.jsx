// Glass "Pryzm" that sits inside the storm video. It's barely visible until
// lightning flashes in the video, then lights up and fades with the flash.
// Lightning is detected live by sampling the video's brightness.
import { useEffect, useRef } from "react";

const SAMPLE_W = 32;
const SAMPLE_H = 18;
const THRESHOLD = 6; // brightness rise (0–255) over the running baseline that counts as lightning
const RANGE = 24; // rise that counts as a full-strength flash
const AFTERGLOW = 0.35; // seconds for the glow to fade to about a third

/**
 * Writes the current flash strength (0–1) to `--flash` on `target`, every video frame.
 */
function useLightning(videoRef, targetRef, enabled) {
  useEffect(() => {
    const video = videoRef.current;
    const target = targetRef.current;
    if (!enabled || !video || !target) return;

    const canvas = document.createElement("canvas");
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let base = null, glow = 0, last = performance.now(), handle = 0;
    const rvfc = "requestVideoFrameCallback" in HTMLVideoElement.prototype;

    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (video.readyState >= 2) {
        ctx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H);
        const px = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
        const luma = sum / (px.length / 4);
        // Baseline drops quickly with the scene but rises slowly, so a flash stands out from it.
        base = base === null ? luma : luma < base ? base + (luma - base) * 0.3 : base + (luma - base) * 0.02;
        const strike = Math.min(1, Math.max(0, (luma - base - THRESHOLD) / RANGE));
        glow = Math.max(strike, glow * Math.exp(-dt / AFTERGLOW));
        target.style.setProperty("--flash", glow.toFixed(3));
      }
      handle = rvfc ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    };

    handle = rvfc ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    return () => {
      if (rvfc) video.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
      target.style.setProperty("--flash", "0");
    };
  }, [videoRef, targetRef, enabled]);
}

const TEXT = "Pryzm";
// "Pryzm" is about 2.86em wide. On wide screens the cards take the right 364px, so the
// word, centred, gets (100vw - 2 × (364px + 32px gap)) of width: about 35vw - 277px of font size.
const SIZE = "text-[clamp(84px,24vw,150px)] lg:text-[clamp(72px,calc(34.5vw-280px),240px)]";

export default function StormTitle({ videoRef, animate }) {
  const ref = useRef(null);
  useLightning(videoRef, ref, animate);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
      style={{ "--flash": 0 }}
    >
      <div
        className={`relative font-bold leading-none tracking-[-0.045em] ${SIZE}`}
        style={{ opacity: "calc(0.07 + var(--flash) * 0.93)" }}
      >
        {/* Lightning bounce: a violet glow behind the glass, only during a flash. */}
        <span
          className="absolute inset-0 text-transparent"
          style={{
            opacity: "var(--flash)",
            textShadow: "0 0 24px rgba(221, 214, 254, 0.9), 0 0 70px rgba(167, 139, 250, 0.75), 0 0 140px rgba(139, 92, 246, 0.5)",
          }}
        >
          {TEXT}
        </span>
        {/* The glass: a bright top edge fading to clear, with a thin rim. */}
        <span
          className="relative block text-transparent bg-clip-text"
          style={{
            backgroundImage:
              "linear-gradient(172deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.35) 32%, rgba(255,255,255,0.06) 55%, rgba(255,255,255,0.12) 78%, rgba(255,255,255,0.6) 100%)",
            WebkitTextStroke: "1.25px rgba(255, 255, 255, 0.7)",
          }}
        >
          {TEXT}
        </span>
      </div>
    </div>
  );
}
