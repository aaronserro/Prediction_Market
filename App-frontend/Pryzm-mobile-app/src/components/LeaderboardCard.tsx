// React Native port of Trophy UI's leaderboard-card, leaderboard-podium and
// leaderboard-rankings (https://ui.trophy.so), in Pryzm's colours. The website has the
// same card in betting-frontend/src/components/LeaderboardCard.jsx. Differences from
// upstream: initials instead of random stock faces, ties aren't dropped from the podium,
// a subtitle instead of dates, and pages load from the server as they're needed.
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { fmt } from "../data/pryzm";
import { useColors } from "../store/AppStore";
import { Avatar, Card, Icon, Txt } from "./ui";

export type Ranking = {
  userId: string;
  userName: string;
  rank: number;
  value: number;
  byline?: string;
};

const PAGE_SIZES = [10, 25, 50] as const;

// Gold, silver, bronze; `block` is the podium step (the same colour, see-through).
const MEDALS = {
  light: [
    { color: "#d99a0b", block: "#d99a0b99", height: 128 },
    { color: "#7d8499", block: "#7d84994d", height: 96 },
    { color: "#b9673a", block: "#b9673a80", height: 80 },
  ],
  dark: [
    { color: "#e5ab3c", block: "#e5ab3c99", height: 128 },
    { color: "#b9c0d6", block: "#b9c0d64d", height: 96 },
    { color: "#c67a4c", block: "#c67a4c80", height: 80 },
  ],
};

function useMedals() {
  // The palette's shadow flag is on in light mode only.
  return useColors().shadow ? MEDALS.light : MEDALS.dark;
}

/** The first three of `rankings` (best first), laid out 2nd, 1st, 3rd. */
export function LeaderboardPodium({ rankings }: { rankings: Ranking[] }) {
  const c = useColors();
  const medals = useMedals();
  const places = [1, 0, 2].filter((i) => rankings[i]);
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 16 }}>
      {places.map((i) => {
        const r = rankings[i], medal = medals[Math.min(r.rank, 3) - 1]; // people tied on a rank match
        return (
          <View
            key={r.userId}
            accessible
            accessibilityLabel={`Rank ${r.rank}: ${r.userName}, ${fmt(r.value)} points`}
            style={{ flex: 1, maxWidth: 88, alignItems: "center" }}
          >
            <View style={{ marginBottom: 8 }}>
              <Avatar name={r.userName} size={56} s={18} bg={c.prs} color={c.prt} />
              <View style={{ position: "absolute", right: -4, bottom: -4, width: 24, height: 24, borderRadius: 12, backgroundColor: c.sf, alignItems: "center", justifyContent: "center" }}>
                <MaterialCommunityIcons name="crown" size={16} color={medal.color} />
              </View>
            </View>
            <Txt s={14} w={550} numberOfLines={1} center>{r.userName}</Txt>
            <Txt s={13} mono c={c.mu}>{fmt(r.value)}</Txt>
            <View style={{ marginTop: 8, width: "100%", height: medal.height, paddingTop: 6, alignItems: "center", borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: medal.block }}>
              <Txt s={16} w={700} mono>{r.rank}</Txt>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Row({ ranking: r, isYou, first }: { ranking: Ranking; isYou: boolean; first: boolean }) {
  const c = useColors();
  const medals = useMedals();
  return (
    <View
      style={[
        { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderTopWidth: first ? 0 : 1, borderTopColor: c.bd },
        isYou && { borderWidth: 2, borderTopWidth: 2, borderColor: c.pr, borderTopColor: c.pr, borderRadius: 6, backgroundColor: c.prs },
      ]}
    >
      <View style={{ minWidth: 44, flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Txt s={14} w={600} mono style={{ minWidth: 14 }}>{r.rank}</Txt>
        {r.rank <= 3 ? <MaterialCommunityIcons name="crown" size={20} color={medals[r.rank - 1].color} /> : null}
      </View>
      <Avatar name={r.userName} size={40} s={14} bg={isYou ? c.pr : c.prs} color={isYou ? "#fff" : c.prt} />
      <View style={{ flex: 1, minWidth: 0, paddingLeft: 2 }}>
        <Txt s={15} w={550} numberOfLines={1}>{r.userName}{isYou ? " (you)" : ""}</Txt>
        {r.byline ? <Txt s={13} c={c.mu} numberOfLines={1}>{r.byline}</Txt> : null}
      </View>
      <Txt s={15} w={600} mono>{fmt(r.value)}</Txt>
    </View>
  );
}

function PagerButton({ icon, label, onPress, disabled }: { icon: "chevron-back" | "chevron-forward"; label: string; onPress: () => void; disabled: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 8, borderWidth: 1, borderColor: c.bd, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.sf2 : "transparent", opacity: disabled ? 0.4 : 1 })}
    >
      <Icon name={icon} size={16} color={c.tx} />
    </Pressable>
  );
}

type RankingsProps = {
  rankings: Ranking[];
  currentUserId?: string;
  /** Everyone ranked, loaded or not. */
  total?: number;
  hasMore?: boolean;
  onLoadMore?: () => Promise<void>;
  loading?: boolean;
};

export function LeaderboardRankings({ rankings, currentUserId, total = rankings.length, hasMore = false, onLoadMore, loading = false }: RankingsProps) {
  const c = useColors();
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  const [wanted, setWanted] = useState(0);

  const totalPages = Math.max(1, Math.ceil(Math.max(total, rankings.length) / pageSize));
  // Never past what has loaded, so a failed load leaves the current page up.
  const page = Math.min(wanted, Math.max(0, Math.ceil(rankings.length / pageSize) - 1));
  const start = page * pageSize;

  const next = async () => {
    if (hasMore && onLoadMore && rankings.length < start + 2 * pageSize) {
      try { await onLoadMore(); } catch { return; }
    }
    setWanted(page + 1);
  };

  return (
    <View style={{ borderWidth: 1, borderColor: c.bd, borderRadius: 12, overflow: "hidden" }}>
      {rankings.slice(start, start + pageSize).map((r, i) => (
        <Row key={r.userId} ranking={r} isYou={r.userId === currentUserId} first={i === 0} />
      ))}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: c.bd }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
          <Txt s={13} c={c.mu} style={{ marginRight: 4 }}>Show</Txt>
          {PAGE_SIZES.map((n) => {
            const on = n === pageSize;
            return (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={`Show ${n} per page`}
                accessibilityState={{ selected: on }}
                onPress={() => { setPageSize(n); setWanted(0); }}
                hitSlop={{ top: 8, bottom: 8 }}
                style={{ paddingVertical: 5, paddingHorizontal: 8, borderRadius: 6, backgroundColor: on ? c.sf2 : "transparent" }}
              >
                <Txt s={13} w={on ? 600 : 400} mono c={on ? c.tx : c.mu}>{n}</Txt>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <PagerButton icon="chevron-back" label="Previous page" onPress={() => setWanted(page - 1)} disabled={page === 0 || loading} />
          <Txt s={13} c={c.mu}>{page + 1} of {totalPages}</Txt>
          <PagerButton icon="chevron-forward" label="Next page" onPress={next} disabled={page + 1 >= totalPages || loading} />
        </View>
      </View>
    </View>
  );
}

export function LeaderboardCard({ title, subtitle, ...rankings }: { title: string; subtitle?: string } & RankingsProps) {
  const c = useColors();
  return (
    <Card style={{ padding: 16, gap: 22 }}>
      <View style={{ gap: 3 }}>
        <Txt s={20} w={600}>{title}</Txt>
        {subtitle ? <Txt s={13.5} c={c.mu}>{subtitle}</Txt> : null}
      </View>
      <LeaderboardPodium rankings={rankings.rankings} />
      <LeaderboardRankings {...rankings} />
    </Card>
  );
}
