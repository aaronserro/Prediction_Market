// Full-screen canvas rain in three depths. Near and mid drops that land on a
// target's top edge (e.g. a card) end in a small splash; far rain falls behind.
// Render it only when motion is allowed: it animates every frame.
import { useEffect, useRef } from "react";

// Far → near. Density is drops per screen pixel; speed is px per second.
const LAYERS = [
  { density: 0.00009, len: [7, 12], speed: [520, 640], width: 0.6, alpha: 0.1, hits: false },
  { density: 0.00005, len: [12, 18], speed: [820, 980], width: 0.9, alpha: 0.16, hits: true },
  { density: 0.000022, len: [18, 28], speed: [1150, 1350], width: 1.2, alpha: 0.22, hits: true },
];
const WIND = 0.18; // horizontal drift per unit of fall: a slight lean to the right
const GRAVITY = 900;
const MAX_SPLASHES = 240;
const COLOR = "200, 210, 230";

const rand = (a, b) => a + Math.random() * (b - a);

function makeDrop(layer, w, h, anywhere) {
  return {
    x: rand(-h * WIND, w),
    y: anywhere ? rand(-h, h) : rand(-h * 0.25, 0),
    len: rand(...layer.len),
    v: rand(...layer.speed),
  };
}

/**
 * @param {{ targets: React.RefObject<HTMLElement[]> | (() => Iterable<HTMLElement>), live?: boolean, edgeInset?: number }} props
 * `targets` gives the elements whose top edges catch rain: a ref holding an array,
 * or a function returning them (for lists that change).
 * `live` re-measures them every frame, for elements that move on their own (e.g. sliders).
 * `edgeInset` keeps splashes off rounded corners.
 */
export default function RainCanvas({ targets, live = false, edgeInset = 14 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    let w = 0, h = 0, raf = 0, last = performance.now();
    let drops = LAYERS.map(() => []);
    let splashes = [];
    let edges = [];

    const list = () => [...((typeof targets === "function" ? targets() : targets.current) || [])].filter(Boolean);
    const measure = () => {
      edges = [];
      for (const el of list()) {
        const r = el.getBoundingClientRect();
        // Skip anything off screen: it can't catch visible rain.
        if (r.bottom < 0 || r.top > h || r.right < 0 || r.left > w) continue;
        edges.push({ top: r.top, left: r.left + edgeInset, right: r.right - edgeInset });
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drops = LAYERS.map((layer, i) => {
        const want = Math.round(w * h * layer.density);
        const keep = drops[i].slice(0, want);
        while (keep.length < want) keep.push(makeDrop(layer, w, h, true));
        return keep;
      });
      measure();
    };

    const splash = (x, y) => {
      if (splashes.length > MAX_SPLASHES) return;
      // A brief flat crown on the edge plus two or three flung droplets.
      splashes.push({ crown: true, x, y, life: 0.12, age: 0, size: rand(3, 6) });
      const n = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) {
        splashes.push({ crown: false, x, y: y - 1, vx: rand(-70, 70), vy: -rand(60, 140), life: rand(0.22, 0.38), age: 0, r: rand(0.6, 1.1) });
      }
    };

    const frame = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05); // a hidden tab shouldn't cause a jump
      last = now;
      if (live) measure();
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = "round";

      LAYERS.forEach((layer, li) => {
        ctx.beginPath();
        for (const d of drops[li]) {
          const prevY = d.y;
          d.y += d.v * dt;
          d.x += d.v * WIND * dt;
          if (layer.hits) {
            const hit = edges.find((e) => prevY < e.top && d.y >= e.top && d.x >= e.left && d.x <= e.right);
            if (hit) {
              splash(d.x - (d.y - hit.top) * WIND, hit.top);
              Object.assign(d, makeDrop(layer, w, h, false));
              continue;
            }
          }
          if (d.y - d.len > h || d.x > w + 40) {
            Object.assign(d, makeDrop(layer, w, h, false));
            continue;
          }
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * WIND, d.y - d.len);
        }
        ctx.strokeStyle = `rgba(${COLOR}, ${layer.alpha})`;
        ctx.lineWidth = layer.width;
        ctx.stroke();
      });

      splashes = splashes.filter((s) => (s.age += dt) < s.life);
      for (const s of splashes) {
        const fade = 1 - s.age / s.life;
        if (s.crown) {
          ctx.strokeStyle = `rgba(${COLOR}, ${0.35 * fade})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(s.x - s.size / 2, s.y - 0.5);
          ctx.lineTo(s.x + s.size / 2, s.y - 0.5);
          ctx.stroke();
        } else {
          s.vy += GRAVITY * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          ctx.fillStyle = `rgba(${COLOR}, ${0.5 * fade})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      raf = requestAnimationFrame(frame);
    };

    resize();
    const ro = new ResizeObserver(measure);
    list().forEach((el) => ro.observe(el));
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", measure, { passive: true, capture: true });
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", measure, { capture: true });
    };
  }, [targets, live, edgeInset]);

  return <canvas ref={canvasRef} aria-hidden="true" className="fixed inset-0 w-full h-full pointer-events-none" />;
}
