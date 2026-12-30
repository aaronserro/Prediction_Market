import { ReactElement, useEffect, useState } from "react";
import { FlatList, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openMarket } from "../lib/market";
import { useStore } from "../store/AppStore";
import { fontFamily } from "../theme";
import { PryzmLogo } from "./graphics";
import { Icon, SquareIconButton, Txt } from "./ui";

export const ALL_MARKETS = "All";

export type ExploreRow = { id: string; title: string; detail: string; price: number | null; outcome: string };

type Props = {
  categories: string[];
  category: string;
  onCategory: (category: string) => void;
  query: string;
  onQuery: (query: string) => void;
  rows: ExploreRow[];
  /** Called for each row as it nears the screen, so its price can load then. */
  onRowShown?: (id: string) => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Loading, error and empty states. */
  footer?: ReactElement | null;
};

const ROW_HEIGHT = 76;

export function ExploreMarkets({ categories, category, onCategory, query, onQuery, rows, onRowShown, refreshing = false, onRefresh, footer }: Props) {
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
        {searching ? (
          <View style={{ flex: 1, height: 36, borderRadius: 10, backgroundColor: c.sf, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 }}>
            <Icon name="search-outline" size={17} color={c.tx2} />
            <TextInput autoFocus value={query} onChangeText={onQuery} placeholder="Search markets or outcomes" placeholderTextColor={c.mu} autoCorrect={false} style={{ flex: 1, minWidth: 0, height: 36, color: c.tx, fontSize: 15, fontFamily: fontFamily(400) }} />
          </View>
        ) : (
          <>
            <PryzmLogo size={36} />
            <Txt s={20} w={700} style={{ flex: 1 }}>Pryzm</Txt>
          </>
        )}
        <SquareIconButton name={searching ? "close" : "search-outline"} label={searching ? "Close search" : "Search markets"} onPress={toggleSearch} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 7, paddingHorizontal: 20, paddingTop: 3, paddingBottom: 12 }}>
        {categories.map((item) => {
          const on = item === category;
          return (
            <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={{ top: 6, bottom: 6 }} onPress={() => onCategory(item)} style={{ paddingHorizontal: 13, paddingVertical: 8, borderRadius: 999, backgroundColor: on ? c.tx : c.sf }}>
              <Txt s={12.5} w={600} c={on ? c.bg : c.tx2}>{item}</Txt>
            </Pressable>
          );
        })}
      </ScrollView>

      <FlatList
        data={rows}
        keyExtractor={(row) => row.id}
        renderItem={({ item }) => <MarketRow row={item} onShown={onRowShown} />}
        getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: (ROW_HEIGHT + 8) * index, index })}
        ItemSeparatorComponent={RowGap}
        initialNumToRender={10}
        windowSize={3}
        refreshing={refreshing}
        onRefresh={onRefresh}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
        ListFooterComponent={footer ?? undefined}
      />
    </View>
  );
}

const RowGap = () => <View style={{ height: 8 }} />;

/** Every market gets the same small card, whatever its title length or outcomes. */
function MarketRow({ row, onShown }: { row: ExploreRow; onShown?: (id: string) => void }) {
  const { c } = useStore();
  useEffect(() => { onShown?.(row.id); }, [onShown, row.id]);
  return (
    <Pressable accessibilityRole="button" onPress={() => openMarket(row.id)} style={({ pressed }) => ({ height: ROW_HEIGHT, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 15, borderRadius: 14, backgroundColor: pressed ? c.sf2 : c.sf })}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Txt s={14.5} w={600} lh={1.25} numberOfLines={2}>{row.title}</Txt>
        <Txt s={12} c={c.mu} numberOfLines={1}>{row.detail}</Txt>
      </View>
      {row.price === null ? null : (
        <View style={{ alignItems: "flex-end", gap: 3, maxWidth: 96 }}>
          <Txt s={17} w={700}>{`${row.price}%`}</Txt>
          <Txt s={12} c={c.mu} numberOfLines={1}>{row.outcome}</Txt>
        </View>
      )}
    </Pressable>
  );
}
