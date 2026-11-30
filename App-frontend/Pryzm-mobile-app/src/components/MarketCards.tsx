import { Pressable, View } from "react-native";
import { CardData, openMarket, OutcomeRow } from "../lib/market";
import { useStore } from "../store/AppStore";
import { Badge, Card, Icon, Txt } from "./ui";

function priceText(price: number | null): string {
  return price === null ? "Loading…" : `${price}¢`;
}

function useMarketActions(d: CardData) {
  const { fixtureDataEnabled, openSheet, setApiSheet } = useStore();
  return (outcome: OutcomeRow, side: "BUY" | "SELL") => {
    if (outcome.pct === null) return;
    if (fixtureDataEnabled) openSheet(d.id, outcome.index, side);
    else setApiSheet({ marketId: d.id, outcomeId: outcome.id, side });
  };
}

function PriceButton({ label, outcome, bg, color, onPress }: { label: string; outcome: OutcomeRow; bg: string; color: string; onPress: () => void }) {
  const disabled = outcome.pct === null;
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 40, borderRadius: 9, backgroundColor: bg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, opacity: disabled ? 0.55 : pressed ? 0.8 : 1 })}
    >
      <Txt s={14} w={600} c={color}>{label}</Txt>
      <Txt s={14} w={600} mono c={color}>{priceText(outcome.pct)}</Txt>
    </Pressable>
  );
}

/** Market card used by production and isolated fixture views. */
export function MarketCard({ d }: { d: CardData }) {
  const { c, toggleWatch } = useStore();
  const trade = useMarketActions(d);
  const yes = d.rows.find((row) => row.index === 0) ?? d.top;
  const no = d.rows.find((row) => row.index === 1) ?? d.top;

  return (
    <Card onPress={() => openMarket(d.id)} style={{ padding: 15, gap: 13, borderRadius: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt s={12} w={500} c={c.mu} style={{ marginBottom: 4 }}>{d.cat}</Txt>
          <Txt s={15} w={600} lh={1.35} ls={-0.01}>{d.title}</Txt>
        </View>
        <Badge label={d.status} bg={d.upcoming ? c.ams : c.prs} color={d.upcoming ? c.amt : c.prt} s={10.5} />
      </View>

      {d.bin ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <PriceButton label={yes.label} outcome={yes} bg={c.yess} color={c.yes} onPress={() => trade(yes, "BUY")} />
          <PriceButton label={no.label} outcome={no} bg={c.nos} color={c.no} onPress={() => trade(no, "BUY")} />
        </View>
      ) : (
        <View style={{ gap: 7 }}>
          {d.rows.slice(0, 3).map((outcome) => (
            <View key={outcome.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Txt s={13.5} c={c.tx2} numberOfLines={1} style={{ flex: 1 }}>{outcome.label}</Txt>
              <Txt s={13.5} w={600} mono style={{ minWidth: 58, textAlign: "right" }}>{priceText(outcome.pct)}</Txt>
              <Pressable disabled={outcome.pct === null} onPress={() => trade(outcome, "BUY")} style={{ height: 28, paddingHorizontal: 11, borderRadius: 7, backgroundColor: c.yess, justifyContent: "center", opacity: outcome.pct === null ? 0.5 : 1 }}>
                <Txt s={12} w={600} c={c.yes}>Buy</Txt>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 11, borderTopWidth: 1, borderTopColor: c.bd }}>
        <Txt s={12} c={c.mu}>Closes {d.close}</Txt>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityLabel="Local watchlist toggle" onPress={() => toggleWatch(d.id)} hitSlop={8} style={{ width: 28, height: 28, margin: -6, alignItems: "center", justifyContent: "center" }}>
          <Icon name={d.watchIcon} size={16} color={d.watchColor} />
        </Pressable>
      </View>
    </Card>
  );
}

/** Horizontal local-watchlist tile retained for fixture mode. */
export function WatchCard({ d }: { d: CardData }) {
  const { c } = useStore();
  return (
    <Card onPress={() => openMarket(d.id)} style={{ width: 210, padding: 13, gap: 10, borderRadius: 14 }}>
      <Txt s={13.5} w={600} lh={1.35} numberOfLines={2} style={{ height: 36 }}>{d.title}</Txt>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 6 }}>
        <Txt s={12} c={c.mu} numberOfLines={1} style={{ flexShrink: 1 }}>{d.top.label}</Txt>
        <Txt s={16} w={600} mono>{priceText(d.top.pct)}</Txt>
      </View>
      <Txt s={11.5} c={c.mu}>Local fixture watchlist</Txt>
    </Card>
  );
}

/** Compact row used in Search results. */
export function MarketRow({ d }: { d: CardData }) {
  const { c } = useStore();
  return (
    <Pressable onPress={() => openMarket(d.id)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.bd }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt s={12} c={c.mu} style={{ marginBottom: 4 }}>{d.cat} · {d.status}</Txt>
        <Txt s={14.5} w={600} lh={1.35} ls={-0.01}>{d.title}</Txt>
        <Txt s={12} c={c.mu} style={{ marginTop: 4 }}>Closes {d.close}</Txt>
      </View>
      <View style={{ alignItems: "flex-end", maxWidth: 110 }}>
        <Txt s={15} w={600} mono>{priceText(d.top.pct)}</Txt>
        <Txt s={11.5} c={c.mu} numberOfLines={1}>{d.top.label}</Txt>
      </View>
    </Pressable>
  );
}

/** Full-height market card without synthetic charts or activity metrics. */
export function FeedCard({ d, idx, total, first }: { d: CardData; idx: number; total: number; first: boolean }) {
  const { c, toggleWatch } = useStore();
  const trade = useMarketActions(d);
  return (
    <Pressable onPress={() => openMarket(d.id)} style={{ flex: 1, borderRadius: 22, backgroundColor: c.sf, borderWidth: 1, borderColor: c.bd, padding: 20, gap: 16, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Badge label={d.cat} bg={c.prs} color={c.prt} s={12.5} />
        <Badge label={d.status} bg={d.upcoming ? c.ams : c.yess} color={d.upcoming ? c.amt : c.yes} s={11.5} />
        <Txt s={12} w={500} mono c={c.mu} style={{ marginLeft: "auto" }}>{idx} / {total}</Txt>
      </View>
      <Txt s={25} w={650} ls={-0.035} lh={1.18}>{d.title}</Txt>
      <View style={{ gap: 9 }}>
        {d.rows.slice(0, 5).map((outcome) => (
          <View key={outcome.id} style={{ minHeight: 48, borderRadius: 11, backgroundColor: c.sf2, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 10 }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: outcome.color }} />
            <Txt s={14.5} w={550} style={{ flex: 1 }}>{outcome.label}</Txt>
            <Txt s={15} w={600} mono>{priceText(outcome.pct)}</Txt>
            <Pressable disabled={outcome.pct === null} onPress={() => trade(outcome, "BUY")} style={{ height: 30, paddingHorizontal: 12, borderRadius: 8, backgroundColor: c.sf, justifyContent: "center", opacity: outcome.pct === null ? 0.5 : 1 }}>
              <Txt s={12.5} w={600} c={c.yes}>Buy</Txt>
            </Pressable>
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Txt s={12.5} c={c.mu}>Closes {d.close}</Txt>
        <Pressable accessibilityLabel="Local watchlist toggle" onPress={() => toggleWatch(d.id)} hitSlop={8} style={{ marginLeft: "auto", width: 30, height: 30, alignItems: "center", justifyContent: "center" }}>
          <Icon name={d.watchIcon} size={18} color={d.watchColor} />
        </Pressable>
      </View>
      {first && <Txt s={12} c={c.mu} center>Swipe up for the next market</Txt>}
    </Pressable>
  );
}
