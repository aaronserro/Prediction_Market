// Price chart for a market opened on /storm-test. Compared with the chart on the
// regular market page it adds:
//  - a y-axis fitted to the data, so a line moving between 14% and 34% isn't flat
//  - smooth lines (monotone, so they never overshoot the real values)
//  - a soft fill under a Yes/No line and a marker at the current price
//  - a hover (or arrow-key) readout with the date and every line's probability
//  - lines that draw left to right over 0.8s when the market or range changes
//  - an optional "Sample data" tag
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Segmented, card } from "./ui.jsx";

const RANGES = ["1D", "1W", "1M", "ALL"];
const H = 280;
const PAD_T = 14;
const PAD_B = 10;
const AXIS_W = 44;
const MotionPath = motion.path;

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** A y-range around the data on round numbers, and the gridline step (5, 10, 20 or 25). */
function domainOf(seriesList) {
  const all = seriesList.flat();
  if (!all.length) return { lo: 0, hi: 100, step: 25 };
  const min = Math.max(0, Math.min(...all) - 5);
  const max = Math.min(100, Math.max(...all) + 5);
  const step = [5, 10, 20, 25].find((st) => (max - min) / st <= 4) || 25;
  let lo = Math.floor(min / step) * step;
  let hi = Math.ceil(max / step) * step;
  if (hi - lo < step * 2) hi = Math.min(100, lo + step * 2);
  if (hi - lo < step * 2) lo = Math.max(0, hi - step * 2);
  return { lo, hi, step };
}

/** Monotone cubic path (Fritsch–Carlson) through the points. */
function smoothPath(pts) {
  const n = pts.length;
  if (n < 2) return n ? `M${pts[0][0]} ${pts[0][1]}` : "";
  const d = [];
  const m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let out = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const h = (x1 - x0) / 3;
    out += ` C${(x0 + h).toFixed(1)} ${(y0 + m[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)} ${(y1 - m[i + 1] * h).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return out;
}

const fmtWhen = (t, range) =>
  new Date(t).toLocaleString("en-US", range === "1D"
    ? { hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric", hour: "numeric" });

const fmtTick = (t, range) =>
  range === "1D"
    ? new Date(t).toLocaleTimeString("en-US", { hour: "numeric" })
    : new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function MarketChart({ outcomes, history, range, setRange, binary, weekChange, sample = false, drawKey, reduced = false }) {
  const [boxRef, w] = useWidth();
  const [hover, setHover] = useState(null); // index into the series
  const [focusLine, setFocusLine] = useState(null); // outcome id emphasised from the legend

  const ranked = useMemo(() => [...outcomes].sort((a, b) => (b.p ?? 0) - (a.p ?? 0)), [outcomes]);
  const lead = outcomes.find((o) => o.isYes) || outcomes[0];
  const lines = useMemo(
    () => (binary
      ? lead ? [{ id: lead.id, label: "Yes", color: "var(--pr)" }] : []
      : ranked.slice(0, 4).map((o) => ({ id: o.id, label: o.label, color: o.color }))),
    [binary, lead, ranked]
  );

  const n = history.series[lines[0]?.id]?.length || 0;
  const { lo, hi, step } = domainOf(lines.map((l) => history.series[l.id] || []));
  const plotW = Math.max(0, w - AXIS_W);
  const x = (i) => (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const y = (v) => PAD_T + (1 - (v - lo) / (hi - lo)) * (H - PAD_T - PAD_B);
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, k) => hi - k * step);
  const timeAt = (i) => history.start + ((history.end - history.start) * i) / Math.max(1, n - 1);

  const paths = lines.map((l) => {
    const pts = (history.series[l.id] || []).map((v, i) => [x(i), y(v)]);
    return { ...l, d: smoothPath(pts), last: pts[pts.length - 1] };
  });
  const area = binary && paths[0]?.d ? `${paths[0].d} L${plotW.toFixed(1)} ${H} L0 ${H} Z` : null;
  const gid = `mc-${String(drawKey || "base").replace(/[^a-zA-Z0-9_-]/g, "")}-${range}`;

  const pick = (clientX, el) => {
    const r = el.getBoundingClientRect();
    const i = Math.round(((clientX - r.left) / Math.max(1, plotW)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  const onKey = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    setHover((h) => Math.max(0, Math.min(n - 1, (h ?? n - 1) + (e.key === "ArrowLeft" ? -step : step))));
  };

  const draw = reduced
    ? { initial: false }
    : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { duration: 0.8, ease: [0.33, 0, 0.2, 1] } };
  // Readout sits beside the crosshair, on whichever side has more room.
  const readoutRight = hover !== null && x(hover) > plotW / 2;

  return (
    <div className={`${card} px-[22px] pt-5 pb-4 relative overflow-hidden`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-80 bg-[radial-gradient(circle_at_18%_-16%,color-mix(in_oklab,var(--pr)_22%,transparent),transparent_50%),radial-gradient(circle_at_100%_100%,color-mix(in_oklab,var(--am)_18%,transparent),transparent_42%)]" />
      <div className="flex flex-wrap items-start justify-between gap-3.5">
        {binary ? (
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="font-mono text-[44px] font-semibold tracking-[-0.05em] text-pr leading-none">{lead?.p ?? "—"}%</span>
            <span className="text-[14px] text-mu whitespace-nowrap">chance of Yes</span>
            {weekChange !== 0 && (
              <span className={`font-mono text-[13px] font-medium whitespace-nowrap ${weekChange > 0 ? "text-yes" : "text-no"}`}>
                {weekChange > 0 ? "▲" : "▼"} {Math.abs(weekChange).toFixed(1)} this week
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5" onMouseLeave={() => setFocusLine(null)}>
            {ranked.slice(0, 4).map((o) => (
              <button
                key={o.id}
                type="button"
                onMouseEnter={() => setFocusLine(o.id)}
                onFocus={() => setFocusLine(o.id)}
                onBlur={() => setFocusLine(null)}
                className={`flex items-center gap-[7px] h-8 px-2.5 rounded-lg border text-[13.5px] cursor-default transition-colors ${
                  focusLine === o.id ? "border-bd2 bg-sf2 text-tx" : "border-transparent text-tx2"
                }`}
              >
                <span className="w-[9px] h-[9px] rounded-[3px]" style={{ background: o.color }} />
                {o.label} <span className="font-mono font-semibold text-tx">{o.p ?? "—"}%</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2.5">
          {sample && (
            <span className="px-2 py-[3px] rounded-md border border-bd2 text-[11.5px] text-mu" title="These markets have no real trades yet; the history is generated.">
              Sample data
            </span>
          )}
          <Segmented options={RANGES} value={range} onChange={setRange} mono />
        </div>
      </div>

      <div
        ref={boxRef}
        className="relative mt-5 outline-none rounded-xl border border-bd/60 bg-[color-mix(in_oklab,var(--sf)_86%,transparent)] focus-visible:ring-2 focus-visible:ring-pr/60"
        style={{ height: H }}
        tabIndex={0}
        role="img"
        aria-label={`Price history, ${range}. Use the arrow keys to read values.`}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        {w > 0 && (
          <svg width={w} height={H} className="absolute inset-0 overflow-visible" aria-hidden="true">
            <defs>
              <linearGradient id={`${gid}-fill`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--pr)" stopOpacity="0.28" />
                <stop offset="100%" stopColor="var(--pr)" stopOpacity="0" />
              </linearGradient>
              {paths.map((p) => (
                <linearGradient key={`${p.id}-grad`} id={`${gid}-${p.id}`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={p.color} stopOpacity="0.56" />
                  <stop offset="62%" stopColor={p.color} stopOpacity="1" />
                  <stop offset="100%" stopColor={p.color} stopOpacity="0.78" />
                </linearGradient>
              ))}
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={0} x2={plotW} y1={y(t)} y2={y(t)} stroke="var(--bd)" strokeDasharray="2 4" />
                <text x={plotW + 10} y={y(t) + 4} className="fill-mu font-mono text-[11px]">{Math.round(t)}%</text>
              </g>
            ))}
            {area && (
              <MotionPath
                key={`a-${drawKey}-${range}`}
                d={area}
                fill={`url(#${gid}-fill)`}
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, delay: reduced ? 0 : 0.5 }}
              />
            )}
            {paths.map((p) => (
              <MotionPath
                key={`${p.id}-${drawKey}-${range}`}
                d={p.d}
                fill="none"
                stroke={`url(#${gid}-${p.id})`}
                strokeWidth={focusLine === p.id ? 3 : 2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ opacity: focusLine && focusLine !== p.id ? 0.22 : 1, transition: "opacity .2s, stroke-width .2s" }}
                {...draw}
              />
            ))}
            {hover === null && paths.map((p) => p.last && (
              <g key={`end-${p.id}`} style={{ opacity: focusLine && focusLine !== p.id ? 0.22 : 1 }}>
                {!reduced && <circle cx={p.last[0]} cy={p.last[1]} r={4} fill={p.color} className="mc-pulse" />}
                <circle cx={p.last[0]} cy={p.last[1]} r={4} fill={p.color} stroke="var(--sf)" strokeWidth={2} />
              </g>
            ))}
            {hover !== null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={PAD_T - 6} y2={H} stroke="var(--bd2)" />
                {paths.map((p) => {
                  const v = history.series[p.id]?.[hover];
                  return v === undefined ? null : <circle key={p.id} cx={x(hover)} cy={y(v)} r={4.5} fill={p.color} stroke="var(--sf)" strokeWidth={2} />;
                })}
              </g>
            )}
          </svg>
        )}
        {/* Pointer layer over the plot (not the axis labels). */}
        <div
          className="absolute inset-y-0 left-0 cursor-crosshair"
          style={{ width: plotW }}
          onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
          onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
          onPointerLeave={() => setHover(null)}
        />
        {hover !== null && (
          <div
            className={`absolute top-1 pointer-events-none px-3 py-2 rounded-[10px] border border-bd2 bg-sf shadow-trade text-[12.5px] whitespace-nowrap ${readoutRight ? "-translate-x-full" : ""}`}
            style={{ left: x(hover) + (readoutRight ? -14 : 14) }}
            role="status"
          >
            <div className="text-mu mb-1">{fmtWhen(timeAt(hover), range)}</div>
            {paths.map((p) => (
              <div key={p.id} className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-[2px]" style={{ background: p.color }} />
                <span className="text-tx2">{p.label}</span>
                <span className="ml-auto pl-3 font-mono font-semibold text-tx">{Math.round(history.series[p.id]?.[hover] ?? 0)}%</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="flex justify-between mt-2 font-mono text-[11px] text-mu" style={{ paddingRight: AXIS_W }}>
        {[0, 1 / 3, 2 / 3, 1].map((f, i) => (
          <span key={i}>{i === 3 ? "Now" : fmtTick(history.start + (history.end - history.start) * f, range)}</span>
        ))}
      </div>
    </div>
  );
}
