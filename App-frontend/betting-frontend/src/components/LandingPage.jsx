// Landing page for signed-out visitors, rebuilt from public/storm/landing-reference.html.
//
// A glass PRYZM wordmark and a glass prism sit on a dark stage that never scrolls;
// the page's scroll position drives it. As you scroll, the prism projects text
// boxes out on beams of light (white, teal for Yes, coral for No), and ends on the
// waitlist.
//
// The words, layout and the animation of each piece live here (React + Tailwind +
// Motion-Primitives): every box moves into place with InView, every piece of text
// types in per character with TextEffect, the boxes in a scene share a hover
// highlight (AnimatedBackground), and "Join the waitlist" opens a Dialog.
// The WebGL drawing and the scroll position live in src/landing/prismEngine.js,
// started on mount and fully torn down on unmount; it tells this page which boxes
// are open, since the stage is fixed and never scrolls into view by itself.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { startPrismLanding } from "../landing/prismEngine.js";
import { InView } from "./motionComponents/InView.jsx";
import { TextEffect } from "./motionComponents/TextEffect.jsx";
import { AnimatedBackground } from "./motionComponents/AnimatedBackground.jsx";
import { ShootingStars } from "./ShootingStars.jsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./motionComponents/Dialog.jsx";

const EMAIL = "pryzmcompany@gmail.com";
const waitlistHref = (email) =>
  `mailto:${EMAIL}?subject=${encodeURIComponent("Pryzm waitlist")}&body=${encodeURIComponent(`Please add ${email} to the Pryzm waitlist.`)}`;

/* ---------- The words ----------
   Each scene is shown while the scroll position (0 = top, 1 = bottom) is between
   `from` and `to`. Each box opens at `at`, on a beam coloured by `ray`.        */
const SCENES = [
  {
    id: "split",
    from: 0.09,
    to: 0.33,
    boxes: [
      { at: 0.1, ray: "white", title: "Will Toronto win on Friday?", text: "An example market. Each one asks a single question.", className: "row-span-2 max-[900px]:row-auto max-[900px]:col-span-2" },
      { at: 0.155, ray: "yes", side: "Yes", figure: "60%", className: "min-[900px]:-mt-[4vh]" },
      { at: 0.195, ray: "no", side: "No", figure: "40%" },
    ],
  },
  {
    id: "trade",
    from: 0.34,
    to: 0.62,
    boxes: [
      { at: 0.35, ray: "white", title: "Yes costs 0.60", text: "That’s the market calling it 60% likely.", className: "min-[900px]:-mt-[4vh]" },
      { at: 0.445, ray: "yes", title: "A win pays 10.00" },
      { at: 0.395, ray: "white", title: "Buy 10 for 6.00 PZC", text: "PZC is play money with no cash value." },
      { at: 0.49, ray: "no", title: "A loss costs 6.00", text: "Or sell any time before the market closes." },
    ],
  },
  {
    id: "rank",
    from: 0.63,
    to: 0.84,
    layout: "max-[900px]:grid-cols-1",
    boxes: [
      { at: 0.64, ray: "white", title: "Be right before everyone else is", text: "Rank follows how your calls turn out. An early right call lifts you further than a late one." },
      {
        at: 0.7,
        ray: "yes",
        className: "min-[900px]:mt-[14vh]",
        bars: [
          { label: "Bought Yes at 0.20", value: "+8.00", width: "100%" },
          { label: "Bought Yes at 0.90", value: "+1.00", width: "12.5%" },
        ],
        fine: "Profit on 10 shares when Yes wins, in PZC.",
      },
    ],
  },
];
// Each box's name, which the engine reports back when the box opens.
SCENES.forEach((s) => s.boxes.forEach((b, i) => { b.key = `${s.id}-${i}`; }));

/* ---------- Styles ---------- */
// The page is always dark (the night palette from index.css), whatever theme the app is set to.
const INK = "#eeeefe", SOFT = "#a9abd3", YES = "#3fc9cf", NO = "#ff6f8c";
const display = "[font-stretch:116%] font-[750] tracking-[-0.025em] leading-[1.05] [text-wrap:balance]";
const focus = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#3fc9cf]";
const button = `inline-flex items-center min-h-12 px-6 border-0 bg-[#eeeefe] text-[#0a0a1c] font-[650] no-underline cursor-pointer hover:bg-[#5fd9de] ${focus}`;

/* ---------- Motion ---------- */
// Each box rises into place out of a blur.
const RISE = {
  hidden: { opacity: 0, y: 100, filter: "blur(4px)" },
  visible: { opacity: 1, y: 0, filter: "blur(0px)" },
};
const RISE_T = { duration: 0.3, ease: "easeInOut" };
const HOVER_T = { type: "spring", bounce: 0.2, duration: 0.6 };

/** Text that types in one character at a time (Motion-Primitives TextEffect, fade preset). */
function Type({ children, as = "span", className, style, trigger = true, delay = 0, speed = 1 }) {
  return (
    <TextEffect per="char" preset="fade" as={as} className={className} style={style} trigger={trigger} delay={delay} speedReveal={speed}>
      {children}
    </TextEffect>
  );
}

// A scene fills the space under the wordmark; on phones, the lower half of the screen.
const scene =
  "absolute z-[2] grid top-[calc(var(--mb)_+_14px)] inset-x-[4vw] bottom-[5vh] " +
  "max-[900px]:top-[47%] max-[900px]:inset-x-4";
const sceneLayout =
  "grid-cols-[minmax(0,350px)_minmax(0,350px)] justify-between content-center gap-x-5 gap-y-[6vh] max-[900px]:bottom-[34px] " +
  "max-[900px]:gap-3 max-[900px]:justify-stretch";
// Phones: two columns, unless the scene says otherwise (one utility per scene, so they never clash).
const TWO_COLS = "max-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]";

// Frosted glass panel, with no border. It stays hidden until the engine says its beam has reached it.
const panel =
  "self-center max-[900px]:self-stretch flex-col bg-[linear-gradient(150deg,rgba(26,26,60,.82),rgba(14,14,36,.66))] " +
  "shadow-[inset_0_1px_0_rgba(255,255,255,.08),inset_0_-22px_34px_-26px_rgba(143,132,255,.55)] backdrop-blur-[14px] backdrop-saturate-[1.4] max-[900px]:text-base";

/** A glass box that rises into place once open. Extra props (AnimatedBackground's hover handlers) pass through. */
function Box({ box, open, pad = "p-[22px_24px_24px] max-[900px]:p-[15px_15px_17px]", className = "", children, ...rest }) {
  return (
    <InView
      data-box
      data-key={box.key}
      data-in={box.at}
      data-ray={box.ray}
      trigger={open}
      variants={RISE}
      transition={RISE_T}
      className={`${panel} ${pad} ${box.className || ""} ${className}`}
      {...rest}
    >
      {children}
    </InView>
  );
}

/** What goes inside a scene's box. */
function SceneContent({ box, open }) {
  const tint = box.ray === "yes" ? YES : box.ray === "no" ? NO : INK;
  return (
    <>
      {box.title && (
        <Type as="h2" trigger={open} delay={0.1} className={`m-0 ${display} text-[clamp(25px,2.35vw,36px)] leading-[1.02] max-[900px]:text-[clamp(20px,5.4vw,28px)]`} style={{ color: box.ray === "white" ? INK : tint }}>
          {box.title}
        </Type>
      )}
      {box.text && <Type as="p" trigger={open} delay={0.35} speed={1.6} className="m-0 mt-2.5" style={{ color: SOFT }}>{box.text}</Type>}
      {box.side && (
        <>
          <Type trigger={open} delay={0.1} className="block text-[22px] font-[650]">{box.side}</Type>
          <Type trigger={open} delay={0.2} className={`block ${display} text-[clamp(46px,5vw,72px)] tabular-nums`} style={{ color: tint }}>{box.figure}</Type>
        </>
      )}
      {box.bars && (
        <>
          <div className="grid gap-[18px] mt-1">
            {box.bars.map((bar, i) => (
              <div key={bar.label} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5">
                <Type trigger={open} delay={0.1 + i * 0.25} speed={1.6}>{bar.label}</Type>
                <Type as="b" trigger={open} delay={0.2 + i * 0.25} className={`${display} tabular-nums`}>{bar.value}</Type>
                <i data-bar className="col-span-2 h-3.5 origin-left scale-x-0 bg-[linear-gradient(90deg,#8f84ff,#3fc9cf)]" style={{ width: bar.width }} />
              </div>
            ))}
          </div>
          <Type as="p" trigger={open} delay={0.6} speed={2} className="m-0 mt-4 text-[14px]" style={{ color: SOFT }}>{box.fine}</Type>
        </>
      )}
    </>
  );
}

/** "Join the waitlist": a borderless Motion-Primitives Dialog that hands the email to the user's mail app. */
function Waitlist({ className = "" }) {
  const [email, setEmail] = useState("");
  return (
    <Dialog>
      <DialogTrigger className={`${button} ${className}`}>
        <Type>Join the waitlist</Type>
      </DialogTrigger>
      <DialogContent className="w-full max-w-md bg-[#12122b] p-6 text-left shadow-[inset_0_1px_0_rgba(255,255,255,.08),0_30px_80px_-20px_rgba(0,0,0,.7)]" style={{ color: INK, fontFamily: "Archivo, system-ui, sans-serif" }}>
        <DialogHeader>
          <DialogTitle className={`m-0 pr-10 ${display} text-[28px]`}>
            <Type>Join the waitlist</Type>
          </DialogTitle>
          <DialogDescription className="text-base">
            <Type as="p" delay={0.3} speed={2} className="m-0" style={{ color: SOFT }}>
              Enter your email. Your mail app opens with the request ready to send.
            </Type>
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-6 flex flex-col space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            window.location.href = waitlistHref(email);
          }}
        >
          <label htmlFor="waitlist-email" className="sr-only">Email</label>
          <input
            id="waitlist-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full border-0 bg-[#1a1a3c] px-3 text-base outline-none placeholder:text-[#9597c1] focus-visible:outline-none transition-[background-color,box-shadow] focus:bg-[#22224a] focus:shadow-[0_0_0_4px_rgba(143,132,255,.35)]"
            style={{ color: INK }}
            placeholder="Enter your email"
          />
          <button type="submit" className={`${button} self-end`}>
            <Type>Join now</Type>
          </button>
        </form>
        <DialogClose className={`border-0 bg-transparent cursor-pointer ${focus}`} />
      </DialogContent>
    </Dialog>
  );
}

/** One scene's boxes, sharing a hover highlight that slides from card to card.
    AnimatedBackground wraps each Box's children with the highlight and passes its hover handlers on. */
function SceneCards({ scene, open }) {
  return (
    <AnimatedBackground className="bg-[rgba(143,132,255,.12)]" transition={HOVER_T} enableHover>
      {scene.boxes.map((b) => (
        <Box key={b.key} data-id={b.key} box={b} open={open.has(b.key)}>
          <SceneContent box={b} open={open.has(b.key)} />
        </Box>
      ))}
    </AnimatedBackground>
  );
}

const INVITE_BOX = { key: "invite", at: 0.87, ray: "white" };

export default function LandingPage() {
  const root = useRef(null);
  const [open, setOpen] = useState(() => new Set());
  useEffect(() => startPrismLanding(root.current, { onOpen: setOpen }), []);

  return (
    <div
      ref={root}
      className={
        "relative overflow-x-clip text-[17px] leading-normal " +
        // the wordmark's width, its top, and the bottom of the space it takes
        "[--mw:min(62vw,1000px,105vh)] [--mt:58px] [--mb:calc(var(--mt)_+_var(--mw)*.2115)] " +
        "max-[900px]:[--mw:min(90vw,60vh)] max-[900px]:[--mt:60px]"
      }
      style={{ color: INK, fontFamily: "Archivo, system-ui, sans-serif", colorScheme: "dark", background: "#080a1e" }}
    >
      {/* The stage never scrolls; scroll position drives everything on it. */}
      <div data-stage className="fixed inset-0 h-[100svh] overflow-hidden bg-[#080a1e]">
        <svg
          data-mark
          viewBox="40 40 1385 293"
          role="img"
          aria-label="Pryzm"
          className="absolute left-1/2 top-[var(--mt)] w-[var(--mw)] -translate-x-1/2 overflow-visible opacity-50"
          fill="url(#pryzm-hue)"
          stroke="url(#pryzm-hue)"
          strokeWidth="9"
          strokeLinejoin="round"
        >
          <defs>
            <linearGradient id="pryzm-hue" gradientUnits="userSpaceOnUse" x1="50" y1="60" x2="1414" y2="320">
              <stop offset="0" stopColor="#5a9bff" />
              <stop offset=".5" stopColor="#8f84ff" />
              <stop offset="1" stopColor="#c07bff" />
            </linearGradient>
          </defs>
          <path d="M55 56H195C243 56 280 92 280 143S243 230 195 230H101V317H55V188H195A45 45 0 0 0 195 98H55Z" />
          <path d="M327 56H468C518 56 552 94 552 143 552 180 532 206 496 217L553 317H503L445 225H373V317H327V184H462A43 43 0 0 0 462 98H327Z" />
          <path d="M578 56H629L671 127 646 165ZM778 56H825L726 217V317H679V212Z" />
          <path d="M863 56H1076V98L919 274H1082V317H857V279L1015 98H863Z" />
          <path d="M1135 157L1182 214V317H1135ZM1135 56H1184L1272 176 1358 56H1409V317H1363V129L1272 244 1135 62Z" />
        </svg>

        {/* A twinkling starfield with three layers of shooting stars, in the brand's blues, violets and teal.
            The prism's WebGL canvas is opaque, so this sits just above it (z-1) and below the text (z-2),
            and screen-blends so it only ever adds light. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] mix-blend-screen">
          <div className="pz-stars absolute inset-0" />
          <ShootingStars starColor="#8f84ff" trailColor="#3fc9cf" minSpeed={15} maxSpeed={35} minDelay={1000} maxDelay={3000} />
          <ShootingStars starColor="#c07bff" trailColor="#5a9bff" minSpeed={10} maxSpeed={25} minDelay={2000} maxDelay={4000} />
          <ShootingStars starColor="#5fd9de" trailColor="#8f84ff" minSpeed={20} maxSpeed={40} minDelay={1500} maxDelay={3500} />
        </div>

        <header className="absolute z-[3] top-0 right-0 px-[4vw] py-2.5">
          <Link to="/login" className={`inline-flex items-center min-h-11 no-underline hover:underline ${focus}`} style={{ color: INK }}>
            <Type delay={0.6}>Log in</Type>
          </Link>
        </header>

        <main>
          <section
            data-scene
            data-hero
            data-from="0"
            data-to=".085"
            className={`${scene} grid-cols-[minmax(0,31vw)_minmax(0,23vw)] justify-between content-end items-end gap-x-5 ` +
              "max-[900px]:grid-cols-1 max-[900px]:gap-3.5 max-[900px]:bottom-11"}
          >
            <InView variants={RISE} transition={{ ...RISE_T, delay: 0.2 }} once>
              <Type as="h1" delay={0.3} className={`m-0 ${display} text-[clamp(30px,3.1vw,52px)] max-[900px]:text-[clamp(30px,8.4vw,46px)]`}>
                Call what happens next. Prove you saw it coming.
              </Type>
            </InView>
            <InView variants={RISE} transition={{ ...RISE_T, delay: 0.5 }} once>
              <Type as="p" delay={0.9} speed={1.6} className="m-0" style={{ color: SOFT }}>
                An invite-only prediction market for sports. Play money only.
              </Type>
              <Waitlist className="mt-[18px]" />
            </InView>
          </section>

          {/* Screen readers get these scenes as plain text below, since on screen they only appear while scrolling. */}
          {SCENES.map((s) => (
            <section key={s.id} data-scene data-from={s.from} data-to={s.to} aria-hidden="true" className={`${scene} ${sceneLayout} invisible ${s.layout || TWO_COLS}`}>
              <SceneCards scene={s} open={open} />
            </section>
          ))}

          <section
            data-scene
            data-from=".85"
            data-to="2"
            className={`${scene} invisible grid-cols-[minmax(0,620px)] justify-center content-end text-center max-[900px]:grid-cols-1 max-[900px]:bottom-3.5`}
          >
            <Box box={INVITE_BOX} open={open.has(INVITE_BOX.key)} className="flex items-center" pad="p-[24px_28px] max-[900px]:p-[24px_18px]">
              <Type as="h2" trigger={open.has(INVITE_BOX.key)} delay={0.1} className={`m-0 ${display} text-[clamp(34px,4vw,56px)]`}>Invite only. Play money.</Type>
              <Waitlist className="mt-[22px] mb-3.5" />
              <Type as="p" trigger={open.has(INVITE_BOX.key)} delay={0.6} speed={2} className="m-0 text-[14px]" style={{ color: SOFT }}>{`Or write to ${EMAIL}`}</Type>
            </Box>
            <footer data-footer className="flex flex-wrap justify-center gap-x-6 mt-3.5 text-[14px] opacity-0" style={{ color: SOFT }}>
              <Type className="min-h-11 inline-flex items-center" trigger={open.has(INVITE_BOX.key)} delay={0.9}>© 2026 Pryzm</Type>
              <a href="/terms" className={`min-h-11 inline-flex items-center underline ${focus}`}><Type trigger={open.has(INVITE_BOX.key)} delay={1}>Terms</Type></a>
              <a href="/privacy" className={`min-h-11 inline-flex items-center underline ${focus}`}><Type trigger={open.has(INVITE_BOX.key)} delay={1.1}>Privacy</Type></a>
            </footer>
          </section>

          <section className="sr-only" aria-label="How a trade works">
            {SCENES.flatMap((s) => s.boxes).map((b, i) => (
              <p key={i}>
                {[b.title, b.text, b.side && `${b.side} ${b.figure}`, ...(b.bars || []).map((x) => `${x.label}: ${x.value}`), b.fine].filter(Boolean).map((t) => (/[.?!]$/.test(t) ? t : `${t}.`)).join(" ")}
              </p>
            ))}
          </section>
        </main>

        <div data-hint aria-hidden="true" className="absolute z-[2] bottom-2.5 inset-x-0 m-0 text-center text-[14px] pointer-events-none" style={{ color: SOFT }}>
          <Type as="p" className="m-0" delay={1.6} speed={1.6}>Scroll to see how a trade works</Type>
        </div>
      </div>

      {/* Only this has height: it gives the page its scroll length. */}
      <div className="h-[680vh]" />
    </div>
  );
}
