// Landing page for signed-out visitors. The idea: a question goes into the prism as
// light, and Yes and No come out. The intro animation is the only visual; everything
// else is plain text on one flat background.
import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion.js";

const EMAIL = "pryzmcompany@gmail.com";
const INVITE_HREF = `mailto:${EMAIL}?subject=${encodeURIComponent("Pryzm invite request")}`;

const VIDEO = "/storm/pryzm-intro-web.mp4";
const FINAL_FRAME = "/storm/pryzm-intro-final-frame.jpg";

const BG = "#030C1A";
const MUTED = "#A9B4C6";
const YES = "#67D9E0";
const NO = "#FF5E7A";

const archivo = { fontFamily: "'Archivo', system-ui, sans-serif" };
const display = { ...archivo, fontStretch: "116%", fontWeight: 750 };

// Fade all four edges so no video box shows. The left edge fades furthest, so the
// beam comes out of the dark. The other three stay thin because "Yes 60%" and
// "No 40%" sit close to the right and bottom of the crop.
const EDGE_MASK = [
  "linear-gradient(to right, transparent 0%, #000 32%, #000 94%, transparent 100%)",
  "linear-gradient(to bottom, transparent 0%, #000 3%, #000 97%, transparent 100%)",
].join(", ");
const media = {
  aspectRatio: "1080 / 1180",
  objectFit: "cover",
  objectPosition: "50% 46%",
  maskImage: EDGE_MASK,
  WebkitMaskImage: EDGE_MASK,
  maskComposite: "intersect",
  WebkitMaskComposite: "source-in",
  // The video's background has a vignette, darker in the middle than the page.
  // "lighten" keeps whichever is lighter, so those areas show the flat page colour
  // and only the light itself comes through.
  mixBlendMode: "lighten",
};
const ALT = "A beam of light enters a prism and splits into Yes, 60%, and No, 40%.";

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";

function Intro() {
  const reduced = usePrefersReducedMotion();
  const [blocked, setBlocked] = useState(false);
  const ref = useRef(null);

  // Plays once, muted, and stays on its last frame. If autoplay is refused
  // (e.g. low power mode), show the final frame instead.
  useEffect(() => {
    if (reduced) return;
    const p = ref.current?.play();
    if (p && typeof p.catch === "function") p.catch(() => setBlocked(true));
  }, [reduced]);

  const size = "block w-full h-auto max-w-none";
  return (
    // On phones the animation is at most 380px tall, so its width follows from the crop's aspect ratio.
    <figure className="m-0 mx-auto lg:mx-0 w-full max-w-[min(100%,calc(min(380px,44svh)*1080/1180))] lg:max-w-[560px]">
      {reduced || blocked ? (
        <img src={FINAL_FRAME} alt={ALT} width="1080" height="1180" className={size} style={media} />
      ) : (
        <video
          ref={ref}
          src={VIDEO}
          muted
          playsInline
          autoPlay
          preload="auto"
          width="1080"
          height="1180"
          onError={() => setBlocked(true)}
          aria-label={ALT}
          className={size}
          style={media}
        />
      )}
      <figcaption className="mt-2 text-[14px]" style={{ color: MUTED }}>
        Example: Will Toronto win on Friday?
      </figcaption>
    </figure>
  );
}

export default function LandingPage() {
  return (
    <div className="text-white" style={{ background: BG, ...archivo }}>
      <main className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <section className="lg:min-h-[calc(100svh-64px)] grid items-center gap-x-12 gap-y-5 pt-1 pb-10 lg:py-6 lg:grid-cols-[minmax(0,1fr)_560px]">
          <div className="lg:order-2"><Intro /></div>
          <div className="lg:order-1">
            <h1 className="m-0 text-[clamp(31px,4.7vw,62px)] leading-[1.03] tracking-[-0.02em]" style={display}>
              Call what happens next. Prove you saw it coming.
            </h1>
            <p className="m-0 mt-3 lg:mt-6 text-[18px] leading-[1.5]" style={{ color: MUTED }}>
              An invite-only prediction market for sports. Play money only.
            </p>
            <a
              href={INVITE_HREF}
              className={`mt-5 lg:mt-9 inline-flex items-center h-12 px-6 rounded-[6px] bg-white text-[16px] font-semibold ${focus}`}
              style={{ color: BG }}
            >
              Request an invite
            </a>
          </div>
        </section>

        <section aria-labelledby="how" className="pt-16 pb-24 lg:pt-20 lg:pb-32">
          <h2 id="how" className="m-0 text-[clamp(26px,3vw,36px)] leading-tight" style={display}>
            How a trade works
          </h2>
          <div className="mt-8 flex flex-col gap-5 max-w-[34ch] text-[clamp(22px,2.6vw,32px)] leading-[1.3]">
            <p className="m-0"><span style={{ color: YES }}>Yes</span> costs 0.60, so the market gives it a 60% chance.</p>
            <p className="m-0">Buy 10 shares for 6.00 PZC. If Toronto wins, you get 10.00 back.</p>
            <p className="m-0">If they <span style={{ color: NO }}>lose</span>, you're out 6.00. Or sell any time before the market closes.</p>
          </div>
          <p className="m-0 mt-8 text-[15px]" style={{ color: MUTED }}>PZC is play money and has no cash value.</p>
        </section>
      </main>

      <footer className="max-w-[1200px] mx-auto px-5 sm:px-8 py-8 flex flex-wrap gap-x-6 gap-y-2 text-[14px]" style={{ color: MUTED }}>
        <span>© 2026 Pryzm</span>
        <a href="/terms" className={`hover:text-white ${focus}`}>Terms</a>
        <a href="/privacy" className={`hover:text-white ${focus}`}>Privacy</a>
        <a href={`mailto:${EMAIL}`} className={`hover:text-white ${focus}`}>Contact</a>
      </footer>
    </div>
  );
}
