import { router } from "expo-router";
import { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { axisLabels, ODDS_RANGES, OddsRange } from "../lib/odds";
import { useStore } from "../store/AppStore";
import { OddsChart, OddsPoint } from "./graphics";
import { AppHeader, BackRow, Button, Card, Icon, SquareIconButton, Txt } from "./ui";

export const MAX_SHARES = 999_999;

type Props = {
  category: string;
  status: string;
  title: string;
  /** "Closes Jan 27, 2027 · 1.24M PZC volume" */
  meta: string;
  outcomes: { id: string; label: string; price: number | null; priceText: string }[];
  selected: number;
  onSelect: (index: number) => void;
  range: OddsRange;
  onRange: (range: OddsRange) => void;
  history: OddsPoint[];
  historyMessage: string;
  /** Other outcomes to draw behind the main line. */
  compare?: { label: string; color: string; price: number; points: OddsPoint[] }[];
  shares: number;
  onShares: (shares: number) => void;
  available: string;
  total: string;
  notice?: string | null;
  canReview: boolean;
  onReview: () => void;
  source: string;
  rules: string;
  /** Replaces the review button label when the market cannot be traded. */
  closedLabel?: string;
  watched: boolean;
  onWatch: () => void;
  onShare?: () => void;
  /** Everything below the settlement card. */
  children?: ReactNode;
};

function Step({ icon, label, color, disabled, onPress }: { icon: "add" | "remove"; label: string; color: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={12} style={({ pressed }) => ({ opacity: disabled ? 0.35 : pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={18} color={color} />
    </Pressable>
  );
}

/** Single-market view with odds history and a buy ticket (Figma: "Market & trade ticket"). */
export function MarketTicket(props: Props) {
  const { c } = useStore();
  const insets = useSafeAreaInsets();
  const { outcomes, selected, history, range, shares } = props;
  // A two-way market always charts its first outcome; larger markets chart the selected one.
  const tracked = outcomes.length === 2 ? outcomes[0] : outcomes[selected];
  const charted = history.length >= 2;
  const from = charted ? history[0].t : 0, to = charted ? history[history.length - 1].t : 0;
  const change = charted ? Math.round(history[history.length - 1].p - history[0].p) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <AppHeader />
      <BackRow
        onBack={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/search"))}
        right={
          <>
            {props.onShare ? <SquareIconButton name="share-outline" label="Share market" onPress={props.onShare} /> : null}
            <SquareIconButton name={props.watched ? "bookmark" : "bookmark-outline"} label={props.watched ? "Remove from watchlist" : "Add to watchlist"} color={props.watched ? c.am : c.tx} onPress={props.onWatch} />
          </>
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, gap: 14 }} showsVerticalScrollIndicator={false}>
        <View style={{ gap: 7 }}>
          <Txt s={10} w={500} mono c={c.prt}>{`${props.category}  /  ${props.status}`.toUpperCase()}</Txt>
          <Txt s={30} w={700} ls={-0.03} lh={34 / 30}>{props.title}</Txt>
          <Txt s={12} w={500} c={c.tx2}>{props.meta}</Txt>
        </View>

        <Card style={{ borderRadius: 14, paddingHorizontal: 13, paddingVertical: 12, gap: 9 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 7, flexShrink: 1 }}>
              <Txt s={30} w={700} c={c.prt}>{tracked.price === null ? "—" : `${tracked.price}%`}</Txt>
              <Txt s={10} w={500} mono c={c.tx2} numberOfLines={1} style={{ flexShrink: 1 }}>{tracked.label.toUpperCase()} CHANCE</Txt>
            </View>
            {change !== null && (
              <View style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: c.prs }}>
                <Txt s={11} w={600} c={c.prt}>{`${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)} pts`}</Txt>
              </View>
            )}
          </View>
          {charted ? (
            <>
              <OddsChart points={history} compare={props.compare} from={from} to={to} color={c.prt} grid={c.bd2} label={c.tx2} />
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                {axisLabels(from, to).map((label, i) => <Txt key={i} s={9} w={500} mono c={c.tx2}>{label}</Txt>)}
              </View>
            </>
          ) : (
            <View style={{ height: 145, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 }}>
              <Txt s={12} c={c.tx2} center>{props.historyMessage}</Txt>
            </View>
          )}
          {props.compare?.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6 }}>
              {props.compare.map((item) => (
                <View key={item.label} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: item.color }} />
                  <Txt s={11} c={c.tx2}>{item.label} <Txt s={11} w={500} mono>{item.price}%</Txt></Txt>
                </View>
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 6 }}>
            {ODDS_RANGES.map((item) => {
              const on = item === range;
              return (
                <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => props.onRange(item)} hitSlop={{ top: 8, bottom: 8 }} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: on ? c.prs : "transparent" }}>
                  <Txt s={11} w={600} c={on ? c.prt : c.tx2}>{item}</Txt>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Txt s={19} w={700}>Buy shares</Txt>
            <Txt s={11} w={500} c={c.tx2}>{props.available}</Txt>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {outcomes.map((outcome, i) => {
              const on = i === selected;
              return (
                <Pressable key={outcome.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => props.onSelect(i)} style={{ flexGrow: 1, flexBasis: "45%", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 10, borderWidth: 1, borderColor: on ? c.pr : c.bd, backgroundColor: on ? c.prs : c.sf }}>
                  <Txt s={14} w={600} c={on ? c.prt : c.tx} numberOfLines={1} style={{ flexShrink: 1 }}>{outcome.label}</Txt>
                  <Txt s={14} w={500} mono c={on ? c.prt : c.tx2}>{outcome.priceText}</Txt>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: c.bd, backgroundColor: c.sf }}>
            <Txt s={13} w={500} c={c.tx2}>{shares === 1 ? "Share" : "Shares"}</Txt>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              <Step icon="remove" label="Fewer shares" color={c.tx2} disabled={shares <= 1} onPress={() => props.onShares(Math.max(1, shares - 1))} />
              <Txt s={15} w={500} mono>{shares}</Txt>
              <Step icon="add" label="More shares" color={c.prt} disabled={shares >= MAX_SHARES} onPress={() => props.onShares(Math.min(MAX_SHARES, shares + 1))} />
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Txt s={11} w={500} c={c.tx2}>Total cost · 0.00 PZC fees</Txt>
            <Txt s={13} w={500} mono>{props.total}</Txt>
          </View>
          {props.notice ? <Txt s={12} w={500} c={c.no}>{props.notice}</Txt> : null}
        </View>

        <Card style={{ borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Txt s={13} w={600}>How this settles</Txt>
            <Txt s={9} w={500} mono c={c.tx2} numberOfLines={1} style={{ flexShrink: 1 }}>{props.source.toUpperCase()}</Txt>
          </View>
          <Txt s={11} lh={15 / 11} c={c.tx2}>{props.rules}</Txt>
        </Card>
        {props.children}
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 13, paddingBottom: Math.max(insets.bottom, 13), backgroundColor: c.sf }}>
        <Button h={46} bg={c.prt} color={c.bg} disabled={!props.canReview || !!props.closedLabel} onPress={props.onReview} label={<><Txt s={15} w={700} c={c.bg}>{props.closedLabel ?? "Review trade"}</Txt>{props.closedLabel ? null : <Icon name="arrow-forward" size={17} color={c.bg} />}</>} />
      </View>
    </View>
  );
}
