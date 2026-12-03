/* Ten web effects, each one carrying something already published on this site.
 *
 * Every number here is copied from a public artifact or from another page:
 *   CURVE, ESCALATED  github.com/Aeripsen/flowsentry artifacts/metrics.json
 *   ARMS              github.com/Aeripsen/flowsentry artifacts/hierarchy_benchmark.json
 *   CLASSES           the UDP class table on research.html
 *
 * Only the selected effect is mounted. Leaving it disposes its listeners,
 * observers and animation frame. Loops stop when the scene settles, scrolls out
 * of view, or the tab is hidden. With motion off, every effect jumps straight to
 * its end state, so nothing on the page needs motion to be read.
 */

(function () {
  "use strict";

  const root = document.querySelector(".ix");
  const stage = document.getElementById("ix-stage");
  if (!root || !stage) return;

  const controls = document.getElementById("ix-controls");
  const status = document.getElementById("ix-status");
  const motionButton = document.getElementById("ix-motion");
  const links = Array.from(root.querySelectorAll("[data-ix]"));
  const reducedMq = matchMedia("(prefers-reduced-motion: reduce)");
  const darkMq = matchMedia("(prefers-color-scheme: dark)");

  let paused = reducedMq.matches;
  let current = "";
  let cleanup = [];
  let wake = null;        // redraw request for the mounted effect
  let onTheme = null;     // lets an effect rebuild cached bitmaps

  /* ---------- data ---------- */

  const N_TEST = 6570;
  const CURVE = [
    { t: 0.00, coverage: 1.0000, reliability: 0.8317, n: 6570 },
    { t: 0.50, coverage: 0.8755, reliability: 0.9362, n: 5752 },
    { t: 0.70, coverage: 0.8187, reliability: 0.9745, n: 5379 },
    { t: 0.80, coverage: 0.7918, reliability: 0.9812, n: 5202 },
    { t: 0.90, coverage: 0.7664, reliability: 0.9859, n: 5035 },
    { t: 0.95, coverage: 0.7295, reliability: 0.9900, n: 4793 },
    { t: 0.99, coverage: 0.6476, reliability: 0.9932, n: 4255 }
  ];
  const ESCALATED = 0.2429;

  const CLASSES = [["VSE", 307], ["OVH", 243], ["MULTI", 209], ["HULK", 197], ["bypass", 171], ["GAME", 166]];
  const RAW = 621177;

  const ARMS = [
    {
      name: "Two stage hierarchy", note: "the design from my paper",
      rows: [["Accuracy", "0.8317", true], ["Macro F1", "0.3911", false], ["Attack PR-AUC", "0.9767", false], ["Time per flow", "1.9×", false]]
    },
    {
      name: "One forest, 60 trees", note: "the plain baseline",
      rows: [["Accuracy", "0.8311", false], ["Macro F1", "0.3946", true], ["Attack PR-AUC", "0.9771", true], ["Time per flow", "1×", true]]
    }
  ];

  const PAGES = [
    ["UDP and QUIC detection", "The SECRYPT 2026 paper, first author", "research.html"],
    ["FlowSentry", "The paper's design as a service, and the benchmark it lost", "flowsentry.html"],
    ["LedgerSentry", "Card fraud, with the review queue priced", "ledgersentry.html"],
    ["imammahdi.ca", "A bilingual charity site with a real sky", "imic.html"],
    ["Method", "How I run parallel work and check it", "method.html"]
  ];

  const pct = (x, d = 1) => (x * 100).toFixed(d) + "%";
  const num = n => n.toLocaleString("en-CA");

  /* ---------- small helpers ---------- */

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mod = (x, n) => ((x % n) + n) % n;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  function seeded(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffled(n, seed) {
    const r = seeded(seed), a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  let C = {};
  function readTheme() {
    const s = getComputedStyle(document.documentElement);
    for (const k of ["ink", "surface", "raised", "line", "text", "muted", "signal", "warn", "accent", "abstain"]) {
      C[k] = s.getPropertyValue("--" + k).trim();
    }
    C.mono = s.getPropertyValue("--mono").trim();
  }
  readTheme();

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function listen(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    cleanup.push(() => target.removeEventListener(type, fn, opts));
  }
  function say(t) { if (status.textContent !== t) status.textContent = t; }
  function button(text, fn) {
    const b = el("button", "", text);
    b.type = "button";
    controls.append(b);
    listen(b, "click", fn);
    return b;
  }
  function range(label, max, value, fn, step = 1) {
    const wrap = el("label"), input = document.createElement("input");
    input.type = "range";
    input.min = 0; input.max = max; input.step = step; input.value = value;
    wrap.append(el("span", "", label), input);
    controls.append(wrap);
    listen(input, "input", () => fn(Number(input.value)));
    return input;
  }

  /* One loop per effect. draw(dt) returns false when the scene has settled. */
  function loop(draw) {
    let id = 0, last = 0, visible = true, dead = false;
    function tick(t) {
      id = 0;
      if (dead) return;
      const dt = last ? Math.min(0.034, (t - last) / 1000) : 1 / 60;
      last = t;
      const more = draw(paused ? 0 : dt) !== false;
      if (more && !paused && visible && !document.hidden) id = requestAnimationFrame(tick);
    }
    function request() {
      if (dead || id) return;
      last = 0;
      id = requestAnimationFrame(tick);
    }
    const io = new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) request(); });
    io.observe(stage);
    listen(document, "visibilitychange", () => { if (!document.hidden && visible) request(); });
    cleanup.push(() => { dead = true; cancelAnimationFrame(id); io.disconnect(); });
    wake = request;
    request();
  }

  function canvas(label, onResize) {
    const cv = el("canvas");
    cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", label);
    stage.append(cv);
    const ctx = cv.getContext("2d");
    const s = { cv, ctx, w: 1, h: 1, d: 1 };
    function size() {
      const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
      if (w === s.w && h === s.h) return;
      s.w = w; s.h = h;
      s.d = Math.min(devicePixelRatio || 1, 2);
      cv.width = Math.round(w * s.d); cv.height = Math.round(h * s.d);
      ctx.setTransform(s.d, 0, 0, s.d, 0, 0);
      if (onResize) onResize(s);
      if (wake) wake();
    }
    s.size = size;
    const ro = new ResizeObserver(size);
    ro.observe(stage);
    cleanup.push(() => ro.disconnect());
    return s;
  }
  function offscreen(s) {
    const c = document.createElement("canvas");
    c.width = Math.round(s.w * s.d); c.height = Math.round(s.h * s.d);
    const x = c.getContext("2d");
    x.setTransform(s.d, 0, 0, s.d, 0, 0);
    return [c, x];
  }
  function at(node, e) {
    const r = node.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  function write(ctx, text, x, y, size, color, align = "left", weight = 600) {
    ctx.fillStyle = color;
    ctx.font = weight + " " + size + "px " + C.mono;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }

  /* ---------- 01 liquid cursor reveal ----------
     A small stable-fluids solver on an 8 px grid. The fluid carries a mask, the
     mask is sharpened at 2 px, and the result is cut out of the cover. */

  function liquid() {
    const CELL = 8, FINE = 2;
    let gw = 0, gh = 0, m, u, v, m2, u2, v2, pr, dv;
    let fw = 0, fh = 0, base, cover, layer, lctx, maskCv, maskCtx, maskImg, rimCv, rimCtx, rimImg;
    let full = false, last = null, hint = 0;

    const wrong = new Uint8Array(2190);
    shuffled(2190, 7).slice(0, Math.round((1 - CURVE[0].reliability) * 2190)).forEach(i => { wrong[i] = 1; });

    function paint(s) {
      const { w, h } = s;
      let b, c;
      [base, b] = offscreen(s);
      [cover, c] = offscreen(s);
      [layer, lctx] = offscreen(s);
      b.fillStyle = C.surface; b.fillRect(0, 0, w, h);
      const cols = Math.ceil(Math.sqrt(2190 * w / h)), rows = Math.ceil(2190 / cols);
      const ch = h / rows;
      for (let i = 0; i < 2190; i++) {
        const row = Math.floor(i / cols), inRow = Math.min(cols, 2190 - row * cols), cw = w / inRow;
        b.fillStyle = wrong[i] ? C.warn : C.signal;
        b.globalAlpha = wrong[i] ? 1 : 0.7;
        b.fillRect((i % cols) * cw, row * ch, cw - 1, ch - 1);
      }
      c.fillStyle = C.raised; c.fillRect(0, 0, w, h);
      const big = Math.min(58, w * 0.1);
      write(c, "6,570 flows.", w / 2, h / 2 - big * 0.28, big, C.text, "center", 700);
      write(c, "6,570 answers.", w / 2, h / 2 + big * 0.86, big, C.text, "center", 700);
      write(c, "Wipe the answers to see which were wrong", w / 2, h / 2 + big * 0.86 + 34, Math.min(14, w * 0.036), C.muted, "center", 500);

      gw = Math.ceil(w / CELL) + 2; gh = Math.ceil(h / CELL) + 2;
      const n = gw * gh;
      [m, u, v, m2, u2, v2, pr, dv] = Array.from({ length: 8 }, () => new Float32Array(n));
      maskCv = document.createElement("canvas"); rimCv = document.createElement("canvas");
      fw = Math.ceil(w / FINE); fh = Math.ceil(h / FINE);
      maskCv.width = rimCv.width = fw; maskCv.height = rimCv.height = fh;
      maskCtx = maskCv.getContext("2d"); rimCtx = rimCv.getContext("2d");
      maskImg = maskCtx.createImageData(fw, fh); rimImg = rimCtx.createImageData(fw, fh);
      rimCtx.fillStyle = C.accent; rimCtx.fillRect(0, 0, 1, 1);
      const px = rimCtx.getImageData(0, 0, 1, 1).data;
      for (let i = 0; i < fw * fh; i++) { rimImg.data[i * 4] = px[0]; rimImg.data[i * 4 + 1] = px[1]; rimImg.data[i * 4 + 2] = px[2]; }
    }

    function splat(x, y, dx, dy, radius) {
      const cx = x / CELL + 1, cy = y / CELL + 1, r = radius / CELL, reach = Math.ceil(r * 2);
      for (let j = Math.max(1, Math.floor(cy - reach)); j < Math.min(gh - 1, cy + reach); j++) {
        for (let i = Math.max(1, Math.floor(cx - reach)); i < Math.min(gw - 1, cx + reach); i++) {
          const g = Math.exp(-((i - cx) ** 2 + (j - cy) ** 2) / (r * r)), k = j * gw + i;
          m[k] = Math.min(1.15, m[k] + g * 0.9);
          u[k] += dx * g; v[k] += dy * g;
        }
      }
    }
    function sample(f, x, y) {
      x = clamp(x, 0.5, gw - 1.5); y = clamp(y, 0.5, gh - 1.5);
      const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * gw + i;
      return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + gw] * (1 - a) + f[k + gw + 1] * a) * b;
    }
    function step(dt) {
      const ku = Math.exp(-1.5 * dt), km = Math.exp(-0.3 * dt);
      let peak = 0;
      for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
        const k = j * gw + i, x = i - u[k] * dt, y = j - v[k] * dt;
        u2[k] = sample(u, x, y) * ku; v2[k] = sample(v, x, y) * ku;
        m2[k] = Math.max(0, sample(m, x, y) * km - 0.03 * dt);
        if (m2[k] > peak) peak = m2[k];
      }
      [u, u2] = [u2, u]; [v, v2] = [v2, v]; [m, m2] = [m2, m];
      for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
        const k = j * gw + i;
        dv[k] = -0.5 * (u[k + 1] - u[k - 1] + v[k + gw] - v[k - gw]); pr[k] = 0;
      }
      for (let n = 0; n < 10; n++) for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
        const k = j * gw + i;
        pr[k] = (dv[k] + pr[k - 1] + pr[k + 1] + pr[k - gw] + pr[k + gw]) * 0.25;
      }
      for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
        const k = j * gw + i;
        u[k] -= 0.5 * (pr[k + 1] - pr[k - 1]); v[k] -= 0.5 * (pr[k + gw] - pr[k - gw]);
      }
      return peak;
    }

    const s = canvas("2,190 tiles standing for 6,570 held-out flows. Tiles the model got wrong when forced to answer are rose, the rest are cyan.", paint);
    s.size();
    onTheme = () => paint(s);

    function stir(x, y) {
      full = false;
      const dx = last ? (x - last[0]) : 0, dy = last ? (y - last[1]) : 0;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 14));
      for (let i = 1; i <= steps; i++) {
        splat(x - dx * (1 - i / steps), y - dy * (1 - i / steps), clamp(dx * 2.2, -70, 70) / steps, clamp(dy * 2.2, -70, 70) / steps, 26);
      }
      last = [x, y];
      hint = 1;
      wake();
    }
    listen(s.cv, "pointermove", e => stir(...at(s.cv, e)));
    listen(s.cv, "pointerdown", e => stir(...at(s.cv, e)));
    listen(s.cv, "pointerleave", () => { last = null; });
    const toggle = button("Show every answer", () => {
      full = !full; hint = 1;
      if (!full) m.fill(0);
      toggle.textContent = full ? "Cover again" : "Show every answer";
      wake();
    });

    let hx = 0;
    loop(dt => {
      const { ctx, w, h } = s;
      ctx.drawImage(base, 0, 0, w, h);
      if (full) return false;
      if (dt && hint < 1) {                // one wipe on arrival, so the idea is visible
        hint = Math.min(1, hint + dt / 1.1);
        const x = w * lerp(0.1, 0.9, smooth(hint)), y = h * (0.5 + 0.24 * Math.sin(hint * 7));
        splat(x, y, (x - hx) * 1.6, 8 * Math.cos(hint * 7), 24);
        hx = x;
      }
      const peak = dt ? step(dt) : 1;
      const cut = maskImg.data, rim = rimImg.data, q = FINE / CELL;
      for (let j = 0, k = 3; j < fh; j++) {
        const gy = Math.min(gh - 1.001, j * q + 1), gj = gy | 0, b = gy - gj, row = gj * gw;
        for (let i = 0; i < fw; i++, k += 4) {
          const gx = Math.min(gw - 1.001, i * q + 1), gi = gx | 0, a = gx - gi, c = row + gi;
          const top = m[c] + (m[c + 1] - m[c]) * a, low = m[c + gw] + (m[c + gw + 1] - m[c + gw]) * a;
          const z = top + (low - top) * b - 0.36;
          if (z > 0.5 || z < -0.3) { cut[k] = z > 0 ? 255 : 0; rim[k] = 0; continue; }
          // divide by the slope, so the edge stays one pixel wide however thin the fluid gets
          const sx = (m[c + 1] - m[c]) * (1 - b) + (m[c + gw + 1] - m[c + gw]) * b;
          const d = z / (Math.sqrt(sx * sx + (low - top) * (low - top)) * q + 1e-4);
          cut[k] = d > 0.5 ? 255 : d < -0.5 ? 0 : (d + 0.5) * 255;
          rim[k] = d > 1.4 || d < -0.9 ? 0 : 255;
        }
      }
      maskCtx.putImageData(maskImg, 0, 0); rimCtx.putImageData(rimImg, 0, 0);
      lctx.globalCompositeOperation = "source-over";
      lctx.drawImage(cover, 0, 0, w, h);
      lctx.globalCompositeOperation = "destination-out";
      lctx.imageSmoothingQuality = "high";
      lctx.drawImage(maskCv, 0, 0, fw * FINE, fh * FINE);
      ctx.drawImage(layer, 0, 0, w, h);
      ctx.drawImage(rimCv, 0, 0, fw * FINE, fh * FINE);
      if (peak < 0.31 && hint >= 1) { m.fill(0); u.fill(0); v.fill(0); return false; }
      return true;
    });
    say("Forced to answer all 6,570 held-out flows, the model is right on 83.2% of them. About one answer in six is wrong.");
  }

  /* ---------- 02 3D page flythrough ---------- */

  function dots(total, marked, cols) {
    const ns = "http://www.w3.org/2000/svg", g = 10, rows = Math.ceil(total / cols);
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 " + cols * g + " " + rows * g);
    svg.setAttribute("aria-hidden", "true");
    const on = new Set(shuffled(total, 11).slice(0, marked));
    let off = "", hit = "";
    for (let i = 0; i < total; i++) {
      const d = "M" + (i % cols) * g + " " + Math.floor(i / cols) * g + "h7v7h-7z";
      if (on.has(i)) hit += d; else off += d;
    }
    for (const [d, c] of [[off, "var(--abstain)"], [hit, "var(--signal)"]]) {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", d); p.setAttribute("fill", c); svg.append(p);
    }
    return svg;
  }
  function bar(parts) {
    const b = el("div", "ix-bar");
    b.setAttribute("aria-hidden", "true");
    for (const [share, color] of parts) {
      const i = el("i");
      i.style.flexGrow = share; i.style.background = "var(--" + color + ")";
      b.append(i);
    }
    return b;
  }

  function flythrough() {
    const p = CURVE[2];
    const steps = [
      ["Packets become features", "The extractors turn a capture into one row per flow. The paper cut 442 features to as few as 10.", () => dots(442, 10, 34)],
      ["Stage one scores the cheap ones", "It reads only the UDP features, and settles about three flows in four by itself.", () => bar([[1 - ESCALATED, "signal"], [ESCALATED, "line"]])],
      ["Stage two takes the hard ones", "24.3% of the held-out flows move on to a model that also sees the QUIC features.", () => bar([[1 - ESCALATED, "line"], [ESCALATED, "accent"]])],
      ["If it is still unsure, it abstains", "At threshold 0.70 the detector declines 1,191 of 6,570 flows and says so.", () => bar([[p.coverage, "line"], [1 - p.coverage, "abstain"]])],
      ["What it does answer holds up", "97.5% of the remaining answers are right. Forced to answer everything, it was 83.2%.", () => bar([[p.coverage * p.reliability, "signal"], [p.coverage * (1 - p.reliability), "warn"], [1 - p.coverage, "abstain"]])]
    ];
    const view = el("div", "ix-fly"), world = el("div", "ix-world");
    view.append(world); stage.append(view);
    const cards = steps.map(([title, text, figure], i) => {
      const c = el("article", "ix-sheet");
      c.append(el("span", "ix-step", (i + 1) + " of " + steps.length), el("h3", "", title), el("p", "", text), figure());
      world.append(c);
      return c;
    });
    let pos = 0, target = 0;
    function go(x) {
      target = clamp(x, 0, steps.length - 1);
      slider.value = target;
      const i = Math.round(target);
      back.disabled = target <= 0; next.disabled = target >= steps.length - 1;
      say("Step " + (i + 1) + ": " + steps[i][0] + ".");
      wake && wake();
    }
    const back = button("Back", () => go(Math.round(target) - 1));
    const slider = range("Position", steps.length - 1, 0, go, 0.01);
    const next = button("Next", () => go(Math.round(target) + 1));
    swipe(view, d => go(Math.round(target) - d));

    loop(dt => {
      pos = dt ? lerp(pos, target, 1 - Math.exp(-7 * dt)) : target;
      if (Math.abs(pos - target) < 0.002) pos = target;
      const narrow = stage.clientWidth < 480 ? 0.5 : 1;
      cards.forEach((c, i) => {
        const d = i - pos;                  // ahead of the camera > 0, passed < 0
        const x = d > 0 ? d * 88 * narrow : d * 240 * narrow, y = d > 0 ? -d * 44 : -d * 60, z = d > 0 ? -d * 260 : -d * 420;
        c.style.transform = "translate(-50%,-50%) translate3d(" + x + "px," + y + "px," + z + "px) rotateY(" + (d > 0 ? -7 * Math.min(1, d) : -d * 16) + "deg)";
        c.style.opacity = d > 0 ? clamp(1.25 - d * 0.3, 0, 1) : clamp(1 + d * 1.5, 0, 1);
        c.style.zIndex = 50 - i;
        c.style.visibility = d < -0.7 ? "hidden" : "visible";
        c.setAttribute("aria-hidden", String(i !== Math.round(target)));
      });
      return pos !== target;
    });
    go(0);
  }

  function swipe(node, fn) {
    let x0 = null;
    listen(node, "pointerdown", e => { x0 = e.clientX; });
    listen(window, "pointerup", e => {
      if (x0 !== null && Math.abs(e.clientX - x0) > 28) fn(e.clientX > x0 ? 1 : -1);
      x0 = null;
    });
    listen(window, "pointercancel", () => { x0 = null; });
  }

  /* ---------- 03 object click momentum ----------
     Disc area is proportional to the number of flows in the class. The ground
     is the UDP-RAW disc at the same scale, which is why it barely curves. */

  function momentum() {
    let k = 2.5, R = 0, crest = 0, bodies = [], held = null, quiet = 0;
    const s = canvas("Six discs, one per small attack class, resting on the edge of the UDP-RAW disc drawn to the same scale.", layout);
    function layout() {
      const first = !bodies.length;
      k = clamp(s.w / 246, 1.2, 3.4);
      R = k * Math.sqrt(RAW); crest = s.h - Math.max(66, s.h * 0.17);
      if (first) bodies = CLASSES.map(([name, n], i) => ({ name, n, x: s.w * (0.14 + 0.144 * i), y: -30 - i * 46, vx: (i % 2 ? -1 : 1) * 30, vy: 0, r: 0, a: 0 }));
      for (const b of bodies) { b.r = k * Math.sqrt(b.n); b.x = clamp(b.x, b.r, s.w - b.r); }
      quiet = 0;
    }
    s.size();

    function physics(dt) {
      const sub = 3, h = dt / sub;
      for (let n = 0; n < sub; n++) {
        for (const b of bodies) {
          if (b === held) continue;
          b.vy += 1250 * h;
          b.x += b.vx * h; b.y += b.vy * h;
          if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.5; }
          if (b.x > s.w - b.r) { b.x = s.w - b.r; b.vx = -Math.abs(b.vx) * 0.5; }
          const dx = b.x - s.w / 2, dy = b.y - (crest + R), d = Math.hypot(dx, dy);
          if (d < R + b.r) {                       // contact with the big disc
            const nx = dx / d, ny = dy / d;
            b.x = s.w / 2 + nx * (R + b.r); b.y = crest + R + ny * (R + b.r);
            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) { const e = vn < -60 ? 0.52 : 0; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; }
            const f = Math.exp(-2.2 * h); b.vx *= f; b.vy *= f;
            b.a += (b.vx * h) / b.r;
          }
        }
        for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i], b = bodies[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, over = a.r + b.r - d;
          if (over <= 0) continue;
          const nx = dx / d, ny = dy / d, wa = a === held ? 0 : b === held ? 1 : b.n / (a.n + b.n), wb = 1 - wa;
          a.x -= nx * over * wa; a.y -= ny * over * wa; b.x += nx * over * wb; b.y += ny * over * wb;
          const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) { const f = -rel * (rel < -50 ? 1.6 : 1); a.vx -= f * nx * wa; a.vy -= f * ny * wa; b.vx += f * nx * wb; b.vy += f * ny * wb; }
        }
      }
      const fastest = Math.max(...bodies.map(b => Math.hypot(b.vx, b.vy)));
      quiet = fastest < 26 && !held ? quiet + dt : 0;
    }
    const settle = () => { for (let i = 0; i < 420; i++) physics(1 / 60); };
    if (paused) settle();

    function kick(x, y, power) {
      for (const b of bodies) {
        const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1, f = Math.max(0, 1 - d / 230) * power;
        b.vx += (dx / d) * f; b.vy += (dy / d) * f - f * 0.55;
      }
      quiet = 0;
      if (paused) settle();
      wake();
    }
    let trail = null;
    listen(s.cv, "pointerdown", e => {
      const [x, y] = at(s.cv, e);
      held = paused ? null : bodies.find(b => Math.hypot(b.x - x, b.y - y) < b.r + 4) || null;
      trail = { x, y, t: e.timeStamp, sx: x, sy: y };
      if (held) { held.vx = held.vy = 0; s.cv.setPointerCapture(e.pointerId); } else kick(x, y, 900);
      quiet = 0; wake();
    });
    listen(s.cv, "pointermove", e => {
      if (!held) { s.cv.style.cursor = bodies.some(b => Math.hypot(b.x - at(s.cv, e)[0], b.y - at(s.cv, e)[1]) < b.r) ? "grab" : ""; return; }
      const [x, y] = at(s.cv, e), dt = Math.max(8, e.timeStamp - trail.t) / 1000;
      held.vx = lerp(held.vx, (x - trail.x) / dt, 0.5); held.vy = lerp(held.vy, (y - trail.y) / dt, 0.5);
      held.x = clamp(x, held.r, s.w - held.r); held.y = Math.min(y, crest - held.r * 0.6);
      trail = { ...trail, x, y, t: e.timeStamp };
    });
    const release = () => {
      if (!held) return;
      const tapped = Math.hypot(trail.x - trail.sx, trail.y - trail.sy) < 5, b = held;
      held = null;
      if (tapped) { b.vy = -640; b.vx = (b.x < s.w / 2 ? 1 : -1) * 150; }
      b.vx = clamp(b.vx, -1400, 1400); b.vy = clamp(b.vy, -1400, 1400);
      quiet = 0; wake();
    };
    listen(s.cv, "pointerup", release);
    listen(s.cv, "pointercancel", release);
    button("Knock them up", () => kick(s.w / 2, crest + 40, 1500));
    button("Drop again", () => { bodies = []; layout(); if (paused) settle(); wake(); });

    loop(dt => {
      if (dt) physics(dt);
      const { ctx, w, h } = s;
      ctx.fillStyle = C.ink; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = C.accent;
      ctx.beginPath(); ctx.arc(w / 2, crest + R, R, 0, Math.PI * 2); ctx.fill();
      write(ctx, "UDP-RAW, 621,177 flows", w / 2, crest + 32, Math.min(17, w * 0.044), C.ink, "center", 700);
      write(ctx, "the same scale as the discs above it", w / 2, crest + 51, Math.min(13, w * 0.034), C.ink, "center", 500);
      for (const b of bodies) {
        ctx.fillStyle = C.raised; ctx.strokeStyle = C.signal; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.sin(b.a) * 0.5);
        const f = Math.max(9.5, b.r * 0.34);
        write(ctx, b.name, 0, b.r > 24 ? -1 : 3, f, C.text, "center", 700);
        if (b.r > 24) write(ctx, String(b.n), 0, f + 2, f * 0.92, C.muted, "center", 500);
        ctx.restore();
      }
      return quiet < 0.35;
    });
    say("Click a disc to bounce it, drag to throw it, or click beside them. UDP-RAW has about 3,700 times the flows of the smallest class.");
  }

  /* ---------- 04 particle disintegration ----------
     One point per held-out flow. The answered ones spell the measured
     reliability, the abstained ones fall out of it. */

  function particles() {
    const isWrong = new Uint8Array(N_TEST);
    (function () {
      const rnd = seeded(5);
      let placed = 0;
      for (let i = CURVE.length - 1; i >= 0; i--) {
        const lo = i === CURVE.length - 1 ? 0 : CURVE[i + 1].n, hi = CURVE[i].n;
        const need = Math.round(CURVE[i].n * (1 - CURVE[i].reliability)) - placed;
        const band = Array.from({ length: hi - lo }, (_, k) => lo + k);
        for (let k = 0; k < need; k++) { const j = k + Math.floor(rnd() * (band.length - k)); [band[k], band[j]] = [band[j], band[k]]; isWrong[band[k]] = 1; }
        placed += need;
      }
    })();

    const x = new Float32Array(N_TEST), y = new Float32Array(N_TEST), vx = new Float32Array(N_TEST), vy = new Float32Array(N_TEST);
    const tx = new Float32Array(N_TEST), ty = new Float32Array(N_TEST), wait = new Float32Array(N_TEST);
    const order = shuffled(N_TEST, 3), rnd = seeded(99);
    let stop = 0, size = 2, px = -999, py = -999, placedOnce = false;

    const s = canvas("6,570 points, one per held-out flow, arranged to spell the share of answers that are right.", () => aim(false));
    function aim(burst) {
      const { w, h } = s, p = CURVE[stop], floor = h - 46;
      const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h);
      const g = c.getContext("2d", { willReadFrequently: true });
      const f = Math.min(w * 0.32, h * 0.56);
      g.font = "800 " + f + "px " + C.mono; g.textAlign = "center"; g.textBaseline = "middle";
      if ("letterSpacing" in g) g.letterSpacing = -f * 0.07 + "px";
      g.fillText(pct(p.reliability), w / 2, floor * 0.5);
      const d = g.getImageData(0, 0, c.width, c.height).data, spots = [];
      for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (d[(j * c.width + i) * 4 + 3] > 128) spots.push(j * c.width + i);
      size = clamp(Math.sqrt(spots.length / p.n) * 0.82, 1.1, 3);
      for (let i = 0; i < N_TEST; i++) {
        const was = ty[i];
        if (i < p.n) {
          const q = spots[Math.floor(((order[i] % p.n) + rnd()) / p.n * spots.length)];
          tx[i] = (q % c.width) + (rnd() - 0.5) * 2; ty[i] = Math.floor(q / c.width) + (rnd() - 0.5) * 2;
        } else if (!burst || was < floor) {
          tx[i] = 14 + rnd() * (w - 28); ty[i] = h - 12 - rnd() * 20;
        }
        if (!placedOnce || paused) { x[i] = tx[i]; y[i] = ty[i]; vx[i] = vy[i] = wait[i] = 0; }
        else if (burst) {
          wait[i] = (x[i] / w) * 0.5 + rnd() * 0.2;
          const a = rnd() * 6.28, v = 40 + rnd() * 210;
          vx[i] += Math.cos(a) * v + 60; vy[i] += Math.sin(a) * v - 50;
        }
      }
      placedOnce = true;
    }
    s.size();

    function set(i) {
      const burst = i !== stop;
      stop = i; slider.value = i;
      const p = CURVE[i];
      aim(burst);
      slider.setAttribute("aria-valuetext", "threshold " + p.t.toFixed(2));
      say("Threshold " + p.t.toFixed(2) + ": " + num(p.n) + " flows answered, " + pct(p.reliability) + " of them right, " + num(N_TEST - p.n) + " abstained.");
      wake && wake();
    }
    const slider = range("Reject threshold", CURVE.length - 1, 0, set);
    button("Let it abstain", () => set(CURVE.length - 1));
    button("Force every answer", () => set(0));
    listen(s.cv, "pointermove", e => { [px, py] = at(s.cv, e); wake(); });
    listen(s.cv, "pointerdown", e => { [px, py] = at(s.cv, e); wake(); });
    listen(s.cv, "pointerleave", () => { px = py = -999; wake(); });

    loop(dt => {
      const { ctx, w, h } = s, n = CURVE[stop].n;
      let moving = false;
      if (dt) {
        const damp = Math.exp(-6.2 * dt), drift = Math.exp(-1.6 * dt);
        for (let i = 0; i < N_TEST; i++) {
          if (wait[i] > 0) { wait[i] -= dt; vx[i] *= drift; vy[i] *= drift; moving = true; }
          else {
            const pull = i < n ? 52 : 30;
            vx[i] = (vx[i] + (tx[i] - x[i]) * pull * dt) * damp; vy[i] = (vy[i] + (ty[i] - y[i]) * pull * dt) * damp;
          }
          const dx = x[i] - px, dy = y[i] - py, d2 = dx * dx + dy * dy;
          if (d2 < 2900) { const d = Math.sqrt(d2) || 1, f = (1 - d / 54) * 2600 * dt; vx[i] += dx / d * f; vy[i] += dy / d * f; }
          x[i] += vx[i] * dt; y[i] += vy[i] * dt;
          if (!moving && (Math.abs(vx[i]) > 1.5 || Math.abs(vy[i]) > 1.5)) moving = true;
        }
      }
      ctx.fillStyle = C.ink; ctx.fillRect(0, 0, w, h);
      for (const [color, from, to, want] of [[C.abstain, n, N_TEST, -1], [C.signal, 0, n, 0], [C.warn, 0, n, 1]]) {
        ctx.fillStyle = color;
        const r = want === 1 ? size * 1.25 : size;
        for (let i = from; i < to; i++) if (want < 0 || isWrong[i] === want) ctx.fillRect(x[i], y[i], r, r);
      }
      return moving;
    });
    set(0);
  }

  /* ---------- 05 genie scroll ----------
     Cards near the bottom edge are cut into strips, and each strip is squeezed
     by its own height, so the list pours out of a point. */

  function genie() {
    const STRIPS = 14;
    const list = el("div", "ix-genie");
    list.tabIndex = 0;
    list.setAttribute("role", "region");
    list.setAttribute("aria-label", "Pages on this site, scrollable");
    stage.append(list);
    const rows = PAGES.map(([title, text, href], i) => {
      const wrap = el("div", "ix-pour"), card = el("a", "ix-pour-card");
      card.href = href;
      card.append(el("b", "", title), el("span", "", text));
      wrap.append(card);
      const strips = Array.from({ length: STRIPS }, (_, k) => {
        const s = el("div", "ix-strip"), copy = card.cloneNode(true);
        s.setAttribute("aria-hidden", "true");
        copy.removeAttribute("href");
        s.append(copy); wrap.append(s);
        return [s, copy];
      });
      list.append(wrap);
      return { wrap, card, strips };
    });
    list.append(el("div", "ix-pour-end"));
    const by = d => list.scrollBy({ top: d, behavior: paused ? "auto" : "smooth" });
    button("Scroll up", () => by(-120));
    button("Scroll down", () => by(120));
    listen(list, "scroll", () => wake(), { passive: true });
    listen(list, "focusin", e => {        // a focused card is brought up to where it is flat
      if (e.target !== list) list.scrollTop = e.target.parentNode.offsetTop - 24;
    });

    loop(() => {
      const vh = list.clientHeight, top = list.scrollTop, start = vh * 0.52, end = vh * 0.98;
      for (const r of rows) {
        const h = r.card.offsetHeight, y0 = r.wrap.offsetTop - top;
        const bent = !paused && y0 + h > start && y0 < vh + 40;
        r.card.style.opacity = bent ? 0 : 1;
        for (let k = 0; k < STRIPS; k++) {
          const [s, copy] = r.strips[k];
          s.style.display = bent ? "block" : "none";
          if (!bent) continue;
          const sh = h / STRIPS, e = smooth((y0 + (k + 0.5) * sh - start) / (end - start));
          s.style.top = k * sh + "px"; s.style.height = sh + 0.6 + "px";
          copy.style.transform = "translateY(" + -k * sh + "px)";
          copy.style.height = h + "px";
          s.style.transform = "translateX(" + e * 9 + "%) scaleX(" + (1 - 0.86 * e) + ")";
        }
      }
      return false;
    });
    say("Scroll the list. It is an ordinary list of links, so the Tab key works too.");
  }

  /* ---------- 06 3D product flip ---------- */

  function flip() {
    const scene = el("div", "ix-flip"), slab = el("div", "ix-slab");
    scene.append(slab); stage.append(scene);
    ARMS.forEach((arm, i) => {
      const f = el("section", "ix-face ix-face-" + (i ? "back" : "front"));
      f.append(el("h3", "", arm.name), el("p", "", arm.note));
      const dl = el("dl");
      for (const [k, v, best] of arm.rows) { const d = el("dd", best ? "best" : "", v); dl.append(el("dt", "", k), d); }
      f.append(dl); slab.append(f);
    });
    for (const side of ["left", "right", "top", "bottom"]) slab.append(el("i", "ix-edge ix-edge-" + side));
    const faces = slab.querySelectorAll(".ix-face");
    const REST = -17;
    let angle = REST, target = REST, drag = null;
    function turn(n) {
      target = Math.round((target - REST) / 180 + n) * 180 + REST;
      const i = mod(Math.round((target - REST) / 180), 2);
      faces.forEach((f, k) => f.setAttribute("aria-hidden", String(k !== i)));
      say(i ? "The plain forest has the better macro F1 and attack PR-AUC, and scores a flow about 1.9 times faster." : "The paper's design wins one row, accuracy, by 0.0006.");
      wake && wake();
    }
    button("Flip", () => turn(1));
    listen(scene, "pointerdown", e => { drag = { x: e.clientX, a: target }; scene.setPointerCapture(e.pointerId); });
    listen(scene, "pointermove", e => { if (drag) { target = drag.a + (e.clientX - drag.x) * 0.55; wake(); } });
    const drop = () => { if (drag) { drag = null; turn(0); } };
    listen(scene, "pointerup", drop); listen(scene, "pointercancel", drop);
    loop(dt => {
      angle = dt ? lerp(angle, target, 1 - Math.exp(-(drag ? 18 : 6) * dt)) : target;
      if (Math.abs(angle - target) < 0.08) angle = target;
      const lift = Math.sin(((angle - REST) / 180) * Math.PI) ** 2;
      slab.style.transform = "translateZ(" + lift * -90 + "px) rotateX(" + (7 - lift * 4) + "deg) rotateY(" + angle + "deg)";
      return angle !== target;
    });
    turn(0);
  }

  /* ---------- 07 hyperspace tunnel ---------- */

  function tunnel() {
    const GAP = 1000, NEAR = 520, STARS = 900, rnd = seeded(21), depth = GAP * PAGES.length;
    const stars = Array.from({ length: STARS }, () => {
      const a = rnd() * 6.28, r = 190 + rnd() * 760;
      return [Math.cos(a) * r, Math.sin(a) * r * 0.75, rnd() * depth, rnd()];
    });
    const s = canvas("A tunnel with one panel for each page on this site.");
    s.size();
    const bend = t => [Math.sin(t * 2.1) * 620, Math.cos(t * 2.9) * 190];
    let pos = 0, target = 0, speed = 0;
    function go(x) {
      target = clamp(x, 0, PAGES.length - 1); slider.value = target;
      const i = Math.round(target), p = PAGES[i];
      open.href = p[2]; open.textContent = "Open " + p[0];
      back.disabled = target <= 0; next.disabled = target >= PAGES.length - 1;
      say(p[0] + ". " + p[1] + ".");
      wake && wake();
    }
    const back = button("Back", () => go(Math.round(target) - 1));
    const slider = range("Position", PAGES.length - 1, 0, go, 0.01);
    const next = button("Forward", () => go(Math.round(target) + 1));
    const open = el("a", "ix-open"); controls.append(open);
    swipe(s.cv, d => go(Math.round(target) - d));

    loop(dt => {
      const before = pos;
      pos = dt ? lerp(pos, target, 1 - Math.exp(-3.4 * dt)) : target;
      if (Math.abs(pos - target) < 0.0015) pos = target;
      speed = dt ? (pos - before) / dt : 0;
      const { ctx, w, h } = s, cx = w / 2, cy = h / 2, cam = pos * GAP - NEAR, f = NEAR;
      const fit = Math.min(1, w / 620);
      ctx.fillStyle = C.ink; ctx.fillRect(0, 0, w, h);
      const smear = clamp(speed * GAP * 0.07, -420, 420);
      ctx.lineCap = "round";
      for (const [sx, sy, sz, tint] of stars) {
        const z = mod(sz - cam, depth) + 30, z2 = Math.max(26, z + smear);
        const k = f / z, k2 = f / z2, a = clamp(1.4 - z / 3600, 0, 1);
        if (a <= 0) continue;
        ctx.globalAlpha = a * (tint < 0.8 ? 0.8 : 1);
        ctx.strokeStyle = tint < 0.8 ? C.muted : C.signal;
        ctx.lineWidth = clamp(k * 2.4, 1.3, 4);
        ctx.beginPath(); ctx.moveTo(cx + sx * k * fit, cy + sy * k * fit);
        ctx.lineTo(cx + sx * k2 * fit + 0.01, cy + sy * k2 * fit); ctx.stroke();
      }
      const eye = bend(pos);
      for (let i = PAGES.length - 1; i >= 0; i--) {
        const z = i * GAP - cam, here = bend(i);
        if (z < 90) continue;
        const k = (f / z) * fit, a = clamp((z - 90) / 260, 0, 1) * clamp(1.35 - z / 3000, 0, 1);
        if (a <= 0) continue;
        const big = w < 480 ? 1.25 : 1, pw = 470 * k * big, ph = 208 * k * big, cx = w / 2 + (here[0] - eye[0]) * k, cy = h / 2 + (here[1] - eye[1]) * k;
        ctx.globalAlpha = a;
        roundRect(ctx, cx - pw / 2, cy - ph / 2, pw, ph, 4 * k);
        ctx.fillStyle = C.surface; ctx.fill();
        ctx.strokeStyle = C.accent; ctx.lineWidth = Math.max(1, 1.5 * k); ctx.stroke();
        if (pw > 90) {
          write(ctx, PAGES[i][0], cx, cy - 8 * k * big, 27 * k * big, C.text, "center", 700);
          const words = PAGES[i][1].split(" "), lines = [""];
          ctx.font = "500 " + 15 * k * big + "px " + C.mono;
          for (const word of words) {
            const tryLine = (lines[lines.length - 1] + " " + word).trim();
            if (ctx.measureText(tryLine).width > pw * 0.86) lines.push(word); else lines[lines.length - 1] = tryLine;
          }
          lines.forEach((t, j) => write(ctx, t, cx, cy + (24 + j * 21) * k * big, 15 * k * big, C.muted, "center", 500));
        }
      }
      ctx.globalAlpha = 1;
      return pos !== target;
    });
    go(0);
  }

  /* ---------- 08 clip-path reveal ---------- */

  function clip() {
    const shots = [
      ["12:30 pm", "assets/img/imic-noon.webp", "The imammahdi.ca homepage at half past noon: blue sky, sun high."],
      ["4:45 pm", "assets/img/imic-dusk.webp", "The same homepage at quarter to five: orange horizon, sun near the ground, half moon up."],
      ["10:30 pm", "assets/img/imic-night.webp", "The same homepage at half past ten at night: stars and a half moon."]
    ];
    const frame = el("div", "ix-clip");
    const layers = shots.map(([, src, alt]) => {
      const img = el("img");
      img.src = src; img.alt = alt; img.width = 1120; img.height = 630; img.decoding = "async"; img.draggable = false;
      frame.append(img);
      return img;
    });
    stage.append(frame);
    let shown = 0, pos = 0, target = 0, ox = 50, oy = 50;
    const buttons = shots.map(([time], i) => button(time, () => { ox = 50; oy = 62; go(i); }));
    function go(i) {
      target = i;
      buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
      layers.forEach((l, k) => l.setAttribute("aria-hidden", String(k !== i)));
      say(shots[i][0] + ". The page works out the sun and moon for Thornhill, then colours the sky to match.");
      wake && wake();
    }
    listen(frame, "click", e => {
      const [x, y] = at(frame, e);
      ox = x / frame.clientWidth * 100; oy = y / frame.clientHeight * 100;
      if (target === shots.length - 1) { pos = target = 0; }
      go(target === 0 && shown === shots.length - 1 ? 0 : target + 1);
      shown = target;
    });
    loop(dt => {
      pos = dt ? pos + clamp(target - pos, -dt * 1.5, dt * 1.5) : target;
      layers.forEach((l, k) => {
        if (!k) return;
        const p = smooth(pos - (k - 1)), q = 1 - p;
        l.style.visibility = p > 0 ? "visible" : "hidden";
        l.style.clipPath = "inset(" + oy * q + "% " + (100 - ox) * q + "% " + (100 - oy) * q + "% " + ox * q + "% round " + 10 * q + "px)";
      });
      return pos !== target;
    });
    go(0);
  }

  /* ---------- 09 cylinder carousel ---------- */

  function carousel() {
    const scene = el("div", "ix-ring"), wheel = el("div", "ix-wheel"), n = CURVE.length, step = 360 / n;
    scene.append(wheel); stage.append(scene);
    const cards = CURVE.map(p => {
      const c = el("article", "ix-stop");
      c.append(el("span", "", "threshold"), el("b", "", p.t.toFixed(2)),
        bar([[p.coverage * p.reliability, "signal"], [p.coverage * (1 - p.reliability), "warn"], [1 - p.coverage, "abstain"]]));
      const dl = el("dl");
      dl.append(el("dt", "", "answers"), el("dd", "", pct(p.coverage)), el("dt", "", "and is right"), el("dd", "", pct(p.reliability)));
      c.append(dl); wheel.append(c);
      return c;
    });
    let rot = -2 * step, target = rot, drag = null;
    function snap(shift) {
      target = Math.round(target / step + shift) * step;
      const i = mod(Math.round(-target / step), n), p = CURVE[i];
      cards.forEach((c, k) => c.setAttribute("aria-hidden", String(k !== i)));
      say("Threshold " + p.t.toFixed(2) + ": answers " + pct(p.coverage) + " of flows and is right on " + pct(p.reliability) + " of those.");
      wake && wake();
    }
    button("Previous", () => snap(1));
    button("Next", () => snap(-1));
    listen(scene, "pointerdown", e => { drag = { x: e.clientX, r: target, last: e.clientX, t: e.timeStamp, v: 0 }; scene.setPointerCapture(e.pointerId); });
    listen(scene, "pointermove", e => {
      if (!drag) return;
      drag.v = (e.clientX - drag.last) / Math.max(8, e.timeStamp - drag.t); drag.last = e.clientX; drag.t = e.timeStamp;
      target = drag.r + (e.clientX - drag.x) * 0.32; wake();
    });
    const drop = () => { if (!drag) return; target += clamp(drag.v * 60, -110, 110); drag = null; snap(0); };
    listen(scene, "pointerup", drop); listen(scene, "pointercancel", drop);
    loop(dt => {
      rot = dt ? lerp(rot, target, 1 - Math.exp(-(drag ? 20 : 5) * dt)) : target;
      if (Math.abs(rot - target) < 0.05) rot = target;
      const radius = cards[0].offsetWidth / 2 / Math.tan(Math.PI / n) + 12;
      wheel.style.transform = "translateZ(" + -radius + "px) rotateX(-8deg) rotateY(" + rot + "deg)";
      cards.forEach((c, i) => {
        c.style.transform = "translate(-50%,-50%) rotateY(" + i * step + "deg) translateZ(" + radius + "px)";
        const off = Math.abs(mod(i * step + rot + 180, 360) - 180);
        c.style.opacity = clamp(1.15 - off / 120, 0, 1);
      });
      return rot !== target;
    });
    snap(0);
  }

  /* ---------- 10 agentic build ----------
     A scripted timeline, rendered from one number. It shows the rules on the
     method page: one file per worker, then a skeptic who tries to refute. */

  function agents() {
    const END = 11, board = el("div", "ix-build");
    const bar0 = el("div", "ix-build-bar");
    bar0.append(el("span", "", "page.html"), el("span", "", "scripted animation, no agent is running"));
    board.append(bar0);
    const files = ["header", "figure", "table", "notes"];
    const blocks = files.map((name, i) => {
      const b = el("div", "ix-block ix-block-" + name), fill = el("div", "ix-block-fill");
      const count = [2, 9, 8, 4][i];
      for (let k = 0; k < count; k++) fill.append(el("i"));
      const tag = el("span", "ix-verdict");
      b.append(el("span", "ix-file", name), fill, tag);
      board.append(b);
      return { b, fill, tag };
    });
    const cursors = ["worker 1", "worker 2", "worker 3", "worker 4", "skeptic"].map((n, i) => {
      const c = el("div", "ix-cursor" + (i === 4 ? " ix-cursor-skeptic" : ""));
      c.innerHTML = '<svg viewBox="0 0 16 22" aria-hidden="true"><path d="M1 1 14 12 8 13 6 21Z"/></svg>';
      c.append(el("span", "", n));
      board.append(c);
      return c;
    });
    stage.append(board);
    let t = 0, playing = false;
    const ease = (a, b) => smooth((t - a) / (b - a));
    const visits = [4.2, 5.1, 6.0, 9.6];              // when the skeptic reaches each block

    function render() {
      const W = board.clientWidth, H = board.clientHeight;
      const box = blocks.map(o => [o.b.offsetLeft, o.b.offsetTop, o.b.offsetWidth, o.b.offsetHeight]);
      blocks.forEach((o, i) => {
        let p = ease(0.5 + i * 0.25, 3 + i * 0.3);
        if (i === 2 && t > 6.7) p = t < 7.1 ? 1 - ease(6.7, 7.1) : ease(7.1, 8.9);   // redone
        o.fill.style.clipPath = "inset(0 " + (1 - p) * 100 + "% 0 0)";
        const seen = i < 2 ? t > visits[i] + 0.45 : i === 2 ? t > visits[2] + 0.45 : t > visits[3] + 0.45;
        let v = seen ? "holds" : "";
        if (i === 2) v = t > 9.3 ? "holds" : t > 8.9 ? "" : seen ? (t > 7.1 ? "redoing" : "refuted") : "";
        o.tag.textContent = v;
        o.b.dataset.state = v;
      });
      for (let i = 0; i < 4; i++) {
        const [x, y, w, h] = box[i];
        let p = ease(0.5 + i * 0.25, 3 + i * 0.3), a = 1 - ease(3.4 + i * 0.3, 3.9 + i * 0.3);
        if (i === 2 && t > 6.4) { p = ease(7.1, 8.9); a = Math.min(ease(6.4, 6.8), 1 - ease(9, 9.4)); }
        cursors[i].style.transform = "translate(" + clamp(x + w * p - 6, 0, W - 100) + "px," + clamp(y + h * (0.45 + 0.18 * Math.sin(t * 5 + i)), 0, H - 40) + "px)";
        cursors[i].style.opacity = a;
      }
      const path = [[W * 0.9, H * 0.95, 3.6], [box[0][0] + box[0][2] * 0.6, box[0][1] + 14, visits[0]], [box[1][0] + box[1][2] * 0.5, box[1][1] + box[1][3] * 0.4, visits[1]],
        [box[2][0] + box[2][2] * 0.45, box[2][1] + box[2][3] * 0.45, visits[2]], [box[2][0] + box[2][2] * 0.45, box[2][1] + box[2][3] * 0.45, 8.9], [box[3][0] + box[3][2] * 0.5, box[3][1] + box[3][3] * 0.3, visits[3]]];
      let sx = path[0][0], sy = path[0][1];
      for (let i = 1; i < path.length; i++) { const e = ease(Math.max(path[i - 1][2], path[i][2] - 0.6), path[i][2]); sx = lerp(sx, path[i][0], e); sy = lerp(sy, path[i][1], e); }
      cursors[4].style.transform = "translate(" + clamp(sx, 0, W - 92) + "px," + clamp(sy, 0, H - 40) + "px)";
      cursors[4].style.opacity = ease(3.6, 4);
      slider.value = t;
      say(t <= 0 ? "Press play, or drag the timeline." : t < 3.6 ? "Four workers build at once. Each one owns a single file." : t < 6.4 ? "A skeptic goes through the pieces and tries to refute each one." :
        t < 9.3 ? "The table does not hold, so it is thrown out and built again." : "Nothing ships until the skeptic has run out of objections.");
    }
    const play = button("Play", () => { if (paused) { t = END; playing = false; } else { if (t >= END) t = 0; playing = !playing; } label(); wake(); });
    const label = () => { play.textContent = playing ? "Pause" : t >= END ? "Play again" : "Play"; };
    const slider = range("Timeline", END, 0, v => { t = v; playing = false; label(); wake(); }, 0.05);
    onTheme = null;
    loop(dt => {
      if (playing) { t = Math.min(END, t + dt); if (t >= END) { playing = false; label(); } }
      render();
      return playing;
    });
    if (!paused) { playing = true; label(); }
  }

  /* ---------- registry ---------- */

  const FLOW = "flowsentry/artifacts/metrics.json : coverage_reliability_curve";
  const STUDIES = {
    liquid: ["Liquid cursor reveal", "Every flow gets an answer. Wipe to see which answers were wrong.",
      "A small fluid simulation runs on a coarse grid and carries a mask, and the mask is cut out of the cover.", FLOW + ", threshold 0.00. Each tile stands for 3 flows, placed at random.", liquid],
    flythrough: ["3D page flythrough", "Follow one flow through the detector, from packets to an answer.",
      "Five HTML pages stacked in CSS perspective. The slider is the camera.", "442 to 10 features: the SECRYPT 2026 paper. The rest: flowsentry/artifacts/metrics.json.", flythrough],
    momentum: ["Object click momentum", "Throw the small attack classes around on top of the big one.",
      "Circle collisions, gravity and friction on a canvas. Disc area is proportional to the flow count.", "UDP class counts from the dataset's label distribution, the same table as on the research page.", momentum],
    particles: ["Particle disintegration", "One point per held-out flow. Let the model abstain and watch who leaves.",
      "6,570 points on springs, with targets read from rendered text.", FLOW + ".", particles],
    genie: ["Genie scroll", "The pages of this site, poured out of a point.",
      "Cards near the bottom edge are cut into strips, and each strip is squeezed by its own height.", "", genie],
    flip: ["3D product flip", "My design on one side, the baseline that beat it on the other.",
      "A CSS box with real thickness. Drag it, or press Flip.", "flowsentry/artifacts/hierarchy_benchmark.json, 6,570 held-out flows from the shipped sample. Cyan marks the better value.", flip],
    tunnel: ["Hyperspace tunnel", "Fly from one project to the next.",
      "Perspective projection on a canvas. The streaks get longer with your speed and stop when you do.", "", tunnel],
    clip: ["Clip-path reveal", "One homepage, photographed at three times of day.",
      "Three pictures and one CSS clip-path that opens from where you click.", "imammahdi.ca with the browser clock set to 3 December 2026. I build and run the site as a volunteer.", clip],
    carousel: ["Cylinder carousel", "The seven measured settings of the reject knob, on a drum.",
      "Seven cards at equal angles on a CSS 3D cylinder. It keeps its momentum, then snaps.", FLOW + ".", carousel],
    agents: ["Agentic build", "How I split work between agents, as a short cartoon.",
      "A scripted timeline. Every frame is computed from one number, so you can drag it backwards.", "The rules are on the method page. This is a drawing of them, with no model behind it.", agents]
  };

  const text = (id, t) => { document.getElementById(id).textContent = t; };

  function syncMotion() {
    motionButton.textContent = paused ? "Turn motion on" : "Turn motion off";
    if (wake) wake();
  }
  function mount(id, force) {
    if (!STUDIES[id]) id = "liquid";
    if (id === current && !force) return;
    for (const fn of cleanup.splice(0)) fn();
    stage.replaceChildren(); controls.replaceChildren();
    wake = onTheme = null; current = id;
    const [title, desc, how, source, start] = STUDIES[id];
    text("ix-title", title); text("ix-description", desc); text("ix-technique", how); text("ix-use", source);
    document.getElementById("ix-use").hidden = !source;
    links.forEach(a => {
      if (a.dataset.ix !== id) { a.removeAttribute("aria-current"); return; }
      a.setAttribute("aria-current", "true");
      const rail = a.closest("ol");
      if (rail.scrollWidth > rail.clientWidth) rail.scrollLeft = a.parentNode.offsetLeft - rail.offsetLeft - 20;
    });
    try { start(); } catch (e) {
      stage.replaceChildren(el("p", "ix-fallback", "This effect does not run in your browser. The others may."));
      console.error(e);
    }
    syncMotion();
  }

  motionButton.addEventListener("click", () => { paused = !paused; syncMotion(); });
  reducedMq.addEventListener("change", e => { paused = e.matches; syncMotion(); });
  darkMq.addEventListener("change", () => { readTheme(); if (onTheme) onTheme(); if (wake) wake(); });
  links.forEach(a => a.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    history.replaceState(null, "", a.hash);
    mount(a.dataset.ix);
  }));
  window.addEventListener("hashchange", () => mount(location.hash.slice(1)));
  mount(location.hash.slice(1));
})();
