// Landing page for signed-out visitors. Styled after the desktop mockup in
// public/storm/pryzm-redesign.png: dark indigo with soft colour glows, a large
// uppercase headline, an iridescent main button, example market cards and a
// probability chart. Every market on this page is a labelled example, not live data.
import { Link } from "react-router-dom";
import rankImages, { RANK_KEYS, formatRank } from "../lib/rankImages.js";

const EMAIL = "pryzmcompany@gmail.com";
const INVITE_HREF = `mailto:${EMAIL}?subject=${encodeURIComponent("Pryzm invite request")}`;

// Mockup palette.
const C = {
  bg: "#0c0e1b",
  card: "rgba(23,25,43,0.72)",
  line: "rgba(255,255,255,0.09)",
  teal: "#5fd9d6",
  violet: "#8f74f7",
  coral: "#f2647a",
  amber: "#f5aa4c",
};
const IRIDESCENT = "linear-gradient(100deg,#7be6df 0%,#a891fa 42%,#f4a6c8 70%,#f9cf73 100%)";

const card = "rounded-2xl border border-white/[0.09] bg-[rgba(23,25,43,0.72)] backdrop-blur-sm";
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a891fa] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0e1b]";

const EXAMPLES = [
  { q: "Will the Oilers win the Pacific Division?", yes: 46, vol: "48.2K", icon: "puck", spark: [40, 44, 41, 47, 45, 43, 48, 46, 44, 46], color: C.teal },
  { q: "Will Canada's inflation be under 2.5% in June 2027?", yes: 61, vol: "31.7K", icon: "bars", spark: [52, 50, 55, 58, 54, 57, 63, 60, 59, 61], color: C.violet },
  { q: "Will a crewed Moon landing happen before 2028?", yes: 23, vol: "22.9K", icon: "rocket", spark: [34, 31, 33, 28, 30, 26, 27, 24, 25, 23], color: C.coral },
];

const STEPS = [
  { title: "Get your invite", text: `Email ${EMAIL}. Once you're approved, you create your account and trade with PZC, Pryzm's play-money currency.` },
  { title: "Pick a market", text: "Each market asks a question about the future and lists the possible outcomes." },
  { title: "Buy shares in an outcome", text: "Shares cost 0.01 to 0.99 PZC, and the price is the market's chance: 0.46 means 46%. Sell any time before it closes." },
  { title: "Get paid when it resolves", text: "When the result is official, each winning share pays 1.00 PZC. The other outcomes pay nothing." },
];

// Yes price of the example Oilers market over a season, in cents.
const SERIES = [46, 45, 47, 44, 43, 46, 48, 47, 50, 49, 52, 51, 54, 53, 52, 55, 57, 56, 58, 57, 59, 58, 60, 61, 60];

function Icon({ name }) {
  const common = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  if (name === "puck") return <svg {...common}><ellipse cx="12" cy="9" rx="8" ry="3.5" /><path d="M4 9v5c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V9" /></svg>;
  if (name === "bars") return <svg {...common}><path d="M5 20V11M12 20V5M19 20v-6" /></svg>;
  return <svg {...common}><path d="M12 3c3 2 5 5.5 5 9.5L15 16H9l-2-3.5C7 8.5 9 5 12 3Z" /><circle cx="12" cy="10" r="1.6" /><path d="M9.5 19.5 12 17l2.5 2.5" /></svg>;
}

function Ring({ yes, color, children }) {
  const r = 27;
  const len = 2 * Math.PI * r;
  return (
    <div className="relative w-[68px] h-[68px] flex-none">
      <svg viewBox="0 0 68 68" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="34" cy="34" r={r} fill="none" stroke={C.coral} strokeOpacity="0.55" strokeWidth="5" />
        <circle cx="34" cy="34" r={r} fill="none" stroke={color === C.coral ? C.teal : color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(yes / 100) * len} ${len}`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-white/85">{children}</span>
    </div>
  );
}

function Spark({ data, color }) {
  const w = 96, h = 30;
  const min = Math.min(...data), max = Math.max(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 3 - ((v - min) / (max - min || 1)) * (h - 6)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const id = `sp-${color.slice(1)}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-24 h-[30px]" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${w} ${h} L0 ${h} Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function ExampleCard({ m }) {
  return (
    <article className={`${card} p-5 flex flex-col`}>
      <span className="w-10 h-10 rounded-full flex items-center justify-center text-[#0c0e1b]" style={{ background: m.color }}>
        <Icon name={m.icon} />
      </span>
      <h3 className="m-0 mt-4 text-[17px] font-semibold leading-snug tracking-[-0.01em] text-white min-h-[2.75em]">{m.q}</h3>
      <div className="mt-4 flex items-center gap-4">
        <Ring yes={m.yes} color={m.color}><Icon name={m.icon} /></Ring>
        <div className="text-[19px] font-semibold leading-tight tracking-[-0.01em]">
          <div style={{ color: C.teal }}>Yes {m.yes}%</div>
          <div style={{ color: C.coral }}>No {100 - m.yes}%</div>
        </div>
      </div>
      <div className="mt-5 pt-4 border-t border-white/[0.09] flex items-end justify-between gap-3">
        <div>
          <div className="text-[13px] text-white/55">Volume</div>
          <div className="text-[20px] font-semibold tracking-[-0.02em] text-white">{m.vol} <span className="text-[13px] font-medium text-white/55">PZC</span></div>
        </div>
        <Spark data={m.spark} color={m.color} />
      </div>
    </article>
  );
}

function ProbabilityChart({ w = 640, h = 260, className = "" }) {
  const l = 44, r = 14, t = 14, b = 30;
  const x = (i) => l + (i / (SERIES.length - 1)) * (w - l - r);
  const y = (v) => t + (1 - v / 100) * (h - t - b);
  const line = (vals) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const yesD = line(SERIES);
  const noD = line(SERIES.map((v) => 100 - v));
  const last = SERIES.length - 1;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={`w-full h-auto ${className}`} role="img" aria-label="Example chart: the Yes price rises from 46% to 60% over the season while No falls from 54% to 40%.">
      <defs>
        <linearGradient id="yesFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.teal} stopOpacity="0.28" />
          <stop offset="1" stopColor={C.teal} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}>
          <line x1={l} x2={w - r} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.08)" />
          <text x={l - 10} y={y(v) + 4} textAnchor="end" fontSize="12" fill="rgba(255,255,255,0.5)">{v}%</text>
        </g>
      ))}
      <path d={`${yesD} L${x(last)} ${y(0)} L${x(0)} ${y(0)} Z`} fill="url(#yesFill)" />
      <path d={noD} fill="none" stroke={C.coral} strokeWidth="2.2" strokeLinejoin="round" />
      <path d={yesD} fill="none" stroke={C.teal} strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx={x(0)} cy={y(SERIES[0])} r="5" fill={C.bg} stroke={C.violet} strokeWidth="2.4" />
      <text x={x(0) + 10} y={y(SERIES[0]) + 24} fontSize="12" fill="#cbbffc">You buy Yes at 0.46</text>
      <circle cx={x(last)} cy={y(SERIES[last])} r="5" fill={C.teal} />
      <circle cx={x(last)} cy={y(100 - SERIES[last])} r="5" fill={C.coral} />
      <text x={l} y={h - 8} fontSize="12" fill="rgba(255,255,255,0.5)">October</text>
      <text x={w - r} y={h - 8} textAnchor="end" fontSize="12" fill="rgba(255,255,255,0.5)">Now</text>
    </svg>
  );
}

export default function LandingPage() {
  return (
    <div className="relative isolate overflow-hidden min-h-[calc(100vh-60px)] text-white" style={{ background: C.bg }}>
      {/* Colour glows, as in the mockup: teal top right, violet on the left. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-[260px] right-[-180px] w-[760px] h-[620px] rounded-full opacity-[0.22] blur-[120px]" style={{ background: C.teal }} />
        <div className="absolute top-[420px] -left-[260px] w-[620px] h-[700px] rounded-full opacity-[0.20] blur-[130px]" style={{ background: C.violet }} />
        <div className="absolute top-[1500px] right-[-200px] w-[560px] h-[560px] rounded-full opacity-[0.12] blur-[130px]" style={{ background: C.coral }} />
      </div>

      <main className="max-w-[1120px] mx-auto px-5 sm:px-6">
        {/* Hero */}
        <section className="pt-[clamp(24px,4vw,40px)] pb-[clamp(56px,8vw,88px)] text-center">
          {/* The logo, centred. Its navy background is blended away (screen) and its edges faded out. */}
          <img
            src="/pryzm-logo-hero.jpg"
            alt=""
            width="1100"
            height="1100"
            className="block mx-auto w-[clamp(220px,30vw,360px)] h-auto mix-blend-screen [mask-image:radial-gradient(closest-side,#000_62%,transparent)] -mb-[clamp(10px,2vw,24px)]"
          />
          <h1 className="m-0 mx-auto max-w-[20ch] text-[clamp(32px,6vw,66px)] font-[800] uppercase leading-[1.02] tracking-[-0.025em]">
            Call what happens next. Prove you saw it coming.
          </h1>
          <p className="m-0 mx-auto mt-6 max-w-[52ch] text-[clamp(16px,1.6vw,19px)] leading-[1.55] text-white/70">
            Pryzm is an invite-only prediction market for sports, politics, finance and more. You trade with play money, so the only
            thing at stake is your track record.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <a href={INVITE_HREF} className={`h-12 px-6 rounded-xl flex items-center text-[15px] font-semibold text-[#141428] hover:brightness-110 active:scale-[0.97] transition ${focus}`} style={{ background: IRIDESCENT }}>
              Request an invite
            </a>
            <a href="#how" className={`h-12 px-6 rounded-xl flex items-center text-[15px] font-semibold border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] transition ${focus}`}>
              How it works
            </a>
          </div>
          <p className="m-0 mt-5 text-[14px] text-white/50">
            Or email <a href={INVITE_HREF} className="text-white/80 underline decoration-white/30 underline-offset-4 hover:text-white">{EMAIL}</a>
          </p>
        </section>

        {/* Example markets */}
        <section aria-labelledby="examples">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 id="examples" className="m-0 text-[15px] font-medium text-white/60">Example markets</h2>
            <span className="text-[13px] text-white/40">Illustrations, not live prices</span>
          </div>
          <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))]">
            {EXAMPLES.map((m) => <ExampleCard key={m.q} m={m} />)}
          </div>
        </section>

        {/* How it works */}
        <section id="how" aria-labelledby="how-h" className="scroll-mt-24 pt-[clamp(72px,9vw,112px)]">
          <h2 id="how-h" className="m-0 text-[clamp(26px,3.2vw,36px)] font-bold tracking-[-0.025em]">How Pryzm works</h2>
          <ol className="m-0 mt-8 p-0 list-none grid gap-x-8 gap-y-10 grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))]">
            {STEPS.map((s, i) => (
              <li key={s.title} className="pt-5 border-t border-white/[0.12]">
                <span className="block text-[15px] font-semibold bg-clip-text text-transparent w-fit" style={{ backgroundImage: IRIDESCENT }} aria-hidden="true">Step {i + 1}</span>
                <h3 className="m-0 mt-2 text-[18px] font-semibold tracking-[-0.01em]">{s.title}</h3>
                <p className="m-0 mt-2 text-[15px] leading-[1.6] text-white/65">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Worked trade, with the chart */}
        <section aria-labelledby="trade" className="pt-[clamp(72px,9vw,112px)]">
          <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
            <div className={`${card} p-5 sm:p-6`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="trade" className="m-0 text-[18px] font-semibold tracking-[-0.01em]">A trade, start to finish</h2>
                <span className="text-[13px] text-white/45">Example market</span>
              </div>
              <p className="m-0 mt-1 text-[14px] text-white/55">Will the Oilers win the Pacific Division?</p>
              <div className="mt-4">
                <ProbabilityChart className="hidden sm:block" />
                <ProbabilityChart w={330} h={240} className="block sm:hidden" />
              </div>
              <div className="mt-2 flex gap-5 text-[13px] text-white/60">
                <span className="flex items-center gap-2"><i className="w-2.5 h-2.5 rounded-full" style={{ background: C.teal }} />Yes</span>
                <span className="flex items-center gap-2"><i className="w-2.5 h-2.5 rounded-full" style={{ background: C.coral }} />No</span>
              </div>
            </div>

            <div className={`${card} p-5 sm:p-6 flex flex-col`}>
              <p className="m-0 text-[15px] leading-[1.6] text-white/70">
                Yes trades at 0.46 PZC. You think the Oilers' chances are better than 46%.
              </p>
              <dl className="m-0 mt-5 divide-y divide-white/[0.09] border-y border-white/[0.09] text-[15px]">
                <div className="flex justify-between gap-4 py-3.5"><dt className="text-white/65">You buy 10 Yes shares at 0.46</dt><dd className="m-0 font-semibold tabular-nums">−4.60</dd></div>
                <div className="flex justify-between gap-4 py-3.5"><dt className="text-white/65">If they win, each pays 1.00</dt><dd className="m-0 font-semibold tabular-nums" style={{ color: C.teal }}>+10.00</dd></div>
                <div className="flex justify-between gap-4 py-3.5"><dt className="text-white/65">If they don't</dt><dd className="m-0 font-semibold tabular-nums" style={{ color: C.coral }}>0.00</dd></div>
                <div className="flex justify-between gap-4 py-3.5"><dt className="text-white/65">Or sell now at 0.60</dt><dd className="m-0 font-semibold tabular-nums" style={{ color: C.amber }}>+1.40 profit</dd></div>
              </dl>
              <p className="m-0 mt-4 text-[13px] text-white/45">All amounts in PZC, Pryzm's play money.</p>
            </div>
          </div>

          {/* Three facts, in the place of the mockup's stat tiles */}
          <div className="mt-4 grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))]">
            {[
              ["Membership", "Invite only"],
              ["Currency", "Play money (PZC)"],
              ["A winning share pays", "1.00 PZC"],
            ].map(([label, value]) => (
              <div key={label} className={`${card} px-5 py-4`}>
                <div className="text-[13px] text-white/55">{label}</div>
                <div className="mt-1 text-[22px] font-semibold tracking-[-0.02em]">{value}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Track record */}
        <section aria-labelledby="ranks" className="pt-[clamp(72px,9vw,112px)] grid gap-8 md:grid-cols-[1fr_1.2fr] items-center">
          <div>
            <h2 id="ranks" className="m-0 text-[clamp(24px,2.8vw,32px)] font-bold tracking-[-0.025em]">Build a track record</h2>
            <p className="m-0 mt-3 max-w-[46ch] text-[15.5px] leading-[1.6] text-white/65">
              Every resolved market counts toward your rank, from Bronze 3 up to Gold 1, and the leaderboard shows who calls it best.
            </p>
          </div>
          <div className="flex gap-1.5 items-end justify-between">
            {RANK_KEYS.map((k, i) => (
              <img key={k} src={rankImages[k]} alt={formatRank(k)} title={formatRank(k)} className="block min-w-0 flex-[0_1_auto]" style={{ width: 34 + i * 4 }} />
            ))}
          </div>
        </section>

        {/* Closing call to action */}
        <section aria-labelledby="join" className="py-[clamp(80px,10vw,128px)] text-center">
          <h2 id="join" className="m-0 text-[clamp(28px,4vw,44px)] font-[800] uppercase tracking-[-0.02em]">Want in?</h2>
          <p className="m-0 mt-3 text-[16px] text-white/65">
            Email <a href={INVITE_HREF} className="text-white font-semibold underline decoration-white/30 underline-offset-4">{EMAIL}</a> and tell us a little about yourself.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <a href={INVITE_HREF} className={`h-12 px-6 rounded-xl flex items-center text-[15px] font-semibold text-[#141428] hover:brightness-110 active:scale-[0.97] transition ${focus}`} style={{ background: IRIDESCENT }}>
              Request an invite
            </a>
            <Link to="/login" className={`h-12 px-6 rounded-xl flex items-center text-[15px] font-semibold border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] transition ${focus}`}>
              Member log in
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.08]">
        <div className="max-w-[1120px] mx-auto px-5 sm:px-6 py-6 flex flex-wrap justify-between gap-3.5 text-[13px] text-white/50">
          <span>© 2026 Pryzm. Play money only.</span>
          <div className="flex gap-5">
            <a href="/terms" className="hover:text-white">Terms</a>
            <a href="/privacy" className="hover:text-white">Privacy</a>
            <a href={`mailto:${EMAIL}`} className="hover:text-white">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
