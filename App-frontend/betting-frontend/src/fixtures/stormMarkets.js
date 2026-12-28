// Extra fixture markets for /storm-test only, so the landing page's markets stay as they are.
// Same shape as FIXTURE_MARKETS (MarketResponse); prices are cents = PZC = % chance.
// Dates are relative to now, so the data never looks stale.

const DAY = 864e5;
const NOW = Date.now();
const iso = (ms) => new Date(ms).toISOString().slice(0, 19); // LocalDateTime, like the API

// [id, category, title, [[outcome, price], ...], volume in PZC, closes in N days]
const DEFS = [
  ["oilers-pacific", "SPORTS", "Will the Oilers win the Pacific Division?", [["Yes", 46], ["No", 54]], 402_300, 120],
  ["mcdavid-hart", "SPORTS", "Who wins the 2027 Hart Trophy?", [["McDavid", 34], ["MacKinnon", 22], ["Matthews", 14], ["Field", 30]], 918_400, 175],
  ["canadiens-playoffs", "SPORTS", "Will the Canadiens make the 2027 playoffs?", [["Yes", 41], ["No", 59]], 233_900, 110],
  ["senators-wildcard", "SPORTS", "Will the Senators finish in a wild-card spot?", [["Yes", 36], ["No", 64]], 141_200, 112],
  ["canucks-100pts", "SPORTS", "Will the Canucks reach 100 points this season?", [["Yes", 29], ["No", 71]], 196_800, 114],
  ["jets-presidents", "SPORTS", "Will the Jets win the Presidents' Trophy?", [["Yes", 18], ["No", 82]], 187_500, 116],
  ["shai-mvp", "SPORTS", "Who wins the 2027 NBA MVP?", [["Gilgeous-Alexander", 38], ["Jokić", 27], ["Dončić", 12], ["Field", 23]], 1_204_600, 160],
  ["raptors-40-wins", "SPORTS", "Will the Raptors win 40 or more games?", [["Yes", 33], ["No", 67]], 154_700, 104],
  ["jays-al-east", "SPORTS", "Will the Blue Jays win the AL East in 2027?", [["Yes", 24], ["No", 76]], 212_000, 280],
  ["world-cup-2026-host", "SPORTS", "Will a host nation reach the 2026 World Cup semifinals?", [["Yes", 21], ["No", 79]], 688_300, 190],
  ["canada-wc-knockout", "SPORTS", "Will Canada reach the World Cup knockout stage?", [["Yes", 57], ["No", 43]], 774_100, 175],
  ["super-bowl-lxi", "SPORTS", "Super Bowl LXI champion", [["Kansas City", 16], ["Philadelphia", 14], ["Buffalo", 12], ["Field", 58]], 2_480_900, 45],
  ["masters-2027", "SPORTS", "Will Scottie Scheffler win the 2027 Masters?", [["Yes", 22], ["No", 78]], 336_100, 100],
  ["tfc-playoffs", "SPORTS", "Will Toronto FC make the 2027 MLS playoffs?", [["Yes", 31], ["No", 69]], 158_400, 300],
  ["boc-january", "FINANCE", "Will the Bank of Canada hold rates in January?", [["Yes", 71], ["No", 29]], 512_600, 30],
  ["tsx-25k", "FINANCE", "Will the TSX close above 25,000 by March 31?", [["Yes", 48], ["No", 52]], 289_300, 94],
  ["cad-75", "FINANCE", "Will the Canadian dollar trade above 75 US cents in Q1?", [["Yes", 26], ["No", 74]], 174_900, 94],
  ["btc-150k", "FINANCE", "Will Bitcoin trade above $150K before July?", [["Yes", 32], ["No", 68]], 1_602_300, 185],
  ["gas-150", "FINANCE", "Will Toronto gas average under $1.50/L in February?", [["Yes", 63], ["No", 37]], 166_200, 60],
  ["canada-cpi-2", "FINANCE", "Will Canadian CPI come in under 2% for January?", [["Yes", 44], ["No", 56]], 132_800, 50],
  ["ontario-election", "POLITICS", "Which party wins the next Ontario election?", [["PC", 52], ["Liberal", 28], ["NDP", 17], ["Other", 3]], 845_000, 330],
  ["federal-poll-lead", "POLITICS", "Who leads the federal polling average on March 1?", [["Conservative", 47], ["Liberal", 45], ["Other", 8]], 391_700, 64],
  ["quebec-vote-2028", "POLITICS", "Will Quebec schedule a sovereignty referendum before 2028?", [["Yes", 19], ["No", 81]], 228_500, 365],
  ["gta-transit-line", "OTHER", "Will the Eglinton Crosstown open before June?", [["Yes", 39], ["No", 61]], 307_400, 155],
  ["toronto-snow", "OTHER", "Will Toronto get 30 cm of snow in a single day this winter?", [["Yes", 23], ["No", 77]], 184_100, 80],
  ["iphone-fold-price", "TECHNOLOGY", "Will a foldable iPhone launch under $2,000 USD?", [["Yes", 35], ["No", 65]], 419_900, 270],
  ["ai-model-release", "TECHNOLOGY", "Which lab releases the top-ranked AI model in Q1?", [["OpenAI", 33], ["Google", 31], ["Anthropic", 26], ["Other", 10]], 1_118_200, 94],
  ["drake-grammy", "ENTERTAINMENT", "Will Drake win a Grammy at the 2027 ceremony?", [["Yes", 14], ["No", 86]], 266_700, 40],
  ["oscars-best-picture", "ENTERTAINMENT", "Will a Canadian film be nominated for Best Picture?", [["Yes", 17], ["No", 83]], 143_500, 25],
  ["weeknd-tour", "ENTERTAINMENT", "Will The Weeknd announce a stadium tour in 2027?", [["Yes", 58], ["No", 42]], 198_300, 200],
];

/** Shape of GET /api/v1/markets (MarketResponse[]). */
export const STORM_MARKETS = DEFS.map(([id, category, title, outcomes, , endIn]) => ({
  id,
  title,
  description: null,
  category,
  outcomes: outcomes.map(([label], i) => ({ id: `${id}-o${i}`, label })),
  startDate: iso(NOW - 40 * DAY),
  endDate: iso(NOW + endIn * DAY),
  resolutionSource: null,
  status: "ACTIVE",
  createdAt: iso(NOW - 40 * DAY),
  active: true,
}));

/** Current price per outcome, keyed by market then outcome id. */
export const STORM_PRICES = Object.fromEntries(
  DEFS.map(([id, , , outcomes]) => [id, Object.fromEntries(outcomes.map(([, p], i) => [`${id}-o${i}`, p]))])
);

/** Total PZC traded per market (no trade history needed for cards). */
export const STORM_VOLUME = Object.fromEntries(DEFS.map(([id, , , , volume]) => [id, volume]));

/* ── sample trade history (shape of GET /api/v1/trades/{marketId}) ───── */
// These markets have no real trades, so this generates a stable history per market:
// seeded by its id (the same on every load), drifting to land exactly on today's
// prices. Each snapshot has one trade per outcome at the same moment, with prices
// that add up to 100, so multi-outcome charts always sum to 100.

const USERS = ["northbay", "priya.k", "tdot_trader", "hab_fan", "lakeshore", "quietbull", "oilersfaithful", "dk_research", "snowbird", "bayst_bets", "the_6ix_edge", "kmac", "sable", "j.chen", "halifax_hal", "odd_lot"];
const SNAPSHOTS = 200; // dense enough that charts move smoothly rather than in steps
const AGE_DAYS = 40;

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function rng(seed) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whole numbers, each at least 1, that add up to exactly 100 (largest remainder). */
function toHundred(values) {
  const sum = values.reduce((s, v) => s + v, 0) || 1;
  const raw = values.map((v) => Math.max(1, (v / sum) * 100));
  const scale = 100 / raw.reduce((s, v) => s + v, 0);
  const exact = raw.map((v) => v * scale);
  const out = exact.map((v) => Math.max(1, Math.floor(v)));
  let left = 100 - out.reduce((s, v) => s + v, 0);
  const order = exact.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left !== 0 && k < order.length * 4; k++) {
    const i = order[k % order.length][1];
    if (left > 0) { out[i]++; left--; } else if (out[i] > 1) { out[i]--; left++; }
  }
  return out;
}

function sampleTrades([id, , title, outcomes, volume]) {
  const r = rng(hash(id));
  const target = outcomes.map(([, p]) => p);
  // Start somewhere plausible away from today's price, then random-walk toward it.
  let values = target.map((p) => Math.max(2, p + (r() - 0.5) * Math.max(8, p * 0.6)));
  const snapshots = [];
  for (let k = 0; k < SNAPSHOTS; k++) {
    const f = k / (SNAPSHOTS - 1);
    values = values.map((v, i) => {
      // Per-step noise shrinks with more snapshots so the overall wander stays the same.
      const pull = (target[i] - v) * (0.013 + 0.16 * f ** 4);
      return Math.max(1, v + pull + (r() - 0.5) * Math.max(2, target[i] * 0.12) * 0.57 * (1 - 0.75 * f));
    });
    // Blend into today's prices over the last few snapshots so the line lands without a jump.
    const tail = Math.max(0, (k - (SNAPSHOTS - 8)) / 7);
    const prices = k === SNAPSHOTS - 1 ? target : toHundred(values.map((v, i) => v + (target[i] - v) * tail));
    // Bunched toward the present, last snapshot about an hour ago.
    const at = NOW - AGE_DAYS * DAY + (AGE_DAYS * DAY - 36e5) * f ** 0.6;
    snapshots.push({ at, prices });
  }
  const trades = [];
  let weight = 0;
  snapshots.forEach(({ at, prices }, k) => {
    outcomes.forEach(([label], i) => {
      const w = (0.3 + r() * r() * 4) / 3;
      weight += w * prices[i];
      trades.push({
        id: `${id}-s${k}-${i}`, marketId: id, marketTitle: title, outcomeId: `${id}-o${i}`, outcomeName: label,
        user: USERS[Math.floor(r() * USERS.length)], quantity: w, pricePerShare: prices[i], totalAmount: 0,
        side: r() < 0.7 ? "BUY" : "SELL", createdAt: iso(at - i * 1000),
      });
    });
  });
  // Scale quantities so the total traded matches the market's volume.
  const scale = volume / (weight || 1);
  trades.forEach((t) => {
    t.quantity = Math.max(5, Math.round((t.quantity * scale) / 5) * 5);
    t.totalAmount = t.quantity * t.pricePerShare;
  });
  return trades;
}

/** Shape of GET /api/v1/trades/{marketId}, keyed by market. Sample data. */
export const STORM_TRADES = Object.fromEntries(DEFS.map((d) => [d[0], sampleTrades(d)]));
