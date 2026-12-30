// The landing page's falling, twinkling stars on their own, for the background of every other page.
// Same shader, star count and speed as prismEngine.js; only the prism, wordmark and beams are left out.
// The canvas is transparent, so the page colour shows through.
import { DUST_FS, DUST_VS } from "./prismEngine.js";

/** Draws stars in `root`. Returns { setDay, stop }; setDay(true) uses darker stars, for the light theme. */
export function startStars(root, { day = false, still = false } = {}) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  root.append(canvas);
  const gl = canvas.getContext("webgl", { antialias: false });
  // Without WebGL the CSS stars and shooting stars are still there.
  if (!gl) return { setDay() {}, stop: () => canvas.remove() };

  const pr = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, DUST_VS], [gl.FRAGMENT_SHADER, "precision highp float;" + DUST_FS]]) {
    const o = gl.createShader(type);
    gl.shaderSource(o, src); gl.compileShader(o);
    gl.attachShader(pr, o);
  }
  gl.linkProgram(pr); gl.useProgram(pr);
  const u = Object.fromEntries(["t", "fall", "px", "day"].map((k) => [k, gl.getUniformLocation(pr, k)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(3600 * 4).map(() => Math.random()), gl.STATIC_DRAW);
  const s = gl.getAttribLocation(pr, "s");
  gl.enableVertexAttribArray(s); gl.vertexAttribPointer(s, 4, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let raf = 0, t0 = 0, small = false, scale = 1;
  const size = () => {
    const w = root.clientWidth, h = root.clientHeight;
    small = w < 900;
    scale = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75);
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const frame = (now) => {
    t0 ||= now;
    const t = still ? 4 : (now - t0) / 1000;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(u.t, t); gl.uniform1f(u.fall, t * 0.075); gl.uniform1f(u.px, scale); gl.uniform1f(u.day, day ? 1 : 0);
    gl.drawArrays(gl.POINTS, 0, small ? 1300 : 3600);
    if (!still) raf = requestAnimationFrame(frame);
  };
  const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); };
  const onResize = () => { size(); redraw(); };
  window.addEventListener("resize", onResize);
  onResize();

  return {
    setDay(v) { day = v; redraw(); },
    stop() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
