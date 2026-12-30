import { Link } from "react-router-dom";
import { AnimatedNumber } from "./motionComponents/AnimatedNumber.jsx";
import { OutcomePill } from "./ui.jsx";
import { catLabel, fmt, fmtPzc, fmtShortDate, signedPzc, signedPct } from "../lib/format.js";
import { positionStats } from "../lib/positions.js";

const COLS = "grid-cols-[minmax(0,2fr)_minmax(0,1fr)_repeat(3,minmax(0,0.6fr))_repeat(2,minmax(0,0.9fr))]";

/** Open positions table. Pass `marketsById` to show a category · close date subline. */
export default function PositionsTable({ positions, marketsById }) {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[680px]">
        <div className={`grid ${COLS} gap-3 px-[22px] py-2.5 border-y border-bd bg-sf2 text-xs text-mu font-medium`}>
          <span>Market</span><span>Outcome</span>
          <span className="text-right">Shares</span><span className="text-right">Avg</span>
          <span className="text-right">Now</span><span className="text-right">Value</span><span className="text-right">P/L</span>
        </div>
        {positions.map((p, i) => {
          const s = positionStats(p);
          const m = marketsById?.[p.marketId];
          const plColor = s.pl >= 0 ? "text-yes" : "text-no";
          return (
            <Link
              key={`${p.marketId}-${p.outcomeId}-${i}`}
              to={`/markets/${p.marketId}`}
              className={`grid ${COLS} gap-3 items-center px-[22px] py-3.5 border-b border-bd last:border-b-0 text-tx text-[14px] hover:bg-sf2 transition-colors`}
            >
              <span className="min-w-0">
                <span className="block font-[550] truncate">{p.marketTitle || "Market"}</span>
                {m && (
                  <span className="block text-xs text-mu mt-0.5">
                    {catLabel(m.category)} · Closes {fmtShortDate(m.endDate)}
                  </span>
                )}
              </span>
              <span className="min-w-0"><OutcomePill label={p.outcomeName || "Outcome"} /></span>
              <span className="text-right font-mono"><AnimatedNumber>{fmt(s.qty)}</AnimatedNumber></span>
              <span className="text-right font-mono text-mu"><AnimatedNumber>{fmtPzc(s.avg)}</AnimatedNumber></span>
              <span className="text-right font-mono"><AnimatedNumber quick>{fmtPzc(s.now)}</AnimatedNumber></span>
              <span className="text-right font-mono"><AnimatedNumber>{fmtPzc(s.value)}</AnimatedNumber></span>
              <span className={`text-right font-mono font-semibold ${plColor}`}>
                <AnimatedNumber>{signedPzc(s.pl)}</AnimatedNumber>
                <span className="block font-normal text-xs"><AnimatedNumber>{signedPct(s.plPct)}</AnimatedNumber></span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
