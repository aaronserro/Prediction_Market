import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { MarketTicket } from "../../src/components/MarketTicket";
import { ApiFailure, Avatar, Badge, Button, Card, EmptyState, LoadingState, PageScreen, Txt, UnderlineTabs } from "../../src/components/ui";
import { ago, cpt, DAY, dstr, fmt, hash, isBin, rng, series, TODAY } from "../../src/data/pryzm";
import { openMarket, posRow, reviewTrade } from "../../src/lib/market";
import { clipHistory, closeDate, OddsRange, rangeStart, tradeHistory, tradeTime } from "../../src/lib/odds";
import { useQuote } from "../../src/lib/useQuote";
import { apiErrorMessage } from "../../src/services/api/client";
import { categoryLabel, formatApiDate, formatPzc } from "../../src/services/api/mobileData";
import { useStore } from "../../src/store/AppStore";
import { fontFamily, seriesColors } from "../../src/theme";
import type { MarketResponse } from "../../src/types/api";

const DEFAULT_SHARES = 25;
const TRADES_SHOWN = 20;
const MAX_CHART_PAGES = 10;
const FIXTURE_ACTIVITY_EPOCH = 1_800_000_000_000;

export default function MarketDetail() {
  const { id, outcome } = useLocalSearchParams<{ id: string; outcome?: string }>();
  const initialOutcome = Math.max(0, Number(outcome) || 0);
  const {
    c, px, pos, watch, feed, myComments, setMyComments, toggleWatch, openSheet, flash,
    bal, markets, user, comments, leaderboardUsers, marketById, fixtureDataEnabled,
  } = useStore();
  const [range, setRange] = useState<OddsRange>("1W");
  const [dTab, setDTab] = useState("Rules");
  const [sel, setSel] = useState(initialOutcome);
  const [shares, setShares] = useState(DEFAULT_SHARES);
  const [bookSide, setBookSide] = useState(0);
  const [comment, setComment] = useState("");
  const [, tick] = useState(0);

  // Re-render "ago" labels in the activity tab.
  useEffect(() => {
    if (!fixtureDataEnabled) return;
    const iv = setInterval(() => tick((x) => x + 1), 5000);
    return () => clearInterval(iv);
  }, [fixtureDataEnabled]);

  const m = marketById(id);
  if (!fixtureDataEnabled) return <ProductionMarketDetail id={id} initialOutcome={initialOutcome} />;
  if (!m || !user) return <PageScreen title="Market"><Txt center style={{ marginTop: 40 }}>Market not found.</Txt></PageScreen>;

  const p = px[m.id], bin = isBin(m), colors = seriesColors(c);
  const outs = m.o.map((x, i) => ({ label: x[0], p: p[i], bid: Math.max(1, p[i] - 1), color: bin ? (i === 0 ? c.yes : c.no) : colors[i], vol: cpt((m.vol * p[i]) / 100) }));
  const s = Math.min(sel, outs.length - 1);

  const days = { "1D": 1, "1W": 6, "1M": 30, ALL: m.age }[range];
  const history = (i: number) => series(hash(m.id) + days + i * 17, p[i], 27, p[i] > 20 ? 4 : 1.5)
    .map((value, k, all) => ({ t: TODAY - days * DAY * (1 - k / (all.length - 1)), p: value }));
  const cost = shares * p[s];

  const bo = bin ? bookSide : s, bp = outs[bo], r = rng(hash(m.id) + days + bo * 7);
  const book = (side: "ask" | "bid") =>
    Array.from({ length: 5 }, (_, k) => {
      const price = side === "ask" ? bp.p + 4 - k : bp.bid - k;
      const qty = Math.round(200 + r() * 1800);
      return { price, qty, total: qty * price };
    }).filter((x) => x.price > 0 && x.price < 100);
  const asks = book("ask"), bids = book("bid"), maxQ = Math.max(...asks.concat(bids).map((x) => x.qty));
  const spread = asks.length && bids.length ? asks[asks.length - 1].price - bids[0].price : 0;

  const hold = pos.filter((x) => x.mid === m.id).map((x) => posRow(x, px, c, markets)).filter((row) => row !== null);
  const watched = watch.includes(m.id);
  const cm = [
    ...myComments.filter((x) => x.mid === m.id),
    ...comments.map(([commentUser, oi, a, text]) => ({ user: commentUser, ago: a, text, oi: Math.min(oi, outs.length - 1) })),
  ];
  const act = feed
    .filter((t) => t.mid === m.id)
    .concat(leaderboardUsers.slice(0, 6).map((u, k) => ({ id: "s" + k, user: u, mid: m.id, oi: k % Math.min(outs.length, 2), side: (k % 3 === 1 ? "SELL" : "BUY") as "BUY" | "SELL", qty: [50, 120, 10, 300, 25, 80][k], price: 0, at: FIXTURE_ACTIVITY_EPOCH - [4, 9, 15, 22, 38, 61][k] * 60000 })))
    .slice(0, 10);
  const related = markets.filter((x) => x.cat === m.cat && x.id !== m.id).slice(0, 3);

  const postComment = () => {
    if (!comment.trim()) return;
    const mine = pos.find((x) => x.mid === m.id);
    setMyComments([{ mid: m.id, user: user.name, ago: "now", text: comment.trim(), oi: mine ? mine.oi : 0 }, ...myComments]);
    setComment("");
  };

  const BookRow = ({ x, ask }: { x: { price: number; qty: number; total: number }; ask: boolean }) => (
    <View style={{ flexDirection: "row", paddingVertical: 6, paddingHorizontal: 16 }}>
      <View style={{ position: "absolute", right: 0, top: 1, bottom: 1, width: `${(x.qty / maxQ) * 70}%`, backgroundColor: ask ? c.nos : c.yess }} />
      <Txt s={12.5} w={600} mono c={ask ? c.no : c.yes} style={{ flex: 1 }}>{x.price}</Txt>
      <Txt s={12.5} mono style={{ flex: 1, textAlign: "right" }}>{fmt(x.qty)}</Txt>
      <Txt s={12.5} mono c={c.mu} style={{ flex: 1, textAlign: "right" }}>{fmt(x.total)}</Txt>
    </View>
  );

  return (
    <MarketTicket
      category={m.cat}
      status={m.up ? "Upcoming" : "Live"}
      title={m.title}
      meta={`Closes ${dstr(m.end, true)}   ·   ${fmt(m.vol)} PZC volume`}
      outcomes={outs.map((o, i) => ({ id: `${m.id}:${i}`, label: o.label, price: o.p, priceText: String(o.p) }))}
      selected={s}
      onSelect={setSel}
      range={range}
      onRange={setRange}
      history={history(bin ? 0 : s)}
      historyMessage=""
      compare={bin ? undefined : outs.slice(0, 4).flatMap((o, i) => (i === s ? [] : [{ label: o.label, color: o.color, price: o.p, points: history(i) }]))}
      shares={shares}
      onShares={setShares}
      available={`${fmt(bal)} PZC available`}
      total={`${fmt(cost)} PZC`}
      notice={cost > bal ? "Insufficient balance." : null}
      canReview={cost <= bal}
      closedLabel={m.up ? `Trading opens ${dstr(m.up - 36)}` : undefined}
      onReview={() => reviewTrade(m.id, s, shares)}
      source={m.src}
      rules={m.desc}
      watched={watched}
      onWatch={() => toggleWatch(m.id)}
      onShare={() => flash("Link copied to clipboard")}
    >
      {!!m.up && (
        <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, backgroundColor: c.ams }}>
          <Txt s={13.5} w={550} c={c.amt}>Trading opens {dstr(m.up - 36, true)}. Add it to your watchlist to get notified.</Txt>
        </View>
      )}

      {hold.length > 0 && (
        <Card style={{ overflow: "hidden" }}>
          <Txt s={13} c={c.mu} style={{ paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd }}>Your position</Txt>
          {hold.map((h) => (
            <View key={h.oi} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 16 }}>
              <Badge label={h.side} bg={h.sideBg} color={h.sideColor} />
              <View style={{ flex: 1 }}>
                <Txt s={12.5} mono>{h.qtyFmt} sh · avg {h.avg}</Txt>
                <Txt s={12.5} mono w={600} c={h.plColor}>{h.pl} ({h.plPct})</Txt>
              </View>
              <Button label="Sell" onPress={() => openSheet(m.id, h.oi, "SELL")} bg={c.sf} color={c.tx} border={c.bd2} h={34} s={13.5} radius={9} style={{ paddingHorizontal: 14 }} />
            </View>
          ))}
        </Card>
      )}

      <Card style={{ overflow: "hidden" }}>
        <View style={{ flexDirection: "row", gap: 10, paddingVertical: 10, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd, backgroundColor: c.sf2 }}>
          <Txt s={11.5} w={500} c={c.mu} style={{ flex: 1 }}>Outcome</Txt>
          <Txt s={11.5} w={500} c={c.mu} style={{ width: 56, textAlign: "right" }}>Chance</Txt>
          <View style={{ width: 128 }} />
        </View>
        {outs.map((o, i) => {
          const on = i === s && !bin;
          return (
            <Pressable key={o.label} onPress={() => setSel(i)} style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd, backgroundColor: on ? c.sf2 : "transparent", borderLeftWidth: on ? 3 : 0, borderLeftColor: c.pr, paddingLeft: on ? 13 : 16 }}>
              <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 9 }}>
                <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: o.color }} />
                <View style={{ minWidth: 0, flex: 1 }}>
                  <Txt s={14} w={600} numberOfLines={1}>{o.label}</Txt>
                  <Txt s={11} c={c.mu}><Txt s={11} mono c={c.mu}>{o.vol}</Txt> vol</Txt>
                </View>
              </View>
              <Txt s={16} w={600} mono ls={-0.03} style={{ width: 56, textAlign: "right" }}>{o.p}%</Txt>
              <View style={{ width: 128, flexDirection: "row", gap: 6 }}>
                <Pressable disabled={!!m.up} onPress={() => reviewTrade(m.id, i, shares)} style={{ flex: 1, height: 36, borderRadius: 8, backgroundColor: c.yess, alignItems: "center", justifyContent: "center" }}>
                  <Txt s={12.5} w={600} c={c.yes}>Buy <Txt s={12.5} mono c={c.yes}>{o.p}</Txt></Txt>
                </Pressable>
                <Pressable onPress={() => openSheet(m.id, i, "SELL")} style={{ flex: 1, height: 36, borderRadius: 8, backgroundColor: c.nos, alignItems: "center", justifyContent: "center" }}>
                  <Txt s={12.5} w={600} c={c.no}>Sell <Txt s={12.5} mono c={c.no}>{o.bid}</Txt></Txt>
                </Pressable>
              </View>
            </Pressable>
          );
        })}
      </Card>

      <Card style={{ overflow: "hidden" }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 12, paddingHorizontal: 16 }}>
          <Txt s={15} w={620} ls={-0.02}>Order book</Txt>
          <Txt s={11.5} mono c={c.mu}>Spread {spread}</Txt>
        </View>
        <UnderlineTabs
          h={40} s={13}
          items={bin ? outs.map((o) => ({ label: "Trade " + o.label, color: o.color })) : [{ label: "Trade " + outs[s].label }]}
          value={"Trade " + outs[bo].label}
          onChange={(l) => bin && setBookSide(outs.findIndex((o) => "Trade " + o.label === l))}
        />
        <View style={{ flexDirection: "row", paddingVertical: 8, paddingHorizontal: 16 }}>
          {["PRICE", "SHARES", "TOTAL"].map((h, i) => <Txt key={h} s={11} w={500} ls={0.02} c={c.mu} style={{ flex: 1, textAlign: i ? "right" : "left" }}>{h}</Txt>)}
        </View>
        {asks.map((x) => <BookRow key={"a" + x.price} x={x} ask />)}
        <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, paddingHorizontal: 16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.bd, backgroundColor: c.sf2 }}>
          <Txt s={12} w={500} mono c={c.tx2}>Last {bp.p}</Txt>
          <Txt s={12} w={500} mono c={c.tx2}>Spread {spread}</Txt>
        </View>
        {bids.map((x) => <BookRow key={"b" + x.price} x={x} ask={false} />)}
        <View style={{ height: 8 }} />
      </Card>

      <Card style={{ overflow: "hidden" }}>
        <UnderlineTabs items={[{ label: "Rules" }, { label: "Comments", count: cm.length + 44 }, { label: "Activity" }]} value={dTab} onChange={setDTab} />
        {dTab === "Rules" && (
          <View style={{ padding: 16, gap: 16 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12, padding: 14, borderRadius: 12, backgroundColor: c.sf2 }}>
              {[["Closes", dstr(m.end, true)], ["Created", dstr(-m.age, true)], ["Outcomes", String(outs.length)], ["Resolution source", m.src]].map(([k, v]) => (
                <View key={k} style={{ width: "50%", paddingRight: 8 }}>
                  <Txt s={11.5} c={c.mu} style={{ marginBottom: 2 }}>{k}</Txt>
                  <Txt s={13.5} w={550}>{v}</Txt>
                </View>
              ))}
            </View>
            <View style={{ gap: 8 }}>
              {["Market resolves based on official results", "Trades execute instantly at displayed prices", "Winning shares pay out 1.00 PZC each"].map((t) => (
                <View key={t} style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ width: 5, height: 5, marginTop: 7, backgroundColor: c.am, transform: [{ rotate: "45deg" }] }} />
                  <Txt s={13.5} c={c.tx2}>{t}</Txt>
                </View>
              ))}
            </View>
          </View>
        )}
        {dTab === "Comments" && (
          <View style={{ paddingVertical: 14, paddingHorizontal: 16 }}>
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
              <TextInput value={comment} onChangeText={setComment} placeholder="Add a comment" placeholderTextColor={c.mu} onSubmitEditing={postComment} style={{ flex: 1, minWidth: 0, height: 42, borderRadius: 10, borderWidth: 1, borderColor: c.bd2, backgroundColor: c.sf, color: c.tx, paddingHorizontal: 12, fontSize: 14, fontFamily: fontFamily(400) }} />
              <Button label="Post" onPress={postComment} disabled={!comment.trim()} bg={c.pr} color="#fff" h={42} s={14} radius={10} style={{ paddingHorizontal: 14 }} />
            </View>
            {cm.map((x, i) => {
              const posBg = bin ? (x.oi === 0 ? c.yess : c.nos) : c.prs, posColor = bin ? (x.oi === 0 ? c.yes : c.no) : c.prt;
              return (
                <View key={i} style={{ flexDirection: "row", gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: c.bd }}>
                  <Avatar name={x.user} size={30} s={12.5} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                      <Txt s={12.5} w={600}>{x.user}</Txt>
                      <Badge label={"Holds " + outs[x.oi].label} bg={posBg} color={posColor} s={11} style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5 }} />
                      <Txt s={12.5} c={c.mu}>{x.ago}</Txt>
                    </View>
                    <Txt s={13.5} lh={1.5} c={c.tx2} style={{ marginTop: 3 }}>{x.text}</Txt>
                  </View>
                </View>
              );
            })}
          </View>
        )}
        {dTab === "Activity" && (
          <View style={{ paddingTop: 4, paddingHorizontal: 16, paddingBottom: 8 }}>
            {act.map((t) => {
              const buy = t.side === "BUY", o = outs[t.oi];
              return (
                <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.bd }}>
                  <Avatar name={t.user} size={26} s={11.5} />
                  <Txt s={13.5} style={{ flex: 1, minWidth: 0 }}>
                    <Txt s={13.5} w={600}>{t.user}</Txt> <Txt s={13.5} w={550} c={buy ? c.yes : c.no}>{buy ? "bought" : "sold"}</Txt>{" "}
                    <Txt s={13.5} mono>{fmt(t.qty)}</Txt> {o.label} at <Txt s={13.5} mono>{buy ? o.p : o.bid}</Txt>
                  </Txt>
                  <Txt s={12} c={c.mu}>{ago(t.at)}</Txt>
                </View>
              );
            })}
          </View>
        )}
      </Card>

      <Card style={{ overflow: "hidden" }}>
        <Txt s={14} w={600} style={{ paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd }}>Related markets</Txt>
        {related.map((x) => (
          <Pressable key={x.id} onPress={() => openMarket(x.id)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bd }}>
            <Txt s={13.5} lh={1.35} style={{ flex: 1, minWidth: 0 }}>{x.title}</Txt>
            <Txt s={14} w={600} mono>{px[x.id][0]}%</Txt>
          </Pressable>
        ))}
      </Card>
    </MarketTicket>
  );
}

function ProductionMarketDetail({ id, initialOutcome }: { id: string; initialOutcome: number }) {
  const { apiMarkets, loadMarket } = useStore();
  const [error, setError] = useState<string | null>(null);
  const market = apiMarkets.find((item) => item.id === id);

  const load = useCallback(
    () => loadMarket(id).then(() => setError(null), (reason: unknown) => setError(apiErrorMessage(reason))),
    [id, loadMarket],
  );
  useEffect(() => { void load(); }, [load]);

  if (market?.outcomes.length) return <ProductionTicket key={id} market={market} initialOutcome={initialOutcome} error={error} retry={() => { void load(); }} />;
  return (
    <PageScreen title="Market">
      {error ? <ApiFailure message={error} retry={() => { void load(); }} /> : market ? <EmptyState title="Market has no outcomes" /> : <LoadingState label="Loading market…" />}
    </PageScreen>
  );
}

function ProductionTicket({ market, initialOutcome, error, retry }: { market: MarketResponse; initialOutcome: number; error: string | null; retry: () => void }) {
  const {
    c, apiPrices, marketPriceStates, tradesByMarket, tradePages, wallet, watch,
    toggleWatch, loadMarketPrices, loadMarketTrades,
  } = useStore();
  const [selected, setSelected] = useState(Math.min(initialOutcome, market.outcomes.length - 1));
  const [range, setRange] = useState<OddsRange>("1W");
  const [shares, setShares] = useState(DEFAULT_SHARES);
  const [shown, setShown] = useState(TRADES_SHOWN);
  const [openedAt] = useState(() => Date.now());

  const trades = tradesByMarket[market.id] ?? [];
  const tradePage = tradePages[market.id];
  const now = Math.max(openedAt, trades.length ? tradeTime(trades[0].createdAt) : 0);
  const start = rangeStart(range, now);

  useEffect(() => {
    void loadMarketPrices(market).catch(() => {});
  }, [loadMarketPrices, market]);

  useEffect(() => {
    void loadMarketTrades(market.id, 0).catch(() => {});
  }, [loadMarketTrades, market.id]);

  // Trades arrive newest first; page back until the selected chart range is covered.
  const oldest = trades.length ? tradeTime(trades[trades.length - 1].createdAt) : now;
  const nextPage = (tradePage?.page ?? 0) + 1;
  const needsOlder = tradePage?.state === "ready" && tradePage.hasNext && oldest > start && nextPage < MAX_CHART_PAGES;
  useEffect(() => {
    if (needsOlder) void loadMarketTrades(market.id, nextPage).catch(() => {});
  }, [loadMarketTrades, market.id, needsOlder, nextPage]);

  const open = market.status === "ACTIVE";
  const outcome = market.outcomes[selected];
  // The newest trade id is part of the quote version, so the total follows the market.
  const quote = useQuote(market.id, outcome.id, shares, trades[0]?.id ?? "", open);
  const prices = apiPrices[market.id] ?? {};
  const priceState = marketPriceStates[market.id];
  const tracked = market.outcomes.length === 2 ? market.outcomes[0] : outcome;
  const spot = prices[tracked.id];
  const past = clipHistory(tradeHistory(market, tracked.id, trades), start);
  const short = quote.cents !== null && wallet !== null && quote.cents > wallet.balanceCents;
  const winner = market.outcomes.find((item) => item.id === market.winningOutcomeId);
  const facts: [string, string][] = [
    ...(winner ? [["Winning outcome", winner.label] as [string, string]] : []),
    ["Starts", formatApiDate(market.startDate)],
    ["Closes", formatApiDate(market.endDate)],
    ["Created", formatApiDate(market.createdAt)],
    ["Resolution source", market.resolutionSource],
  ];

  return (
    <MarketTicket
      category={categoryLabel(market.category)}
      status={market.status}
      title={market.title}
      meta={`${open || market.status === "UPCOMING" ? "Closes" : "Closed"} ${closeDate(market.endDate)}`}
      outcomes={market.outcomes.map((item) => ({
        id: item.id,
        label: item.label,
        price: prices[item.id] ?? null,
        priceText: prices[item.id] === undefined ? "—" : `${prices[item.id]}¢`,
      }))}
      selected={selected}
      onSelect={setSelected}
      range={range}
      onRange={setRange}
      history={open && spot !== undefined && past.length ? [...past, { t: now, p: spot }] : past}
      historyMessage={
        tradePage?.state === "error" ? tradePage.error ?? "Unable to load trade history."
          : tradePage?.state === "ready" ? "No trades in this period yet."
            : "Loading price history…"
      }
      shares={shares}
      onShares={setShares}
      available={wallet ? `${formatPzc(wallet.balanceCents)} PZC available` : "Balance unavailable"}
      total={quote.cents === null ? "—" : `${formatPzc(quote.cents)} PZC`}
      notice={quote.error ?? (short ? "Insufficient wallet balance." : null)}
      canReview={quote.cents !== null && !short}
      closedLabel={open ? undefined : market.status === "UPCOMING" ? "Trading not open yet" : "Trading closed"}
      onReview={() => reviewTrade(market.id, selected, shares)}
      source={market.resolutionSource}
      rules={market.description || `Resolves using ${market.resolutionSource}.`}
      watched={watch.includes(market.id)}
      onWatch={() => toggleWatch(market.id)}
    >
      {error ? <ApiFailure message={error} retry={retry} /> : null}
      {priceState?.state === "error" ? <ApiFailure message={priceState.error ?? "Unable to load prices."} retry={() => { void loadMarketPrices(market).catch(() => {}); }} /> : null}

      <Card style={{ padding: 14, gap: 12, borderRadius: 14 }}>
        <Txt s={16} w={700}>Market contract</Txt>
        {facts.map(([label, value]) => (
          <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
            <Txt s={13} c={c.tx2}>{label}</Txt><Txt s={13} style={{ flex: 1, textAlign: "right" }}>{value}</Txt>
          </View>
        ))}
      </Card>

      <View style={{ gap: 10 }}>
        <Txt s={19} w={700}>Recent trades</Txt>
        {tradePage?.state === "error" ? <ApiFailure message={tradePage.error ?? "Unable to load trade history."} retry={() => { void loadMarketTrades(market.id, tradePage.page).catch(() => {}); }} /> : null}
        {tradePage?.state === "loading" && !trades.length ? <LoadingState label="Loading trade history…" /> : null}
        {trades.slice(0, shown).map((trade) => (
          <Card key={trade.id} style={{ padding: 13, gap: 5, borderRadius: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <Txt s={14} w={600}>{trade.user}</Txt>
              <Txt s={13} w={600} c={trade.side === "BUY" ? c.yes : c.no}>{trade.side}</Txt>
            </View>
            <Txt s={13} c={c.tx2}>{trade.quantity} {trade.outcomeName} at {formatPzc(trade.pricePerShare)} PZC</Txt>
            <Txt s={12} c={c.mu}>{formatApiDate(trade.createdAt)} · Total {formatPzc(trade.totalAmount)} PZC</Txt>
          </Card>
        ))}
        {tradePage?.state === "ready" && !trades.length ? <EmptyState title="No trades for this market" /> : null}
        {trades.length > shown || tradePage?.hasNext ? (
          <Button
            label="Load more trades" disabled={tradePage?.state === "loading"} bg={c.sf} color={c.tx} border={c.bd2}
            onPress={() => {
              const next = shown + TRADES_SHOWN;
              setShown(next);
              if (tradePage?.hasNext && trades.length < next) void loadMarketTrades(market.id, tradePage.page + 1).catch(() => {});
            }}
          />
        ) : null}
      </View>
    </MarketTicket>
  );
}
