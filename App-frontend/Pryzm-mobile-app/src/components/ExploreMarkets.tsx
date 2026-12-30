import { ReactNode, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openMarket } from "../lib/market";
import { useStore } from "../store/AppStore";
import { fontFamily } from "../theme";
import { OddsChart, OddsPoint, PryzmLogo } from "./graphics";
import { Card, Icon, IconName, IconTile, SquareIconButton, Txt } from "./ui";

export const ALL_MARKETS = "Trending";

const CATEGORY_ICONS: Record<string, IconName> = {
  Politics: "business-outline",
  Sports: "basketball-outline",
  Finance: "globe-outline",
  Technology: "hardware-chip-outline",
  Entertainment: "film-outline",
};

export type ExploreRow = { id: string; category: string; title: string; detail: string; price: number | null; outcome: string };

type Props = {
  categories: string[];
  category: string;
  onCategory: (category: string) => void;
  query: string;
  onQuery: (query: string) => void;
  sort: string;
  onSort: () => void;
  featured?: ReactNode;
  rows: ExploreRow[];
  /** Loading, error, empty and "load more" states. */
  footer?: ReactNode;
};

/** Figma: "01 · Explore markets". */
export function ExploreMarkets({ categories, category, onCategory, query, onQuery, sort, onSort, featured, rows, footer }: Props) {
  const { c } = useStore();
  const insets = useSafeAreaInsets();
  const [searching, setSearching] = useState(false);
  const toggleSearch = () => {
    if (searching) onQuery("");
    setSearching(!searching);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 20, paddingVertical: 13 }}>
        <PryzmLogo size={36} />
        <Txt s={20} w={700} style={{ flex: 1 }}>Pryzm</Txt>
        <SquareIconButton name={searching ? "close" : "search-outline"} label={searching ? "Close search" : "Search markets"} onPress={toggleSearch} />
      </View>
      <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 13, paddingBottom: 24, gap: 15 }}>
        {searching ? (
          <View style={{ height: 44, borderRadius: 10, borderWidth: 1, borderColor: c.bd, backgroundColor: c.sf, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 }}>
            <Icon name="search-outline" size={18} color={c.tx2} />
            <TextInput autoFocus value={query} onChangeText={onQuery} placeholder="Search markets or outcomes" placeholderTextColor={c.mu} autoCorrect={false} style={{ flex: 1, minWidth: 0, height: 42, color: c.tx, fontSize: 15, fontFamily: fontFamily(400) }} />
          </View>
        ) : (
          <View style={{ gap: 5 }}>
            <Txt s={10} w={500} mono c={c.prt}>THE FORECAST EXCHANGE</Txt>
            <Txt s={34} w={700} ls={-0.044} lh={40 / 34} accessibilityRole="header">Explore markets</Txt>
            <Txt s={14} c={c.tx2}>Trade on what happens next.</Txt>
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginHorizontal: -20 }} contentContainerStyle={{ gap: 7, paddingHorizontal: 20 }}>
          {categories.map((item) => {
            const on = item === category;
            return (
              <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={{ top: 8, bottom: 8 }} onPress={() => onCategory(item)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: on ? c.prt : c.bd, backgroundColor: on ? c.prt : c.sf }}>
                <Txt s={11} w={600} c={on ? c.bg : c.tx2}>{item}</Txt>
              </Pressable>
            );
          })}
        </ScrollView>

        {query.trim() ? null : featured}

        <View style={{ gap: 9 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Txt s={19} w={700}>{query.trim() ? "Results" : category === ALL_MARKETS ? "Trending now" : category}</Txt>
            <Pressable accessibilityRole="button" accessibilityLabel={`Sorted by ${sort}. Change sort order`} onPress={onSort} hitSlop={12} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Txt s={10} w={500} mono c={c.tx2}>{`BY ${sort.toUpperCase()}`}</Txt>
              <Icon name="swap-vertical" size={12} color={c.tx2} />
            </Pressable>
          </View>
          {rows.length ? (
            <Card style={{ borderRadius: 14, overflow: "hidden" }}>
              {rows.map((row, i) => (
                <Pressable key={row.id} accessibilityRole="button" onPress={() => openMarket(row.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 11, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.bd, backgroundColor: pressed ? c.sf2 : "transparent" })}>
                  <IconTile name={CATEGORY_ICONS[row.category] ?? "apps-outline"} bg={c.prs} color={c.prt} size={36} radius={10} />
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Txt s={13} w={600} lh={15 / 13}>{row.title}</Txt>
                    <Txt s={9} w={500} mono c={c.tx2}>{`${row.category} · ${row.detail}`.toUpperCase()}</Txt>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 2, maxWidth: 90 }}>
                    <Txt s={16} w={700}>{row.price === null ? "—" : `${row.price}%`}</Txt>
                    <Txt s={9} w={500} mono c={c.tx2} numberOfLines={1}>{row.outcome.toUpperCase()}</Txt>
                  </View>
                </Pressable>
              ))}
            </Card>
          ) : null}
        </View>
        {footer}
      </ScrollView>
    </View>
  );
}

export function FeaturedMarket({ id, category, title, price, outcome, history }: { id: string; category: string; title: string; price: number | null; outcome: string; history: OddsPoint[] }) {
  const { c } = useStore();
  const charted = history.length >= 2;
  const change = charted ? Math.round(history[history.length - 1].p - history[0].p) : 0;
  return (
    <Pressable accessibilityRole="button" onPress={() => openMarket(id)} style={({ pressed }) => ({ padding: 15, gap: 10, borderRadius: 16, borderWidth: 1, borderColor: `${c.pr}66`, backgroundColor: c.prs, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Txt s={10} w={500} mono c={c.prt}>{`●  FEATURED  /  ${category.toUpperCase()}`}</Txt>
        <Icon name="arrow-up-outline" size={16} color={c.prt} style={{ transform: [{ rotate: "45deg" }] }} />
      </View>
      <Txt s={23} w={700} lh={27 / 23}>{title}</Txt>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <Txt s={27} w={700} c={c.prt}>{price === null ? "—" : `${price}%`}</Txt>
        <Txt s={11} w={500} mono c={c.tx2}>{outcome.toUpperCase()}</Txt>
        {charted ? <Txt s={11} w={500} c={c.tx2}>{`${change > 0 ? "+" : change < 0 ? "−" : ""}${Math.abs(change)} pts this week`}</Txt> : null}
      </View>
      {charted ? <OddsChart points={history} from={history[0].t} to={history[history.length - 1].t} color={c.prt} grid={`${c.pr}40`} height={74} /> : null}
    </Pressable>
  );
}
