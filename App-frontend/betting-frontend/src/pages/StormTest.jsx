// /storm-test: an exact copy of the storm landing page (src/components/LandingPage.jsx
// as of commit 7738894), kept here while the landing page is restyled. Only the
// import paths and the component name differ.
//
// Landing page for signed-out visitors: the Pryzm storm (same video, overlay and
// rain as /storm-test) with no market data. It says Pryzm is invite-only, how to
// ask for an invite, and how the platform works.
//
// Layers, back to front (as on /storm-test):
//   z-0   storm video (or a still frame with reduced motion) + dark overlay
//   z-10  rain canvas; drops splash on the top edges of [data-rain-target] panels
//   z-20  content
import { Link } from "react-router-dom";
import StormBackground from "../components/StormBackground.jsx";
import RainCanvas from "../components/RainCanvas.jsx";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion.js";
import rankImages, { RANK_KEYS, formatRank } from "../lib/rankImages.js";

const EMAIL = "pryzmcompany@gmail.com";
const INVITE_HREF = `mailto:${EMAIL}?subject=${encodeURIComponent("Pryzm invite request")}`;

const STEPS = [
  {
    title: "Get your invite",
    text: `Email ${EMAIL}. Once you're approved, you create your account and trade with PZC, Pryzm's virtual currency. No real money is involved.`,
  },
  {
    title: "Pick a market",
    text: "Each market asks a question about the future, like “Will the Oilers win the Pacific Division?”, and lists the possible outcomes.",
  },
  {
    title: "Buy shares in an outcome",
    text: "Shares cost between 0.01 and 0.99 PZC, and the price is the market's chance: 0.46 means 46%. If you think the market is wrong, buy. You can sell any time before it closes.",
  },
  {
    title: "Get paid when it resolves",
    text: "When the result is official, every share of the winning outcome pays 1.00 PZC. Shares of the other outcomes pay nothing.",
  },
];

const rainTargets = () => document.querySelectorAll("[data-rain-target]");
const glass = "rounded-[20px] border border-white/[0.12] bg-[rgba(10,11,20,0.72)] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,.08),0_30px_60px_-40px_rgba(0,0,0,.9)]";

function InviteButtons({ center = false }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${center ? "justify-center" : ""}`}>
      <a
        href={INVITE_HREF}
        className="h-12 px-5 rounded-xl flex items-center text-white text-[15px] font-semibold bg-[linear-gradient(180deg,color-mix(in_oklab,white_16%,var(--pr)),var(--pr))] shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_10px_28px_-12px_var(--pr)] hover:brightness-110 active:scale-[0.97] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pr focus-visible:ring-offset-2 focus-visible:ring-offset-black"
      >
        Email for an invite
      </a>
      <Link
        to="/login"
        className="h-12 px-5 rounded-xl flex items-center border border-white/15 bg-white/[0.04] text-tx text-[15px] font-semibold hover:bg-white/10 active:scale-[0.97] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
      >
        Member log in
      </Link>
    </div>
  );
}

export default function StormTest() {
  const reduced = usePrefersReducedMotion();

  return (
    <div data-theme="dark" className="relative min-h-[calc(100vh-60px)] text-tx">
      <StormBackground still={reduced} />
      {!reduced && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          <RainCanvas targets={rainTargets} live />
        </div>
      )}

      <main className="relative z-20">
        <h1 className="sr-only">Pryzm</h1>
        {/* The first screen shows the storm's own PRYZM title. */}
        <div className="h-[58svh]" />

        <div className="max-w-page mx-auto px-6 pb-20 flex flex-col gap-6">
          {/* Invite only */}
          <section data-rain-target aria-labelledby="invite" className={`${glass} px-[clamp(24px,5vw,56px)] py-[clamp(28px,5vw,52px)]`}>
            <h2 id="invite" className="m-0 max-w-[16ch] text-[clamp(30px,4.6vw,52px)] font-[680] tracking-[-0.04em] leading-[1.02]">
              An invite-only prediction market.
            </h2>
            <p className="m-0 mt-5 max-w-[60ch] text-[16.5px] leading-[1.65] text-tx2">
              Pryzm is a private market for calling what happens next in sports, politics, finance and more. Membership is by
              invitation. To take part, email{" "}
              <a href={INVITE_HREF} className="text-tx font-semibold underline decoration-pr decoration-2 underline-offset-4 hover:text-prt">{EMAIL}</a>{" "}
              and tell us a little about yourself.
            </p>
            <div className="mt-8"><InviteButtons /></div>
          </section>

          {/* How it works */}
          <section data-rain-target aria-labelledby="how" className={`${glass} px-[clamp(24px,5vw,56px)] py-[clamp(28px,4vw,44px)]`}>
            <h2 id="how" className="m-0 text-[28px] font-[650] tracking-[-0.03em]">How Pryzm works</h2>
            <ol className="m-0 mt-8 p-0 list-none grid gap-x-8 gap-y-9 grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))]">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex flex-col gap-2.5 pt-5 border-t border-white/[0.14]">
                  <span className="font-mono text-[32px] leading-none font-semibold text-pr tracking-[-0.04em]" aria-hidden="true">{i + 1}</span>
                  <h3 className="m-0 mt-1 text-[17px] font-semibold tracking-[-0.01em]">{s.title}</h3>
                  <p className="m-0 text-[14.5px] leading-[1.6] text-tx2">{s.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <div className="grid gap-6 items-start grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))]">
            {/* Worked example */}
            <section data-rain-target aria-labelledby="example" className={`${glass} px-7 py-7`}>
              <h2 id="example" className="m-0 text-[20px] font-[650] tracking-[-0.02em]">A trade, start to finish</h2>
              <p className="m-0 mt-2 text-[14.5px] leading-[1.6] text-tx2">
                “Will the Oilers win the Pacific Division?” trades at 0.46 PZC for Yes. You think it's more likely than 46%.
              </p>
              <dl className="m-0 mt-5 rounded-xl bg-white/[0.04] border border-white/[0.08] divide-y divide-white/[0.08] text-[14.5px]">
                <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-tx2">You buy 10 Yes shares at 0.46</dt><dd className="m-0 font-mono">−4.60 PZC</dd></div>
                <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-tx2">If the Oilers win, each pays 1.00</dt><dd className="m-0 font-mono text-yes">+10.00 PZC</dd></div>
                <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-tx2">If they don't</dt><dd className="m-0 font-mono text-no">0.00 PZC</dd></div>
              </dl>
              <p className="m-0 mt-4 text-[13.5px] leading-[1.6] text-mu">
                If the price rises to 0.60 before the season ends, you can also sell early and keep the difference.
              </p>
            </section>

            {/* Ranks */}
            <section data-rain-target aria-labelledby="ranks" className={`${glass} px-7 py-7 flex flex-col`}>
              <h2 id="ranks" className="m-0 text-[20px] font-[650] tracking-[-0.02em]">Build a track record</h2>
              <p className="m-0 mt-2 text-[14.5px] leading-[1.6] text-tx2">
                Every resolved market counts toward your rank, from Bronze 3 up to Gold 1, and the leaderboard shows who calls it best.
              </p>
              <div className="pt-7 flex gap-1.5 items-end justify-between">
                {RANK_KEYS.map((k, i) => (
                  <img key={k} src={rankImages[k]} alt={formatRank(k)} title={formatRank(k)} className="block min-w-0 flex-[0_1_auto]" style={{ width: 34 + i * 4 }} />
                ))}
              </div>
            </section>
          </div>

          {/* Closing call to action */}
          <section aria-labelledby="join" className="pt-10 pb-4 text-center">
            <h2 id="join" className="m-0 text-[clamp(26px,3.4vw,36px)] font-[650] tracking-[-0.03em]">Want in?</h2>
            <p className="m-0 mt-3 mb-7 text-[15.5px] text-tx2">
              Email <a href={INVITE_HREF} className="text-tx font-semibold hover:text-prt">{EMAIL}</a> to ask for an invite.
            </p>
            <InviteButtons center />
          </section>
        </div>
      </main>

      <footer className="relative z-20 border-t border-white/10 bg-black/30 backdrop-blur-sm">
        <div className="max-w-page mx-auto px-6 py-[22px] flex flex-wrap justify-between gap-3.5 text-[12.5px] text-mu">
          <span>© 2026 Pryzm. Pryzm uses virtual currency only.</span>
          <div className="flex gap-5">
            <a href="/terms" className="text-mu hover:text-tx">Terms</a>
            <a href="/privacy" className="text-mu hover:text-tx">Privacy</a>
            <a href={`mailto:${EMAIL}`} className="text-mu hover:text-tx">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
