import { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "../store/AppStore";
import { OrderFilledMark, PryzmLogo } from "./graphics";
import { Button, Card, Icon, SquareIconButton, TopBar, Txt } from "./ui";

export type OrderView = {
  category: string;
  title: string;
  closes: string;
  outcome: string;
  shares: string;
  price: string;
  fees: string;
  total: string;
  payout: string;
  payoutPerShare: string;
};

function Row({ label, value, strong, accent }: { label: string; value: string; strong?: boolean; accent?: boolean }) {
  const { c } = useStore();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
      <Txt s={13} w={strong ? 600 : 500} c={strong ? c.tx : c.tx2} style={{ flexShrink: 1 }}>{label}</Txt>
      <Txt s={strong ? 17 : 13} w={500} mono c={accent ? c.prt : c.tx}>{value}</Txt>
    </View>
  );
}

function Rule() {
  const { c } = useStore();
  return <View style={{ height: 1, backgroundColor: c.bd }} />;
}

function Tag({ label }: { label: string }) {
  const { c } = useStore();
  return (
    <View style={{ paddingHorizontal: 9, paddingVertical: 6, borderRadius: 7, backgroundColor: `${c.pr}33` }}>
      <Txt s={10} w={500} mono c={c.prt} numberOfLines={1}>{label}</Txt>
    </View>
  );
}

function Frame({ top, bottom, children }: { top: ReactNode; bottom: ReactNode; children: ReactNode }) {
  const { c } = useStore();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      {top}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24, gap: 17 }}>{children}</ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 12), gap: 8, backgroundColor: c.sf }}>{bottom}</View>
    </View>
  );
}

/** Figma: "03 · Review trade". */
export function TradeReview({ order, available, error, submitting, canPlace, onBack, onPlace }: {
  order: OrderView; available: string | null; error: string | null; submitting: boolean; canPlace: boolean; onBack: () => void; onPlace: () => void;
}) {
  const { c } = useStore();
  return (
    <Frame
      top={<TopBar title="Trade review" onBack={onBack} backDisabled={submitting} right={<Txt s={10} w={500} mono c={c.tx2}>02 / 03</Txt>} />}
      bottom={
        <>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
            <Icon name="lock-closed-outline" size={13} color={c.tx2} />
            <Txt s={11} w={500} c={c.tx2}>Paid from your Pryzm balance{available ? ` · ${available}` : ""}</Txt>
          </View>
          <Button
            h={46} bg={c.prt} color={c.bg} disabled={!canPlace || submitting} onPress={onPlace}
            label={<><Txt s={15} w={700} c={c.bg}>{submitting ? "Placing trade…" : `Place trade · ${order.total}`}</Txt>{submitting ? null : <Icon name="arrow-forward" size={17} color={c.bg} />}</>}
          />
        </>
      }
    >
      <View style={{ gap: 6 }}>
        <Txt s={10} w={500} mono c={c.prt}>{"TRADE  /  REVIEW"}</Txt>
        <Txt s={34} w={700} ls={-0.04} lh={39 / 34}>Review trade</Txt>
        <Txt s={13} w={500} lh={19 / 13} c={c.tx2}>Check the details before placing your order.</Txt>
      </View>

      <View style={{ flexDirection: "row", gap: 6 }}>
        {["Trade", "Review", "Placed"].map((step, i) => (
          <View key={step} style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 2, backgroundColor: i < 2 ? c.prt : c.bd }} />
            <Txt s={10} w={500} mono c={i === 1 ? c.prt : c.tx2}>{`0${i + 1}  ${step}`}</Txt>
          </View>
        ))}
      </View>

      <View style={{ padding: 14, gap: 8, borderRadius: 14, borderWidth: 1, borderColor: `${c.pr}66`, backgroundColor: c.prs }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <Txt s={10} w={500} mono c={c.tx2}>{order.category.toUpperCase()}</Txt>
          <View style={{ flexShrink: 1 }}><Tag label={`BUY ${order.outcome.toUpperCase()}`} /></View>
        </View>
        <Txt s={21} w={700} lh={25 / 21}>{order.title}</Txt>
        <Txt s={11} w={500} c={c.tx2}>Closes {order.closes}</Txt>
      </View>

      <Card style={{ padding: 14, gap: 10, borderRadius: 14 }}>
        <Txt s={16} w={700}>Order breakdown</Txt>
        <Row label="Shares" value={order.shares} />
        <Row label="Price per share" value={order.price} />
        <Row label="Fees" value={order.fees} />
        <Rule />
        <Row label="Total cost" value={order.total} strong />
        <Row label={`Payout if ${order.outcome} wins`} value={order.payout} accent />
      </Card>

      <View style={{ flexDirection: "row", gap: 9, padding: 10, borderRadius: 10, backgroundColor: c.sf2 }}>
        <Icon name="information-circle-outline" size={16} color={c.tx2} />
        <Txt s={11} lh={16 / 11} c={c.tx2} style={{ flex: 1 }}>If {order.outcome} doesn’t win, your shares pay nothing. Prices can change before an order fills.</Txt>
      </View>
      {error ? <Txt s={12.5} w={500} c={c.no} center>{error}</Txt> : null}
    </Frame>
  );
}

/** Figma: "04 · Trade confirmation". */
export function TradePlaced({ order, owned, balanceAfter, orderId, onClose, onMarkets, onPortfolio }: {
  order: OrderView; owned: string; balanceAfter: string; orderId: string | null; onClose: () => void; onMarkets: () => void; onPortfolio: () => void;
}) {
  const { c } = useStore();
  return (
    <Frame
      top={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 20, paddingVertical: 13 }}>
          <PryzmLogo size={36} />
          <Txt s={20} w={700} style={{ flex: 1 }}>Pryzm</Txt>
          <SquareIconButton name="close" label="Close" onPress={onClose} />
        </View>
      }
      bottom={
        <View style={{ gap: 3 }}>
          <Button h={46} bg={c.prt} color={c.bg} onPress={onMarkets} label={<><Txt s={15} w={700} c={c.bg}>Back to markets</Txt><Icon name="arrow-forward" size={17} color={c.bg} /></>} />
          <Button h={38} bg="transparent" color={c.tx} onPress={onPortfolio} label={<Txt s={15} w={700}>View portfolio</Txt>} />
        </View>
      }
    >
      <View style={{ alignItems: "center", gap: 10 }}>
        <OrderFilledMark accent={c.prt} ring={`${c.pr}80`} fill={c.prs} ink={c.bg} />
        <Txt s={10} w={500} mono c={c.prt}>{"TRADE  /  COMPLETE"}</Txt>
        <Txt s={34} w={700} ls={-0.04} lh={39 / 34} center>Trade placed</Txt>
        <Txt s={13} w={500} lh={19 / 13} c={c.tx2} center>Your order filled. You now own {owned} {order.outcome} shares.</Txt>
      </View>

      <Card style={{ padding: 14, gap: 10, borderRadius: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Txt s={10} w={500} mono c={c.tx2}>TRADE RECEIPT</Txt>
          <Tag label="●  FILLED" />
        </View>
        <Txt s={20} w={700} lh={24 / 20}>{order.title}</Txt>
        <Rule />
        <Row label="Position" value={`${order.shares} ${order.outcome} shares`} />
        <Row label="Average price" value={order.price} />
        <Row label="Total paid" value={order.total} strong />
        <Row label={`Payout if ${order.outcome} wins`} value={order.payout} accent />
        <Row label="Balance after trade" value={balanceAfter} />
        {orderId ? (
          <>
            <Rule />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Txt s={10} w={500} mono c={c.tx2}>ORDER ID</Txt>
              <Txt s={11} w={500} mono c={c.tx2}>{orderId}</Txt>
            </View>
          </>
        ) : null}
      </Card>

      <View style={{ gap: 4 }}>
        <Txt s={14} w={600}>What happens next?</Txt>
        <Txt s={12} lh={17 / 12} c={c.tx2}>Track your position in Portfolio. If {order.outcome} wins, each share pays {order.payoutPerShare}.</Txt>
      </View>
    </Frame>
  );
}
