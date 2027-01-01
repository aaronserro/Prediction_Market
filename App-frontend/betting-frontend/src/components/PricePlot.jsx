// The price lines on a market page, drawn with Plotly. Plotly is large, so it loads the first time
// a chart is shown instead of with the rest of the site.
import { useEffect, useRef, useState } from "react";
import plotlyUrl from "plotly.js-basic-dist-min/plotly-basic.min.js?url";
import { useTheme } from "../lib/theme.jsx";

// A plain script, because Vite's dev server can't parse its own bundled copy of this file.
let plotly;
const loadPlotly = () => {
  plotly ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = plotlyUrl;
    script.onload = () => resolve(window.Plotly);
    script.onerror = () => { plotly = undefined; script.remove(); reject(new Error("Plotly didn't load")); };
    document.head.append(script);
  });
  return plotly;
};

/** Plotly can't read CSS variables or oklch(), so colours are turned into rgba() first. */
function resolveColors(el, colors, alpha = 1) {
  const probe = document.createElement("span");
  el.append(probe);
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const out = colors.map((color) => {
    probe.style.color = color;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = getComputedStyle(probe).color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgba(${r},${g},${b},${((a / 255) * alpha).toFixed(3)})`;
  });
  probe.remove();
  return out;
}

/** Plotly shows times as written, so write them in the reader's time zone. */
const localTime = (t) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 23);

/** A range around the data on round numbers, at least 20 points tall. */
function fitRange(values) {
  let lo = Math.max(0, Math.floor((Math.min(...values) - 4) / 10) * 10);
  let hi = Math.min(100, Math.ceil((Math.max(...values) + 4) / 10) * 10);
  if (hi - lo < 20) { if (hi < 100) hi += 10; else lo -= 10; }
  return { range: [lo, hi], dtick: hi - lo > 50 ? 25 : hi - lo > 30 ? 20 : 10 };
}

/**
 * @param lines  [{ id, label, color }] outcomes to draw
 * @param data   from priceLines()
 * @param view   changes when the zoom should reset (market and range)
 */
export default function PricePlot({ lines, data, view, height = 280 }) {
  const ref = useRef(null);
  const { theme } = useTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadPlotly().then((Plotly) => {
      const el = ref.current;
      if (!alive || !el) return;
      // The theme is set on <html> after this effect is queued, so colours are read here.
      const [text, muted, grid, panel, edge] = resolveColors(el, ["var(--tx)", "var(--mu)", "var(--bd)", "var(--sf)", "var(--bd2)"]);
      const colors = resolveColors(el, lines.map((l) => l.color));
      const [fill] = resolveColors(el, [lines[0].color], 0.14);
      const x = data.times.map(localTime);
      const end = x.length - 1;
      const canDrag = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
      const font = { family: "Archivo, system-ui, sans-serif", size: 11, color: muted };

      return Plotly.react(el, lines.map((l, i) => ({
        type: "scatter",
        mode: "lines+markers",
        name: l.label.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]),
        x,
        y: data.series[l.id],
        // The price holds until the next trade, then steps.
        line: { color: colors[i], width: 2.25, shape: "hv" },
        marker: { color: colors[i], size: x.map((_, k) => (k === end ? 9 : 0)), opacity: 1, line: { width: 0 } },
        cliponaxis: false,
        ...(lines.length === 1 ? { fill: "tozeroy", fillcolor: fill } : {}),
        hovertemplate: "%{y:.0f}%",
      })), {
        height,
        margin: { l: 4, r: 50, t: 10, b: 28 },
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",
        font,
        showlegend: false,
        dragmode: canDrag ? "zoom" : false,
        hovermode: "x unified",
        hoverlabel: { bgcolor: panel, bordercolor: edge, font: { ...font, size: 12.5, color: text } },
        uirevision: view,
        xaxis: {
          type: "date", range: [x[0], x[end]], nticks: el.clientWidth < 500 ? 4 : 6, showgrid: false, zeroline: false, fixedrange: !canDrag,
          hoverformat: "%b %-d, %-I:%M %p",
          tickformatstops: [
            { dtickrange: [null, 6e4], value: "%-I:%M:%S %p" },
            { dtickrange: [6e4, 864e5 - 1], value: "%-I:%M %p\n%b %-d" },
            { dtickrange: [864e5, null], value: "%b %-d" },
          ],
          showspikes: true, spikemode: "across", spikethickness: 1, spikedash: "solid", spikecolor: edge,
        },
        yaxis: { ...fitRange(lines.flatMap((l) => data.series[l.id])), side: "right", ticks: "outside", ticklen: 10, tickcolor: "rgba(0,0,0,0)", ticksuffix: "%", gridcolor: grid, griddash: "dot", zeroline: false, fixedrange: true },
      }, { displayModeBar: false, doubleClick: "reset", showTips: false });
    }).catch((e) => { console.error(e); if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [lines, data, view, height, theme]);

  // Follow the panel's width (the sidebar changes it without a window resize), and clean up.
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => plotly?.then((P) => { if (el.isConnected && el.data) P.Plots.resize(el); }).catch(() => {}));
    ro.observe(el);
    return () => { ro.disconnect(); plotly?.then((P) => P.purge(el)).catch(() => {}); };
  }, []);

  if (failed) return <p className="py-8 text-center text-[14px] text-mu">The chart couldn’t be loaded. Refresh to try again.</p>;
  return <div ref={ref} className="price-plot" role="img" aria-label={`Price history for ${lines.map((l) => l.label).join(", ")}`} style={{ height }} />;
}
