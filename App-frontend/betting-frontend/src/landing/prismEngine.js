// The landing page's moving parts, ported from public/storm/landing-reference.html.
//
// startPrismLanding(root) finds its elements inside `root` (by data-* attributes and a
// few classes the React markup sets), then runs one requestAnimationFrame loop:
//   - scroll position (0 to 1 over the page) drives everything;
//   - it tells React which text boxes are open (onOpen), and React animates them in
//     with Motion-Primitives (InView, TextEffect);
//   - WebGL draws a glass PRYZM wordmark, a ray-traced glass prism turning through a
//     4th dimension, falling glitter, and a beam of light per open box.
// It returns a function that stops the loop, removes every listener and releases
// the WebGL context, so React can mount and unmount it safely (StrictMode included).
//
// Elements it expects inside root:
//   [data-stage]        the fixed full-screen scene
//   [data-mark]         the PRYZM wordmark <svg> (its paths are turned into glass)
//   (the engine adds its own <canvas> to the stage and removes it again on cleanup,
//   so a remount never gets back a WebGL context that was already released)
//   [data-hint]         "Scroll to see how a trade works"
//   [data-footer]       fades in at the end
//   [data-scene]        each scene, with data-from / data-to (scroll range, 0 to 1);
//                       the hero scene also has data-hero
//   [data-box]          each text box, with data-key (its name for onOpen), data-in
//                       (where it opens) and data-ray (white, yes or no); bars that
//                       grow are <i> elements with data-bar

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => x * x * (3 - 2 * x);
const mix = (a, b, t) => a + (b - a) * t;

/* ---------- The prism: a pyramid extruded into the 4th dimension ----------
   Same construction as a tesseract (a cube extruded into 4D). Two copies of the
   logo's pyramid sit at w = -W and w = +W, joined corner to corner. Turning it
   through the x-w plane passes the inner pyramid out through the outer one.    */
const R = 0.95, W = 0.75, D = 2.6, CAM = 6.5;
const P3 = [[0, 1.2, 0], [R, -0.72, 0], [0, -0.72, R], [-R, -0.72, 0], [0, -0.72, -R]];
const V4 = [-W, W].flatMap((w) => P3.map((v) => [...v, w]));
const FACES = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [1, 2, 3, 4]];

function shape(turn, yaw, pitch) {
  const a = turn - 0.46 * Math.sin(2 * turn); // lingers whenever it matches the logo
  const ca = Math.cos(a), sa = Math.sin(a), cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return V4.map(([x, y, z, w]) => {
    const x1 = x * ca - w * sa, w1 = x * sa + w * ca, k = (D / (D - w1)) * 0.72;
    const X = x1 * k, Y = (y - 0.05) * k, Z = z * k;
    const x2 = X * cyw + Z * syw, z2 = -X * syw + Z * cyw;
    return [x2, Y * cp - z2 * sp, Y * sp + z2 * cp];
  });
}

// Tallest the turning shape ever gets above and below its centre, in units.
const REACH = [0, 0];
for (let i = 0; i < 60; i++)
  for (let j = 0; j < 24; j++)
    for (const [, y, z] of shape((i / 60) * Math.PI * 2, (j / 24) * Math.PI * 2, 0.4)) {
      const Y = ((y * CAM) / (CAM - z)) * 1.25;
      REACH[0] = Math.max(REACH[0], Y);
      REACH[1] = Math.max(REACH[1], -Y);
    }

// Where the prism lives under the wordmark: [scroll, bottom of its space (0 to 1 of the screen)]
const WIDE = [[0, 0.86], [0.1, 0.95], [0.84, 0.95], [0.94, 0.535]];
const TALL = [[0, 0.6], [0.1, 0.47], [0.84, 0.47], [0.94, 0.53]];

const INK = { white: [0.62, 0.66, 1], yes: [0.25, 0.79, 0.81], no: [1, 0.44, 0.55] };
// The stage colour behind everything (#080a1e); LandingPage.jsx uses the same for its fallback.
const NIGHT = [0.031, 0.039, 0.118];
const OPEN = 0.022; // scroll distance for a box's beam to reach it

/* ---------- Shaders ---------- */
const RECT = `attribute vec2 a;uniform vec4 r;varying vec2 q;void main(){q=a;gl_Position=vec4(r.xy+a*r.zw,0.,1.);}`;

// The photo studio around the glass: a dark room, pale panels that give glass its edges, two bright lamps.
const STUDIO = `
float strip(float x,float c,float w){return smoothstep(w,w*.72,abs(x-c));}
vec3 studio(vec3 d){
  float a=atan(d.x,-d.z);
  vec3 c=mix(vec3(.03,.04,.11),vec3(.13,.14,.30),smoothstep(-.7,.45,d.y));
  float k=strip(a,1.12,.17)+strip(a,-1.42,.24)+strip(a,2.35,.30)+strip(a,-2.45,.16)+.8*strip(d.y,-.80,.12)+.7*strip(d.y,.70,.05);
  c=mix(c,vec3(.46,.48,.95),clamp(k,0.,1.)*.55);
  c*=mix(vec3(1.),vec3(.62,.74,1.08),.65*smoothstep(.15,.95,d.x));
  c*=mix(vec3(1.),vec3(.86,.66,1.08),.65*smoothstep(.15,.95,-d.x));
  c+=1.5*strip(a,-.78,.11)*smoothstep(-.35,.1,d.y)+1.1*strip(a,1.62,.10)*smoothstep(-.6,-.2,d.y);
  return c;}
vec3 film(vec3 c){return min(c,vec3(1.));}`;

const COPY_FS = `varying vec2 q;uniform sampler2D bg;void main(){gl_FragColor=texture2D(bg,q*.5+.5);}`;

/* Ray-traced glass. Every pixel sends light of several wavelengths into the solid; each one refracts,
   reflects inside and leaves in its own direction, which is where the rainbow edges come from. */
const GLASS_FS = `uniform sampler2D bg;uniform vec2 res,c;uniform float s,on;uniform float hn;uniform vec4 H[16],A[5],B[5];
 const float CAM=6.5;${STUDIO}
 float in5(vec4 P[5],vec3 p){float m=-9.;for(int i=0;i<5;i++)m=max(m,dot(P[i].xyz,p)-P[i].w);return m<0.?1.:0.;}
 void cross5(vec4 P[5],vec3 p,vec3 d,float inside,inout float t,inout vec3 n,inout float hull){
   float a=-1e3,b=1e3;vec3 na=vec3(0.),nb=vec3(0.);
   for(int i=0;i<5;i++){float k=dot(P[i].xyz,d),x=(P[i].w-dot(P[i].xyz,p))/k;
     if(k<0.){if(x>a){a=x;na=P[i].xyz;}}else if(x<b){b=x;nb=P[i].xyz;}}
   if(inside>.5){if(b>1e-3&&b<t-2e-3){t=b;n=nb;hull=0.;}}
   else if(a<b&&a>1e-3&&a<t-2e-3){t=a;n=na;hull=0.;}}
 vec3 behind(vec3 p,vec3 d){
   vec3 P=p+d*1.5;float k=CAM/(CAM-P.z);vec2 u=(c+P.xy*k*s)/res;
   return mix(studio(d),texture2D(bg,clamp(u,0.,1.)).rgb,smoothstep(.45,.85,-d.z));}
 float fres(float c0,float n1,float n2){float r=(n1-n2)/(n1+n2);r*=r;return r+(1.-r)*pow(1.-clamp(c0,0.,1.),5.);}
 void main(){
   vec3 sum=vec3(0.),wsum=vec3(0.);float cover=0.;
   for(int j=0;j<SAMPLES;j++){
     float w=(float(j)+.5)/float(SAMPLES);
     vec2 jit=vec2(fract(float(j)*.618+.2),w)-.5;
     vec3 band=clamp(1.5-abs(4.*w-vec3(.6,2.,3.4)),0.,1.);wsum+=band;
     vec3 ro=vec3(0.,0.,CAM),rd=normalize(vec3((gl_FragCoord.xy+jit-c)/s,-CAM));
     float a=-1e3,b=1e3;
     for(int i=0;i<16;i++){if(float(i)>=hn)break;float k=dot(H[i].xyz,rd),x=(H[i].w-dot(H[i].xyz,ro))/k;if(k<0.)a=max(a,x);else b=min(b,x);}
     if(a>=b){sum+=band*texture2D(bg,gl_FragCoord.xy/res).rgb;continue;}
     cover+=1.;
     vec3 n=vec3(0.);
     for(int i=0;i<16;i++){if(float(i)>=hn)break;float k=dot(H[i].xyz,rd);if(k<0.){float x=(H[i].w-dot(H[i].xyz,ro))/k;n+=H[i].xyz*exp((x-a)*60.);}}
     n=normalize(n);
     vec3 p=ro+rd*a,d=rd;float disp=mix(-.035,.05,w);
     float ia=in5(A,p+d*4e-3),ib=in5(B,p+d*4e-3),n1=1.72-.21*(ia+ib)+disp;
     float F=fres(-dot(d,n),1.,n1);
     vec3 L=studio(reflect(d,n))*F*1.25,T=vec3(1.-F),e=refract(d,n,1./n1);
     d=e;bool gone=false;
     for(int h=0;h<8;h++){
       float t=1e3,hull=1.;vec3 m=vec3(0.);
       for(int i=0;i<16;i++){if(float(i)>=hn)break;float k=dot(H[i].xyz,d);if(k>1e-5){float x=(H[i].w-dot(H[i].xyz,p))/k;if(x<t){t=x;m=H[i].xyz;}}}
       t=max(t,0.);
       cross5(A,p,d,ia,t,m,hull);cross5(B,p,d,ib,t,m,hull);
       p+=d*t;T*=exp(-t*vec3(.15,.15,.015));
       if(dot(m,d)>0.)m=-m;
       vec3 q=p+d*4e-3;float ja=in5(A,q),jb=in5(B,q),n2=hull>.5?1.:1.72-.21*(ja+jb)+disp;
       e=refract(d,m,n1/n2);
       if(dot(e,e)<.5){d=reflect(d,m);}
       else{
         float f=fres(-dot(d,m),n1,n2);
         if(hull>.5){L+=T*(1.-f)*behind(p,e);T*=f;d=reflect(d,m);if(f<.06){gone=true;break;}}
         else{L+=T*f*.6*studio(reflect(d,m));T*=1.-f;d=e;n1=n2;ia=ja;ib=jb;}
       }
       p+=d*5e-4;
     }
     if(!gone)L+=T*(studio(d)*.6+vec3(.05,.06,.12));
     sum+=band*film(L);
   }
   if(cover<.5)discard;
   gl_FragColor=vec4(sum/wsum,1.)*on;}`;

/* The wordmark: a clear slab with rounded edges. Texture = slope in x,y / shadow / coverage */
const WORD_FS = `varying vec2 q;uniform sampler2D bg,m;uniform vec2 res;uniform float on,t,px;uniform vec2 look;${STUDIO}
 void main(){
   vec2 u=q*.5+.5;u.y=1.-u.y;vec4 k=texture2D(m,u);vec2 scr=gl_FragCoord.xy/res;
   float sh=texture2D(m,u-vec2(.004,.045)).b;
   vec3 under=texture2D(bg,scr).rgb*(1.-vec3(.20,.19,.07)*sh*on);
   vec2 g=(k.rg*2.-1.)*vec2(1.,-1.);float edge=clamp(length(g),0.,1.);
   vec3 n=normalize(vec3(g*1.25,1.-.62*edge));
   vec2 off=-g*px*26./res;
   vec3 thru=vec3(texture2D(bg,scr+off*.8).r,texture2D(bg,scr+off).g,texture2D(bg,scr+off*1.25).b);
   vec3 hue=mix(vec3(.16,.44,1.),vec3(.62,.20,1.),smoothstep(.05,.95,u.x+.06*(u.y-.5)));
   vec3 v=normalize(vec3((u-.5)*vec2(1.1,.5)+look*vec2(.18,.12),-1.));
   float F=.04+.96*pow(1.-n.z,3.);
   vec3 r=studio(reflect(v,n)+vec3(.10*sin(t*.35),0.,0.));
   vec3 rim=.5+.5*cos(6.283*(vec3(.0,.33,.67)+.55*atan(g.y,g.x)/3.14+u.x*.8));
   // On the dark stage the slab glows faintly in its own hue, so it doesn't vanish into the night.
   vec3 c=thru*mix(vec3(1.),hue,.13+.45*edge)+hue*(.16+.22*edge);
   c=mix(c,hue*.55+rim*.45,.34*smoothstep(.25,.95,edge));
   c=mix(c,r,clamp(F*.85,0.,.8)*smoothstep(.05,.4,edge));
   float lamp=smoothstep(.72,.98,dot(n,normalize(vec3(-.55+look.x*.2,.62,.55))));
   c+=lamp*edge*1.1;
   c+=.12*smoothstep(.10,.0,abs(fract(u.x*.9+u.y*.18-t*.05)-.5))*(1.-edge);
   gl_FragColor=vec4(mix(under,film(c),k.a*on),1.);}`;

const LINE_VS = `attribute vec2 a;attribute vec2 b;attribute vec4 c;attribute float d;varying vec2 q;varying vec4 k;varying float I;void main(){q=b;k=c;I=d;gl_Position=vec4(a,0.,1.);}`;
const LINE_FS = `varying vec2 q;varying vec4 k;varying float I;void main(){
   float d=abs(q.x),cap=smoothstep(1.,.9,abs(q.y));
   float core=exp(-d*d/(k.a*k.a)),halo=pow(max(0.,1.-d),3.)*.28;
   float al=clamp((core*.75+halo)*cap*I,0.,1.);gl_FragColor=vec4(k.rgb*al,al);}`;

// The stars. Exported for starEngine.js, which draws them behind the other pages.
export const DUST_VS = `attribute vec4 s;uniform float t,fall,px;varying float A;varying float K;varying vec3 T;
 void main(){
   float z=mix(.35,1.,s.z*s.z),y=fract(s.y+fall*z+s.w*7.);
   float x=fract(s.x+.018*sin(t*.5*z+s.w*40.));
   float f=pow(abs(sin(t*(.6+s.w*1.7)+s.w*90.)),16.);
   float big=step(.9,s.w);
   A=(.50+.9*f)*z*smoothstep(0.,.06,y)*smoothstep(1.,.94,y);K=big*f;
   T=mix(mix(vec3(.72,.78,.95),vec3(.46,.62,1.),step(.45,fract(s.w*13.))),vec3(.66,.42,1.),step(.75,fract(s.w*13.)));
   gl_Position=vec4(x*2.-1.,1.-y*2.,0.,1.);
   gl_PointSize=px*z*mix(3.4+3.*f,10.+20.*f,big);}`;
// `day` (0 unless set) darkens them so they show on a light page.
export const DUST_FS = `uniform float day;varying float A,K;varying vec3 T;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);
   float dotc=smoothstep(1.,.15,r)*(1.-K);
   float star=K*(exp(-r*r*26.)+.65*max(0.,1.-r)*(exp(-abs(p.x)*22.)+exp(-abs(p.y)*22.)));
   float al=clamp(A*(dotc+star),0.,1.);vec3 c=mix(T,T*T*T,day);gl_FragColor=vec4(mix(c,vec3(1.),K*exp(-r*r*60.)*.8*(1.-day))*al,al);}`;

// Soft shadow under the prism, with the split light that glass throws inside it.
const SHADOW_FS = `varying vec2 q;uniform float on,t;void main(){
   float d=length(q*vec2(1.,1.)),s=pow(max(0.,1.-d),1.6)*.34;
   float x=q.x*1.5+q.y*.5,l=exp(-pow((q.y+.10+.12*q.x)*4.2,2.))*smoothstep(.75,.1,abs(q.x-.12));
   vec3 rain=clamp(1.5-abs(4.*clamp(x*.8+.45,0.,1.)-vec3(3.2,2.,.8)),0.,1.);
   float a=s*on;vec3 c=mix(vec3(.30,.30,.62),rain*.7+.35,l*.75);
   gl_FragColor=vec4(c*a,a);}`;

/* ---------- Geometry helpers ---------- */
const plane = (A, B, C, mid) => {
  const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n);
  if (l < 1e-6) return null;
  n = n.map((x) => x / l);
  let d = n[0] * A[0] + n[1] * A[1] + n[2] * A[2];
  if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] > d) { n = n.map((x) => -x); d = -d; }
  return [...n, d];
};
const centre = (P) => [0, 1, 2].map((i) => P.reduce((s, v) => s + v[i], 0) / P.length);
const cell = (P) => { const m = centre(P); return FACES.flatMap((f) => plane(P[f[0]], P[f[1]], P[f[2]], m) || [0, 1, 0, -9]); };
function hull(P) {
  const m = centre(P), out = [];
  for (let i = 0; i < P.length; i++)
    for (let j = i + 1; j < P.length; j++)
      for (let k = j + 1; k < P.length; k++) {
        const q = plane(P[i], P[j], P[k], m);
        if (!q) continue;
        if (P.some((v) => q[0] * v[0] + q[1] * v[1] + q[2] * v[2] > q[3] + 1e-4)) continue;
        if (out.some((o) => o[0] * q[0] + o[1] * q[1] + o[2] * q[2] > 0.99995)) continue;
        out.push(q);
      }
  return out.slice(0, 16);
}

export function startPrismLanding(root, { onOpen } = {}) {
  const $ = (s) => root.querySelector(s);
  const $$ = (s, r = root) => [...r.querySelectorAll(s)];
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stage = $("[data-stage]"), mark = $("[data-mark]"), hint = $("[data-hint]"), foot = $("[data-footer]");

  const scenes = $$("[data-scene]").map((el) => ({
    el,
    hero: el.hasAttribute("data-hero"),
    from: +el.dataset.from,
    to: +el.dataset.to,
    boxes: $$("[data-box]", el).map((b) => ({
      el: b, key: b.dataset.key, at: +b.dataset.in, ray: b.dataset.ray, bars: $$("[data-bar]", b), open: 0,
    })),
  }));

  let vw = 1, vh = 1, dpr = 1, small = false, cx = 0, cy = 0, unit = 1, quality = 1, top0 = 0;
  let markBox = [0, 0, 1, 1], slow = 0, p = 0, t0 = 0, lastT = 0, raf = 0, alive = true;
  const look = [0, 0], aim = [0, 0];

  /* ---------- Text boxes: open on a beam; React animates them in once open ---------- */
  let reported = "";
  function layoutText(pos) {
    const shown = [];
    for (const s of scenes) {
      const out = s.to > 1 ? 0 : ease(clamp((pos - (s.to - 0.022)) / 0.022)); // everything folds back into the prism
      const live = pos >= s.from - 0.001 && pos < s.to;
      s.el.style.visibility = live ? "visible" : "hidden";
      if (s.hero) { s.el.style.opacity = 1 - ease(clamp(pos / 0.07)); continue; }
      for (const b of s.boxes) {
        b.open = live ? ease(clamp((pos - b.at) / OPEN)) * (1 - out) : 0;
        if (!live) continue;
        if (b.open > 0.25) shown.push(b.key);
        b.bars.forEach((r, i) => { r.style.transform = `scaleX(${ease(clamp((pos - b.at - OPEN - i * 0.012) / 0.04))})`; });
      }
    }
    if (foot) foot.style.opacity = ease(clamp((pos - 0.93) / 0.05));
    if (hint) hint.style.opacity = 1 - clamp(pos / 0.03);
    const now = shown.join(" ");
    if (now !== reported) { reported = now; onOpen?.(new Set(shown)); }
  }

  /* ---------- WebGL ---------- */
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  mark.after(canvas);
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
  let G = null;
  const nx = (x) => (x / vw) * 2 - 1, ny = (y) => 1 - (y / vh) * 2;

  const prog = (v, f) => {
    const pr = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, "precision highp float;" + f]]) {
      const o = gl.createShader(t);
      gl.shaderSource(o, src); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o));
      gl.attachShader(pr, o);
    }
    gl.linkProgram(pr);
    const u = {}, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(pr, i).name; u[k.replace("[0]", "")] = gl.getUniformLocation(pr, k); }
    return { p: pr, u };
  };
  const attrs = (pr, list) => {
    const st = list.reduce((s, l) => s + l[1], 0) * 4;
    let o = 0;
    for (const [n, c] of list) {
      const i = gl.getAttribLocation(pr.p, n);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, gl.FLOAT, false, st, o); o += c * 4;
    }
  };
  function rect(pr, x0, y0, x1, y1) { // CSS pixels
    gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); attrs(pr, [["a", 2]]);
    gl.uniform4f(pr.u.r, (nx(x0) + nx(x1)) / 2, (ny(y0) + ny(y1)) / 2, (x1 - x0) / vw, (y1 - y0) / vh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function line(out, a, b, w, core, rgb, i0, i1) {
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const c = [[a, -1, -1, i0], [a, 1, -1, i0], [b, -1, 1, i1], [b, 1, 1, i1]].map(([pt, s, e, i]) => [nx(pt[0] - dy * w * s), ny(pt[1] + dx * w * s), s, e, ...rgb, core, i]);
    out.push(...c[0], ...c[1], ...c[2], ...c[2], ...c[1], ...c[3]);
  }
  function drawLines(arr) {
    if (!arr.length) return;
    gl.useProgram(G.line.p); gl.bindBuffer(gl.ARRAY_BUFFER, G.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
    attrs(G.line, [["a", 2], ["b", 2], ["c", 4], ["d", 1]]); gl.drawArrays(gl.TRIANGLES, 0, arr.length / 9);
  }

  /* Turn the wordmark outline into a rounded glass surface */
  function makeWord() {
    const PAD = 60, X = 40 - PAD, Y = 40 - PAD, W0 = 1385 + PAD * 2, H0 = 293 + PAD * 2, k = 1024 / W0, w = 1024, h = Math.round(H0 * k);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.scale(k, k); g.translate(-X, -Y); g.lineWidth = 9; g.lineJoin = "round";
    for (const e of $$("path", mark)) { const pa = new Path2D(e.getAttribute("d")); g.fill(pa); g.stroke(pa); }
    const src = g.getImageData(0, 0, w, h).data, n = w * h, cov = new Float32Array(n);
    for (let i = 0; i < n; i++) cov[i] = src[i * 4 + 3] / 255;
    // distance from every inside pixel to the outline
    const D2 = new Float64Array(n);
    for (let i = 0; i < n; i++) D2[i] = cov[i] > 0.5 ? 1e9 : 0;
    const pass = (len, at) => {
      const f = new Float64Array(len), v = new Int32Array(len), z = new Float64Array(len + 1);
      for (let i = 0; i < len; i++) f[i] = D2[at(i)];
      let j = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
      for (let i = 1; i < len; i++) {
        let s;
        do { s = (f[i] + i * i - f[v[j]] - v[j] * v[j]) / (2 * i - 2 * v[j]); } while (s <= z[j] && j-- > 0);
        j++; v[j] = i; z[j] = s; z[j + 1] = 1e20;
      }
      j = 0;
      for (let i = 0; i < len; i++) { while (z[j + 1] < i) j++; D2[at(i)] = (i - v[j]) ** 2 + f[v[j]]; }
    };
    for (let x = 0; x < w; x++) pass(h, (i) => i * w + x);
    for (let y = 0; y < h; y++) pass(w, (i) => y * w + i);
    const blur = (a, r) => {
      const o = new Float32Array(n);
      for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]; if (x >= 0) o[y * w + x] = s / (2 * r + 1); } }
      const q = new Float32Array(n);
      for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += o[(y + r) * w + x]; if (y - r - 1 >= 0) s -= o[(y - r - 1) * w + x]; if (y >= 0) q[y * w + x] = s / (2 * r + 1); } }
      return q;
    };
    const bev = 11;
    let hgt = new Float32Array(n);
    for (let i = 0; i < n; i++) { const d = Math.min(1, Math.sqrt(D2[i]) / bev); hgt[i] = Math.sqrt(1 - (1 - d) ** 2) * bev; }
    hgt = blur(hgt, 2);
    const sh = blur(blur(cov, 9), 9), out = new Uint8Array(n * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const gx = (hgt[y * w + Math.max(0, x - 1)] - hgt[y * w + Math.min(w - 1, x + 1)]) / 2, gy = (hgt[Math.max(0, y - 1) * w + x] - hgt[Math.min(h - 1, y + 1) * w + x]) / 2;
        const l = Math.hypot(gx, gy), m = l > 0 ? Math.min(1, l * 0.8) / l : 0;
        out[i * 4] = 127.5 + gx * m * 127.5; out[i * 4 + 1] = 127.5 + gy * m * 127.5; out[i * 4 + 2] = sh[i] * 255; out[i * 4 + 3] = cov[i] * 255;
      }
    gl.bindTexture(gl.TEXTURE_2D, G.mark);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
    G.pad = [PAD / 1385, PAD / 293];
  }

  if (gl) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const samples = window.innerWidth < 900 ? "5" : "8";
    G = {
      copy: prog(RECT, COPY_FS),
      glass: prog(RECT, GLASS_FS.replace(/SAMPLES/g, samples)),
      word: prog(RECT, WORD_FS),
      line: prog(LINE_VS, LINE_FS),
      dust: prog(DUST_VS, DUST_FS),
      shadow: prog(RECT, SHADOW_FS),
    };
    const seeds = new Float32Array(3600 * 4).map(() => Math.random());
    G.seed = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.seed); gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
    G.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    G.buf = gl.createBuffer();
    const tex = () => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [["WRAP_S", "CLAMP_TO_EDGE"], ["WRAP_T", "CLAMP_TO_EDGE"], ["MIN_FILTER", "LINEAR"], ["MAG_FILTER", "LINEAR"]]) gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k], gl[v]);
      return t;
    };
    G.bg = tex(); G.fbo = gl.createFramebuffer(); G.mark = tex(); makeWord();
    mark.style.opacity = 0; // the SVG stays for layout and screen readers; the glass version is drawn in WebGL
  }

  function place(pos) {
    const K = small ? TALL : WIDE;
    let i = 0;
    while (i < K.length - 2 && pos > K[i + 1][0]) i++;
    const low = mix(K[i][1], K[i + 1][1], ease(clamp((pos - K[i][0]) / (K[i + 1][0] - K[i][0])))) * vh;
    unit = Math.min((low - top0) / (REACH[0] + REACH[1]), vw * 0.2);
    cx = vw / 2;
    cy = top0 + unit * REACH[0] + (low - top0 - unit * (REACH[0] + REACH[1])) / 2;
  }

  function draw(t, pos, intro) {
    const e1 = ease(clamp(intro * 1.4)), e2 = ease(clamp(intro * 1.4 - 0.4)), Wd = canvas.width, Hd = canvas.height, sc = Wd / vw;
    gl.viewport(0, 0, Wd, Hd);
    // ---- pass 1: what is behind the glass
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo); gl.clearColor(...NIGHT, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(G.shadow.p); gl.uniform1f(G.shadow.u.on, e2);
    const sy = cy + unit * REACH[1] * 0.93;
    rect(G.shadow, cx - unit * 1.75, sy - unit * 0.34, cx + unit * 1.95, sy + unit * 0.42);
    gl.useProgram(G.dust.p); gl.bindBuffer(gl.ARRAY_BUFFER, G.seed); attrs(G.dust, [["s", 4]]);
    gl.uniform1f(G.dust.u.t, t); gl.uniform1f(G.dust.u.fall, t * 0.075 + pos * 2.2); gl.uniform1f(G.dust.u.px, sc);
    gl.drawArrays(gl.POINTS, 0, small ? 1300 : 3600);

    // one beam in, then a ray to every open box
    const rays = [], core = [cx, cy + unit * 0.12];
    let power = 0;
    for (const s of scenes)
      for (const b of s.boxes)
        if (b.open > 0.001) {
          const r = b.el.getBoundingClientRect(), hit = [clamp(core[0], r.left, r.right), clamp(core[1], r.top, r.bottom)];
          if (small) hit[0] = clamp(core[0], r.left + r.width * 0.3, r.right - r.width * 0.3);
          const g = clamp(b.open * 1.6), end = [mix(core[0], hit[0], g), mix(core[1], hit[1], g)];
          line(rays, core, end, small ? 10 : 16, b.ray === "white" ? 0.1 : 0.16, INK[b.ray] || INK.white, 0.95 * b.open, 0.75 * b.open);
          power = Math.max(power, b.open);
        }
    const beam = Math.max(0.6 * (1 - clamp(pos / 0.09)), power) * e2;
    if (beam > 0.01) line(rays, [cx - Math.max(unit * 4.2, vw * 0.42), Math.max(top0 + 8, cy - unit * 0.9)], core, small ? 9 : 14, 0.13, INK.white, 0, beam);
    drawLines(rays);

    // ---- pass 2: the page, then the glass
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.bg);
    gl.useProgram(G.copy.p); rect(G.copy, 0, 0, vw, vh);

    gl.useProgram(G.word.p); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.mark); gl.activeTexture(gl.TEXTURE0);
    const u = G.word.u, [mx, my, mw, mh] = markBox, px = mw * G.pad[0], py = mh * G.pad[1];
    gl.uniform1i(u.bg, 0); gl.uniform1i(u.m, 1); gl.uniform2f(u.res, Wd, Hd); gl.uniform1f(u.on, e1); gl.uniform1f(u.t, t);
    gl.uniform1f(u.px, (sc * mw) / 1000); gl.uniform2f(u.look, look[0], -look[1]);
    rect(G.word, mx - px, my - py, mx + mw + px, my + mh + py);

    const turn = (still ? 0 : t * 0.22) + pos * Math.PI * 3, yaw = (still ? 0 : t * 0.28) + pos * 3 + look[0] * 0.35;
    const pts = shape(turn, yaw + Math.PI / 2, 0.4 + look[1] * 0.12);
    const S = pts.map(([x, y, z]) => { const k = (CAM / (CAM - z)) * unit * 1.25; return [cx + x * k, cy - y * k]; });
    const H = hull(pts), g = G.glass.u;
    gl.useProgram(G.glass.p); gl.uniform1i(g.bg, 0); gl.uniform2f(g.res, Wd, Hd); gl.uniform2f(g.c, cx * sc, Hd - cy * sc); gl.uniform1f(g.s, unit * 1.25 * sc);
    gl.uniform1f(g.on, e2); gl.uniform1f(g.hn, H.length);
    const pad = new Float32Array(64);
    H.forEach((q, i) => pad.set(q, i * 4));
    gl.uniform4fv(g.H, pad);
    gl.uniform4fv(g.A, cell(pts.slice(0, 5))); gl.uniform4fv(g.B, cell(pts.slice(5)));
    const xs = S.map((v) => v[0]), ys = S.map((v) => v[1]);
    rect(G.glass, Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2);
  }

  /* ---------- Loop ---------- */
  const target = () => clamp(window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight));
  function size() {
    vw = stage.clientWidth; vh = stage.clientHeight; small = vw < 900; // matches Tailwind's max-[900px] in LandingPage.jsx
    dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75);
    const m = mark.getBoundingClientRect();
    top0 = m.bottom + vh * 0.015; markBox = [m.left, m.top, m.width, m.height];
    canvas.width = Math.round(vw * dpr * quality); canvas.height = Math.round(vh * dpr * quality);
    if (G) {
      gl.bindTexture(gl.TEXTURE_2D, G.bg);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.bg, 0);
    }
  }
  function frame(now) {
    if (!alive) return;
    t0 ||= now;
    const t = still ? 4 : (now - t0) / 1000, dt = Math.min(0.05, (now - (lastT || now)) / 1000);
    lastT = now;
    // on a slow device, draw fewer pixels rather than fewer frames
    if (dt > 0.024) slow++; else slow = Math.max(0, slow - 0.5);
    if (slow > 40 && quality > 0.5 && !still) { quality -= 0.15; slow = 0; size(); }
    const to = target();
    p = still ? to : p + (to - p) * (1 - Math.exp(-dt * 9));
    if (Math.abs(to - p) < 1e-5) p = to;
    look[0] += (aim[0] - look[0]) * dt * 2; look[1] += (aim[1] - look[1]) * dt * 2;
    place(p); layoutText(p);
    if (G) draw(t, p, still ? 1 : clamp(t / 2.2));
    if (!still) raf = requestAnimationFrame(frame);
  }
  const once = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); };
  const onPointer = (e) => { if (e.pointerType === "mouse") { aim[0] = (e.clientX / vw) * 2 - 1; aim[1] = (e.clientY / vh) * 2 - 1; } };
  const onResize = () => { size(); if (still) once(); };

  size(); p = target();
  if (!still) window.addEventListener("pointermove", onPointer);
  window.addEventListener("resize", onResize);
  if (still) window.addEventListener("scroll", once, { passive: true });
  // Fonts change the wordmark's box and the text boxes' sizes: measure again once they're in.
  document.fonts?.ready.then(() => { if (alive) { size(); if (still) once(); } });
  raf = requestAnimationFrame(frame);

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    window.removeEventListener("pointermove", onPointer);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("scroll", once);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.remove();
    mark.style.opacity = "";
  };
}
