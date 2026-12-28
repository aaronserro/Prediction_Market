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
  ["quebec-referendum", "POLITICS", "Will Quebec schedule a sovereignty referendum before 2028?", [["Yes", 19], ["No", 81]], 228_500, 365],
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
