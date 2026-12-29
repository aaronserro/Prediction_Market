// Landing page for signed-out visitors, rebuilt from public/storm/landing-reference.html.
//
// A glass PRYZM wordmark and a glass prism sit on a white stage that never scrolls;
// the page's scroll position drives it. As you scroll, the prism projects text
// boxes out on beams of light (white, teal for Yes, coral for No), each one
// unfolding and filling in word by word, and ends on the invite.
//
// The words and layout live here (React + Tailwind). The WebGL drawing and the
// scroll-driven motion live in src/landing/prismEngine.js, started on mount and
// fully torn down on unmount.
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { startPrismLanding } from "../landing/prismEngine.js";

const EMAIL = "pryzmcompany@gmail.com";
const INVITE_HREF = `mailto:${EMAIL}?subject=${encodeURIComponent("Pryzm invite request")}`;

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

/* ---------- Styles ---------- */
const INK = "#15153a", SOFT = "#54587a", YES = "#08838a", NO = "#d42a50";
const display = "[font-stretch:116%] font-[750] tracking-[-0.025em] leading-[1.05] [text-wrap:balance]";
const focus = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#08838a]";
const button = `inline-flex items-center min-h-12 px-6 bg-[#15153a] text-white font-[650] no-underline hover:bg-[#08838a] ${focus}`;

// A scene fills the space under the wordmark; on phones, the lower half of the screen.
const scene =
  "absolute z-[2] grid top-[calc(var(--mb)_+_14px)] inset-x-[4vw] bottom-[5vh] " +
  "max-[900px]:top-[47%] max-[900px]:inset-x-4";
const sceneLayout =
  "grid-cols-[minmax(0,350px)_minmax(0,350px)] justify-between content-center gap-x-5 gap-y-[6vh] max-[900px]:bottom-[34px] " +
  "max-[900px]:gap-3 max-[900px]:justify-stretch";
// Phones: two columns, unless the scene says otherwise (one utility per scene, so they never clash).
const TWO_COLS = "max-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]";

// Frosted glass panel. It starts clipped shut; the engine opens it from the prism's side.
const panel =
  "self-center max-[900px]:self-stretch border bg-[linear-gradient(150deg,rgba(255,255,255,.86),rgba(244,243,255,.66))] " +
  "shadow-[inset_0_0_0_1px_rgba(255,255,255,.9),inset_0_-22px_34px_-26px_rgba(98,84,255,.35)] " +
  "backdrop-blur-[14px] backdrop-saturate-[1.4] [clip-path:inset(0_100%_0_0)] max-[900px]:text-base";
const RAY_BORDER = { white: "border-[rgba(84,80,190,.32)]", yes: "border-[#08838a]", no: "border-[#d42a50]" };

/** Text whose words fill in one by one as the box opens. */
function Words({ children }) {
  return String(children).split(/(\s+)/).map((part, i) =>
    part.trim() ? <span key={i} className="w opacity-0">{part}</span> : part,
  );
}

function Box({ box, pad = "p-[22px_24px_24px] max-[900px]:p-[15px_15px_17px]", children }) {
  return (
    <div data-box data-in={box.at} data-ray={box.ray} className={`${panel} ${pad} ${RAY_BORDER[box.ray]} ${box.className || ""}`}>
      {children}
    </div>
  );
}

function SceneBox({ box }) {
  const tint = box.ray === "yes" ? YES : box.ray === "no" ? NO : INK;
  return (
    <Box box={box}>
      {box.title && (
        <h2 className={`m-0 ${display} text-[clamp(25px,2.35vw,36px)] leading-[1.02] max-[900px]:text-[clamp(20px,5.4vw,28px)]`}>
          <Words>{box.title}</Words>
        </h2>
      )}
      {box.text && <p className="m-0 mt-2.5" style={{ color: SOFT }}><Words>{box.text}</Words></p>}
      {box.side && (
        <>
          <span className="block text-[22px] font-[650]"><Words>{box.side}</Words></span>
          <span className={`block ${display} text-[clamp(46px,5vw,72px)] tabular-nums`} style={{ color: tint }}><Words>{box.figure}</Words></span>
        </>
      )}
      {box.bars && (
        <>
          <div className="grid gap-[18px] mt-1">
            {box.bars.map((bar) => (
              <div key={bar.label} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5">
                <span><Words>{bar.label}</Words></span>
                <b className={`${display} tabular-nums`}><Words>{bar.value}</Words></b>
                <i data-bar className="col-span-2 h-3.5 origin-left scale-x-0 bg-[linear-gradient(90deg,#6a5cff,#08838a)]" style={{ width: bar.width }} />
              </div>
            ))}
          </div>
          <p className="m-0 mt-4 text-[14px]" style={{ color: SOFT }}><Words>{box.fine}</Words></p>
        </>
      )}
    </Box>
  );
}

export default function LandingPage() {
  const root = useRef(null);
  useEffect(() => startPrismLanding(root.current), []);

  return (
    <div
      ref={root}
      className={
        "relative overflow-x-clip text-[17px] leading-normal " +
        // the wordmark's width, its top, and the bottom of the space it takes
        "[--mw:min(62vw,1000px,105vh)] [--mt:58px] [--mb:calc(var(--mt)_+_var(--mw)*.2115)] " +
        "max-[900px]:[--mw:min(90vw,60vh)] max-[900px]:[--mt:60px]"
      }
      style={{ color: INK, fontFamily: "Archivo, system-ui, sans-serif", colorScheme: "light" }}
    >
      {/* The stage never scrolls; scroll position drives everything on it. */}
      <div data-stage className="fixed inset-0 h-[100svh] overflow-hidden bg-white">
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
              <stop offset="0" stopColor="#2f7bff" />
              <stop offset=".5" stopColor="#6a5cff" />
              <stop offset="1" stopColor="#a63dff" />
            </linearGradient>
          </defs>
          <path d="M55 56H195C243 56 280 92 280 143S243 230 195 230H101V317H55V188H195A45 45 0 0 0 195 98H55Z" />
          <path d="M327 56H468C518 56 552 94 552 143 552 180 532 206 496 217L553 317H503L445 225H373V317H327V184H462A43 43 0 0 0 462 98H327Z" />
          <path d="M578 56H629L671 127 646 165ZM778 56H825L726 217V317H679V212Z" />
          <path d="M863 56H1076V98L919 274H1082V317H857V279L1015 98H863Z" />
          <path d="M1135 157L1182 214V317H1135ZM1135 56H1184L1272 176 1358 56H1409V317H1363V129L1272 244 1135 62Z" />
        </svg>

        <header className="absolute z-[3] top-0 right-0 px-[4vw] py-2.5">
          <Link to="/login" className={`inline-flex items-center min-h-11 no-underline hover:underline ${focus}`} style={{ color: INK }}>
            Log in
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
            <h1 className={`m-0 ${display} text-[clamp(30px,3.1vw,52px)] max-[900px]:text-[clamp(30px,8.4vw,46px)]`}>
              Call what happens next. Prove you saw it coming.
            </h1>
            <div>
              <p className="m-0" style={{ color: SOFT }}>An invite-only prediction market for sports. Play money only.</p>
              <a className={`${button} mt-[18px]`} href={INVITE_HREF}>Request an invite</a>
            </div>
          </section>

          {/* Screen readers get these scenes as plain text below, since on screen they only appear while scrolling. */}
          {SCENES.map((s) => (
            <section key={s.id} data-scene data-from={s.from} data-to={s.to} aria-hidden="true" className={`${scene} ${sceneLayout} invisible ${s.layout || TWO_COLS}`}>
              {s.boxes.map((b, i) => <SceneBox key={i} box={b} />)}
            </section>
          ))}

          <section
            data-scene
            data-from=".85"
            data-to="2"
            className={`${scene} invisible grid-cols-[minmax(0,620px)] justify-center content-end text-center max-[900px]:grid-cols-1 max-[900px]:bottom-3.5`}
          >
            <Box box={{ at: 0.87, ray: "white" }} pad="p-[24px_28px] max-[900px]:p-[24px_18px]">
              <h2 className={`m-0 ${display} text-[clamp(34px,4vw,56px)]`}><Words>Invite only. Play money.</Words></h2>
              <a className={`${button} mt-[22px] mb-3.5`} href={INVITE_HREF}>Request an invite</a>
              <p className="m-0 text-[14px]" style={{ color: SOFT }}><Words>{`Or write to ${EMAIL}`}</Words></p>
            </Box>
            <footer data-footer className="flex flex-wrap justify-center gap-x-6 mt-3.5 text-[14px] opacity-0" style={{ color: SOFT }}>
              <span className="min-h-11 inline-flex items-center">© 2026 Pryzm</span>
              <a href="/terms" className={`min-h-11 inline-flex items-center underline ${focus}`}>Terms</a>
              <a href="/privacy" className={`min-h-11 inline-flex items-center underline ${focus}`}>Privacy</a>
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

        <p data-hint aria-hidden="true" className="absolute z-[2] bottom-2.5 inset-x-0 m-0 text-center text-[14px] pointer-events-none" style={{ color: SOFT }}>
          Scroll to see how a trade works
        </p>
      </div>

      {/* Only this has height: it gives the page its scroll length. */}
      <div className="h-[680vh]" />
    </div>
  );
}
