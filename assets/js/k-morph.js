/*!
 * k-morph.js  ·  <k-morph> — a K mark built from pills that turns into creatures.
 * Vanilla Web Component · SVG · zero dependencies · ~22 KB gzipped
 *
 *   <script src="/assets/js/k-morph.js" defer></script>
 *   <k-morph aria-label="Krishna Revanth"></k-morph>
 *
 * Size it with CSS `height` (or --k-morph-size); width follows the K.
 * Colour follows CSS `color` (fill: "currentColor"), so it switches with your theme.
 *
 * Geometry: every pose is computed from one module — T (thickness), L (length), gap —
 * taken from the Figma K: T 20, L 80, gap 12, radius 5.
 * Motion: each piece springs from wherever it is (position AND velocity) to a moving
 * target (inertialization), so any change can interrupt any other without a jump.
 * Principles in code: anticipation (wind-up), arcs (curl), overlap (stagger),
 * follow-through (under-damped spring), squash & stretch (speed along the axis),
 * secondary action (head, tail, ears, wing tips lag the body).
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.customElements || customElements.get('k-morph')) return;

  /* Edit these defaults, or pass overrides with el.config = {...} / the config attribute. */
  const DEFAULT_CONFIG = /*@config*/{
    "module": {
      "T": 20,
      "L": 80,
      "gap": 12
    },
    "style": {
      "fill": "#61dfff",
      "texture": "solid",
      "textureColor": "#ffffff",
      "textureOpacity": 0.5,
      "textureScale": 1,
      "gradientTo": "#8a8a8a",
      "stroke": "currentColor",
      "strokeWidth": 3.25,
      "outlineOnly": false,
      "radius": 5.5,
      "merge": 2,
      "opacity": 1,
      "depthOpacity": 0.4
    },
    "pieces": {
      "k1": {
        "hidden": false
      }
    },
    "clones": [],
    "motion": {
      "response": 0.5,
      "bounce": 0.28,
      "anticipation": 0.3,
      "arc": 0.3,
      "stagger": 0.09,
      "ripple": true,
      "squash": 0.12,
      "speed": 1
    },
    "interaction": {
      "hover": "wave",
      "click": [
        "dog",
        "bird",
        "cat",
        "horse",
        "rabbit",
        "kangaroo",
        "elephant",
        "fish",
        "butterfly",
        "giraffe",
        "snake",
        "cheer"
      ],
      "order": "cycle",
      "leaveDelay": 0.14,
      "idle": 0
    },
    "creatures": {
      "roam": 4,
      "roundTrip": true,
      "tempo": 1.2
    },
    "guides": false,
    "guideColor": "#E8461C"
  }/*@end*/;

  /* ------------------------------------------------------------------ maths */
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, TAU = Math.PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const frac = x => x - Math.floor(x);
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0 || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
  const easeIO = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const easeSine = t => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
  const wrapAx = d => d - 180 * Math.round(d / 180);          // pills look the same every 180°
  const cosd = a => Math.cos(a * D2R), sind = a => Math.sin(a * D2R);

  // A piece is [x, y, angle°, length, thickness, scale] — centre, axis angle (SVG: clockwise), size, visibility.
  function fromEnd(px, py, a, l, t) { return [px + cosd(a) * l / 2, py + sind(a) * l / 2, a, l, t, 1]; }
  function endOf(px, py, a, d) { return [px + cosd(a) * d, py + sind(a) * d]; }
  function between(ax, ay, bx, by, t) { return [(ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax) * R2D, Math.hypot(bx - ax, by - ay), t, 1]; }
  // next pill of a limb starts T/2 behind the joint, so two pills overlap and read as one bent limb
  function joint(p, a, l, t, T) { return fromEnd(p[0] - cosd(a) * T / 2, p[1] - sind(a) * T / 2, a, l, t); }
  function rotateParts(parts, px, py, deg) {
    if (!deg) return parts;
    const c = cosd(deg), s = sind(deg);
    for (const id in parts) { const p = parts[id], dx = p[0] - px, dy = p[1] - py; p[0] = px + dx * c - dy * s; p[1] = py + dx * s + dy * c; p[2] += deg; }
    return parts;
  }
  // periodic Hermite through keyframes [[u, v], …, [1, v0]] — smooth like an animator's curve editor
  function keys(K, u) {
    u = frac(u); const n = K.length - 1; let i = 0;
    while (i < n - 1 && u > K[i + 1][0]) i++;
    const [u0, v0] = K[i], [u1, v1] = K[i + 1], h = u1 - u0;
    const pv = i > 0 ? K[i - 1] : [K[n - 1][0] - 1, K[n - 1][1]];
    const nx = i + 2 <= n ? K[i + 2] : [K[1][0] + 1, K[1][1]];
    const m0 = (v1 - pv[1]) / (u1 - pv[0]), m1 = (nx[1] - v0) / (nx[0] - u0);
    const s = (u - u0) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v0 + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * v1 + (s3 - s2) * h * m1;
  }

  /* --------------------------------------------------------------- geometry */
  function geo(m) {
    m = m || {};
    const T = Math.max(2, +m.T || 20), L = Math.max(T, +m.L || 80), g = +m.gap >= 0 ? +m.gap : 12;
    const W = T + g + L, H = 3 * L + 2 * g;
    return { T, L, g, W, H, cx: W / 2, cy: H / 2 };
  }

  // Orthographic placement: local frame (x forward, y down, ground at 0) → world.
  // yaw turns the rig about its vertical axis (a 3-D turn seen from the side), rot rolls it.
  function place(parts, X, Y, yaw, rot, T) {
    const cy = Math.cos(yaw || 0), sy = Math.abs(Math.sin(yaw || 0)), r = rot || 0, cr = cosd(r), sr = sind(r);
    const out = {};
    for (const id in parts) {
      const [x, y, a, l, t, s, d] = parts[id];
      const ca = cosd(a), dx = ca * cy, dy = sind(a);
      const a2 = a + wrapAx(Math.atan2(dy, dx) * R2D - a);
      const l2 = Math.max(l * Math.hypot(dx, dy), t * sy * Math.abs(ca));
      const lx = x * cy;
      out[id] = [X + lx * cr - y * sr, Y + lx * sr + y * cr, a2 + r, l2, t, s, (d || 0) * cy];   // depth flips as the rig turns
    }
    return out;
  }

  // Travel script shared by walkers: form → walk out → turn (yaw) → walk back → settle.
  function rampInt(tau, tw, r) {
    const F = u => r * (u * u * u - u * u * u * u / 2);
    if (tau <= 0) return 0;
    const total = tw - r;
    if (tau >= tw) return total;
    if (tau < r) return F(tau / r);
    if (tau > tw - r) return total - F((tw - tau) / r);
    return r / 2 + (tau - r);
  }
  function roam(t, G, C, v, o) {
    o = o || {};
    const cr = C.creatures || {}, D = Math.max(0, +cr.roam || 0) * G.W * (o.far || 1), inPlace = D < 1;
    const form = o.form != null ? o.form : 0.4, turn = o.turn != null ? o.turn : 0.6, settle = o.settle != null ? o.settle : 0.3;
    let tw, r;
    if (inPlace) { tw = o.inPlace || 2.4; r = 0.45; } else { r = Math.min(0.45, D / v); tw = D / v + r; }
    const legs = cr.roundTrip !== false && !inPlace ? 2 : 1;
    const total = form + tw * legs + (legs === 2 ? turn : 0) + settle;
    const amp = tau => smooth(0, r, tau) * smooth(0, r, tw - tau);
    let x = 0, yaw = 0, a = 0;
    const tt = t - form;
    if (tt <= 0) { /* forming */ }
    else if (tt < tw) { a = amp(tt); x = inPlace ? 0 : v * rampInt(tt, tw, r); }
    else if (legs === 2 && tt < tw + turn) { x = D; yaw = Math.PI * easeIO((tt - tw) / turn); }
    else if (legs === 2 && tt < 2 * tw + turn) { const tau = tt - tw - turn; a = amp(tau); x = D - v * rampInt(tau, tw, r); yaw = Math.PI; }
    else { x = legs === 2 || inPlace ? 0 : D; yaw = legs === 2 ? Math.PI : 0; }
    return { x, yaw, amp: a, total, D };
  }

  /* ----------------------------------------------------------------- poses */
  const POSES = {};
  // where each spare piece hides (and grows from) when a pose doesn't use it
  const PARENT = { x1: 'k3', x2: 'k5', x3: 'k3', x4: 'k3', x5: 'k5', x6: 'k5', x7: 'k2', x8: 'k4', x9: 'k1', x10: 'k2', x11: 'k4' };
  function definePose(name, def) {
    POSES[name] = Object.assign({ name, label: name, kind: 'loop', isStatic: false, duration: () => Infinity }, def);
    return POSES[name];
  }

  // K — straight from the Figma file: three stems, an arm on the middle stem, a 30° leg
  function kParts(G) {
    const { T, L, g } = G, bw = L * cosd(30) + T * sind(30), bh = L * sind(30) + T * cosd(30);
    return {
      k1: [T / 2, L / 2, 90, L, T, 1],
      k2: [T / 2, L + g + L / 2, 90, L, T, 1],
      k3: [T / 2, 2 * (L + g) + L / 2, 90, L, T, 1],
      k4: [T + g + L / 2, L + g + T / 2, 0, L, T, 1],
      k5: [T + g + bw / 2, 2 * (L + g) + bh / 2, 30, L, T, 1]   // leg's box starts at (T+g, 2(L+g))
    };
  }
  definePose('k', { label: 'K', kind: 'rest', isStatic: true, eval: (t, G) => kParts(G) });

  // Human — four limbs on the diagonals, inner ends a joint-gap (g/4) apart, head between the arms
  function human(G) {
    const { T, L, g } = G, j = g / 4, d = T / 2 + j / Math.SQRT2, a = (d + L / 2) / Math.SQRT2;
    return { d, a, cx: G.cx, cy: G.cy };
  }
  function humanParts(G) {
    const { T, L } = G, { a, cx, cy } = human(G);
    return {
      k1: [cx, cy - a - T / 2, 90, T, T, 1],   // top stem → head
      k2: [cx - a, cy - a, 45, L, T, 1],       // middle stem → left arm
      k3: [cx - a, cy + a, 135, L, T, 1],      // bottom stem → left leg
      k4: [cx + a, cy - a, -45, L, T, 1],      // arm → right arm
      k5: [cx + a, cy + a, 45, L, T, 1]        // leg → right leg
    };
  }
  definePose('human', { label: 'Human', kind: 'loop', isStatic: true, eval: (t, G) => humanParts(G) });

  // Wave — the arm splits at the elbow into two pills of (L+T)/2 that overlap by T: straight, they are exactly the old arm
  definePose('wave', {
    label: 'Human · wave', kind: 'loop',
    eval(t, G) {
      const { T, L } = G, H = human(G), p = humanParts(G);
      const env = smooth(0.22, 0.85, t), ph = TAU * 1.7 * t;
      const half = (L + T) / 2;
      const eu = 45 + env * (8 + 4 * Math.sin(ph - 0.9));          // upper arm lifts, sways a beat behind
      const ef = eu + env * (4 + 23 * Math.sin(ph));                // forearm waves about the elbow
      const sh = [H.cx + H.d * Math.SQRT1_2, H.cy - H.d * Math.SQRT1_2];
      p.k4 = fromEnd(sh[0], sh[1], -eu, half, T);
      p.x1 = joint(endOf(sh[0], sh[1], -eu, half - T / 2), -ef, half, T, T);
      p.k1[0] += env * 1.5 * Math.sin(ph - 1.6);
      p.k1[2] += env * 5 * Math.sin(ph - 1.6);                       // head tilts after the hand
      return rotateParts(p, H.cx, H.cy + H.a + L * 0.4, env * 1.4 * Math.sin(ph - 2.3));
    }
  });

  // Cheer — three jumping jacks: arms swing up and legs open at the top of each hop
  definePose('cheer', {
    label: 'Human · cheer', kind: 'sequence',
    duration: () => 0.4 + 3 * 0.62 + 0.55,
    eval(t, G) {
      const { T, L } = G, H = human(G), P = 0.62, tau = t - 0.4;
      let s = 0, hop = 0, lag = 0;
      if (tau > 0 && tau < 3 * P) { const u = frac(tau / P); s = Math.pow(Math.sin(Math.PI * u), 2); hop = -0.3 * L * 4 * u * (1 - u); lag = 0.05 * L * Math.sin(TAU * u - 0.7); }
      else if (tau >= 3 * P) s = smooth(0, 0.25, tau - 3 * P) * 0.85;
      const eA = lerp(24, 62, s), eL = lerp(62, 34, s), cx = H.cx, cy = H.cy + hop, d = H.d, m = d + L / 2;
      const limb = ang => [cx + cosd(ang) * m, cy + sind(ang) * m, ang, L, T, 1];
      return {
        k1: [cx, cy - H.a - T / 2 - 0.3 * T * s + lag, 90, T, T, 1],   // head rises clear of the raised arms
        k2: limb(180 + eA), k4: limb(-eA), k3: limb(180 - eL), k5: limb(eL)
      };
    }
  });

  // Gait: one foot's path relative to its hip. Stance: planted (moves back at exactly body speed, so it
  // never slides); swing: returns on a Hermite curve that matches ground speed at lift-off and
  // touch-down (a hint of reach before planting), lifting on sin². Returns [foot offset, -, foot lift].
  function gaitLeg(phi, S, legL, beta, lift) {
    phi = frac(phi);
    if (phi < beta) { const u = phi / beta; return [S * (0.5 - u), 0, 0]; }
    const u = (phi - beta) / (1 - beta), k = (1 - beta) / beta, u2 = u * u, u3 = u2 * u;
    const f = -S / 2 + S * ((3 * u2 - 2 * u3) - k * (2 * u3 - 3 * u2 + u)), sn = Math.sin(Math.PI * u);
    return [f, 0, lift * sn * sn];
  }
  // Two-bone IK: hip P, foot F, bone lengths a, b. bend +1 puts the joint forward (a front knee/wrist),
  // -1 backward (a hind hock). The two pills overlap round the joint so the limb reads as one bent leg.
  function limb2(P, F, a, b, ta, tb, bend) {
    let dx = F[0] - P[0], dy = F[1] - P[1], d = Math.hypot(dx, dy) || 1e-6;
    const mx = (a + b) * 0.998;
    if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; }
    const ang = Math.atan2(dy, dx), A = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), ka = ang - bend * A;
    const K = [P[0] + a * Math.cos(ka), P[1] + a * Math.sin(ka)], E = [P[0] + dx, P[1] + dy];
    const u = [Math.cos(ka), Math.sin(ka)], v = [(E[0] - K[0]) / b, (E[1] - K[1]) / b], j = Math.min(ta, tb) / 2;
    return [between(P[0], P[1], K[0] + u[0] * j, K[1] + u[1] * j, ta), between(K[0] - v[0] * j, K[1] - v[1] * j, E[0], E[1], tb)];
  }
  // Four legs, lateral-sequence walk by default (left hind, left fore, right hind, right fore a quarter
  // cycle apart — how dogs, cats and elephants walk). Near legs (L) in front, far legs (R) drawn behind
  // and faded. Body height per girdle sinks a little when its legs are off the ground; pitch follows.
  const LEG_IDS = { LH: ['k3', 'x1'], LF: ['k5', 'x2'], RH: ['x3', 'x4'], RF: ['x5', 'x6'] };
  const WALK = { LH: 0, LF: 0.25, RH: 0.5, RF: 0.75 };
  function quad(t, G, C, sp) {
    const T = G.T, v = sp.stride * sp.freq / sp.beta;      // stance sweeps one stride in beta of a cycle → no foot slide
    const R = roam(t, G, C, v, sp.roam), ph = sp.freq * t, amp = R.amp, S = sp.stride * amp, lift = sp.lift * amp;
    const off = sp.off || WALK, reach = sp.a + sp.b;
    const leg = phase => {
      const phi = frac(phase), [f, , lf] = gaitLeg(phi, S, reach, sp.beta, lift);
      const e = phi < sp.beta && S > 1e-6 ? Math.pow(Math.cos(Math.PI * f / S), 2) : 0;
      return { f, lf, e: lerp(1, e, amp) };
    };
    const Lg = {}; for (const k in off) Lg[k] = leg(ph + off[k]);
    let dh = sp.bob * (1 - Math.max(Lg.LH.e, Lg.RH.e)), df = sp.bob * (1 - Math.max(Lg.LF.e, Lg.RF.e));
    const dfl = sp.bob * (1 - Math.max(leg(ph + off.LF - 0.08).e, leg(ph + off.RF - 0.08).e));
    if (sp.rock) { const r = sp.rock(ph); dh = r[0] * amp; df = r[1] * amp; }
    const hy = -(sp.hh - dh), fy = -(sp.hf - df), span = sp.foreX - sp.hindX;
    const c = { t, ph, amp, yaw: R.yaw, pitch: Math.atan2(fy - hy, span) * R2D, headBob: (dfl - df) * 1.6 };
    c.top = x => hy + (fy - hy) * (x - sp.hindX) / span;   // the line the legs hang from
    c.bodyY = x => c.top(x) - sp.up;                         // centre line of the body bars
    const p = {}, ids = sp.ids || LEG_IDS;
    for (const k in off) {
      const hind = k[1] === 'H', far = k[0] === 'R', x = hind ? sp.hindX : sp.foreX, P = [x, c.top(x)];
      const [u, l] = limb2(P, [x + Lg[k].f, -Lg[k].lf], sp.a, sp.b, sp.ta, sp.tb, hind ? -1 : 1);
      u[6] = l[6] = far ? 1 : -1;
      p[ids[k][0]] = u; p[ids[k][1]] = l;
    }
    sp.build(p, c, G);
    return place(p, sp.homeX + R.x, G.H, R.yaw, 0, T);
  }
  const SPECS = new Map();
  function quadPose(name, label, specFn) {
    const spec = G => { const k = name + G.T + ',' + G.L + ',' + G.g; if (!SPECS.has(k)) SPECS.set(k, specFn(G)); return SPECS.get(k); };
    definePose(name, {
      label, kind: 'sequence',
      duration: (G, C) => { const sp = spec(G); return roam(0, G, C, sp.stride * sp.freq / sp.beta, sp.roam).total; },
      eval: (t, G, C) => quad(t, G, C, spec(G))
    });
  }

  // Dog — the Figma dog (two bars, square head; rear leg from the rear bar's midpoint, front leg flush
  // with the shoulder), now with jointed legs, the far pair, a floppy ear and a wagging tail.
  quadPose('dog', 'Dog · walk', G => {
    const { T, L, g } = G, o = (2 * L + 2 * g + T) / 2, a = 0.52 * L, b = 0.52 * L;
    const xr = L / 2 - o, xf = L + g + L / 2 - o, xh = 2 * L + 2 * g + T / 2 - o;
    return {
      a, b, ta: 0.9 * T, tb: 0.72 * T, hh: 0.965 * (a + b), hf: 0.965 * (a + b), up: g + T / 2,
      hindX: L / 2 + T / 2 - o, foreX: 2 * L + g - T / 2 - o, homeX: o,
      stride: 0.52 * L, beta: 0.62, freq: 1.35, lift: 0.2 * L, bob: 0.03 * L,
      build(p, c) {
        p.k2 = [xr, c.bodyY(xr), c.pitch, L, T, 1];
        p.k1 = [xf, c.bodyY(xf), c.pitch, L, T, 1];
        const hy = c.bodyY(xh) + c.headBob;
        p.k4 = [xh, hy, c.pitch * 0.5, T, T, 1];
        p.x8 = fromEnd(xh - 0.35 * T, hy - 0.3 * T, 128 + 14 * Math.sin(TAU * c.ph * 2 - 1.3) * c.amp, 0.75 * T, 0.42 * T);  // ear swings after the head
        const bx = xr - L / 2 + 0.35 * T, by = c.bodyY(bx) - 0.15 * T;
        p.x7 = fromEnd(bx, by, -148 + c.pitch + (8 + 10 * c.amp) * Math.sin(TAU * 2.6 * c.t), 0.42 * L, 0.5 * T);   // tail wags
      }
    };
  });

  // Cat — lower, softer prowl: a crouched stance (more knee bend), smaller lift, question-mark tail
  // whose tip lags its base, a pointed ear.
  quadPose('cat', 'Cat · prowl', G => {
    const { T, L, g } = G, o = (2 * L + 2 * g + T) / 2, a = 0.5 * L, b = 0.5 * L;
    const xr = L / 2 - o, xf = L + g + L / 2 - o, xh = 2 * L + 2 * g + T / 2 - o;
    return {
      a, b, ta: 0.8 * T, tb: 0.62 * T, hh: 0.87 * (a + b), hf: 0.93 * (a + b), up: g + T / 2,
      hindX: L / 2 + T / 2 - o, foreX: 2 * L + g - T / 2 - o, homeX: o,
      stride: 0.5 * L, beta: 0.66, freq: 1.0, lift: 0.15 * L, bob: 0.02 * L, roam: { far: 0.85 },
      build(p, c) {
        p.k2 = [xr, c.bodyY(xr), c.pitch, L, T, 1];
        p.k1 = [xf, c.bodyY(xf), c.pitch, L, T, 1];
        const hy = c.bodyY(xh) - 0.3 * T + c.headBob * 0.7;
        p.k4 = [xh, hy, c.pitch * 0.3, T, T, 1];
        p.x9 = fromEnd(xh + 0.05 * T, hy - 0.3 * T, -62 + c.pitch * 0.3, 0.95 * T, 0.42 * T);
        const bx = xr - L / 2 + T / 2, by = c.bodyY(bx), w = TAU * 0.7 * c.t;
        const a1 = -118 + c.pitch + 7 * Math.sin(w), l1 = 0.55 * L;
        p.x7 = fromEnd(bx, by, a1, l1, 0.8 * T);
        p.x8 = joint(endOf(bx, by, a1, l1 - 0.4 * T), a1 + 50 + 18 * Math.sin(w - 1.2), 0.42 * L, 0.7 * T, 0.8 * T);
      }
    };
  });

  // Giraffe — paces (both legs on one side move together, as giraffes do), long thin legs, back sloping
  // down to the tail, neck bobbing twice per stride with the head counter-rotating to stay level.
  quadPose('giraffe', 'Giraffe · stroll', G => {
    const { T, L, g } = G, bl = 0.7 * L, o = (2 * bl + g) / 2, a = 0.64 * L, b = 0.64 * L;
    const xr = bl / 2 - o, xf = bl + g + bl / 2 - o, reach = a + b;
    return {
      a, b, ta: 0.62 * T, tb: 0.5 * T, hh: 0.95 * reach, hf: 0.95 * reach + 0.08 * L, up: g + T / 2,
      hindX: xr - 0.1 * bl, foreX: xf + 0.15 * bl, homeX: o, roam: { turn: 0.75 },
      off: { LH: 0, LF: 0.05, RH: 0.5, RF: 0.55 },
      stride: 0.55 * reach, beta: 0.64, freq: 0.8, lift: 0.13 * reach, bob: 0.025 * L,
      build(p, c) {
        p.k2 = [xr, c.bodyY(xr), c.pitch, bl, T, 1];
        p.k1 = [xf, c.bodyY(xf), c.pitch, bl, T, 1];
        const nx = xf + bl / 2 - T / 2, ny = c.bodyY(nx), bob = 4 * Math.sin(TAU * 2 * c.ph) * c.amp;
        const an = -66 + c.pitch + bob, ln = 1.05 * L;
        p.x7 = fromEnd(nx, ny, an, ln, T);
        const top = endOf(nx, ny, an, ln - T / 2), ah = 22 - 0.7 * bob;
        p.k4 = joint(top, ah, 1.6 * T, T, T);
        p.x8 = [top[0] - 0.05 * T, top[1] - 0.72 * T, 90, 0.75 * T, 0.42 * T, 1];
        const bx = xr - bl / 2 + T / 2;
        p.x9 = fromEnd(bx, c.bodyY(bx), 112 + 7 * Math.sin(TAU * 0.9 * c.t), 0.45 * L, 0.5 * T);
      }
    };
  });

  // Horse — transverse gallop: hinds land just apart, then fores; short stance (34%) with a moment of
  // flight; body rocks (haunches down as the hinds load, shoulders down as the fores load); legs tuck
  // hard in swing; neck and head pump against the body; tail streams behind.
  quadPose('horse', 'Horse · gallop', G => {
    const { T, L } = G, a = 0.56 * L, b = 0.56 * L, bl = 0.85 * L, tb = 1.25 * T;
    return {
      a, b, ta: 0.75 * T, tb: 0.55 * T, hh: 0.93 * (a + b), hf: 0.95 * (a + b), up: tb / 2 - 0.25 * T,
      hindX: -0.55 * L, foreX: 0.5 * L, homeX: 0.8 * L, roam: { far: 1.4, turn: 0.7 },
      off: { LH: 0, RH: 0.12, LF: 0.52, RF: 0.64 },
      stride: 0.55 * L, beta: 0.34, freq: 1.5, lift: 0.3 * (a + b), bob: 0,
      rock: ph => [0.07 * L * Math.cos(TAU * (ph - 0.12)), 0.07 * L * Math.cos(TAU * (ph - 0.62))],
      build(p, c) {
        p.k2 = [-0.3 * L, c.bodyY(-0.3 * L), c.pitch, bl, tb, 1];
        p.k1 = [0.3 * L, c.bodyY(0.3 * L), c.pitch, bl, tb, 1];
        const pump = 7 * Math.sin(TAU * c.ph + 0.9) * c.amp;
        const nb = [0.62 * L, c.bodyY(0.62 * L) - 0.25 * T], an = -52 + c.pitch + pump, ln = 0.72 * L;
        p.x7 = fromEnd(nb[0], nb[1], an, ln, 1.05 * T);
        const top = endOf(nb[0], nb[1], an, ln - 0.5 * T), ah = 50 - 0.8 * pump + c.pitch * 0.3;
        p.k4 = joint(top, ah, 0.55 * L, 0.85 * T, T);
        p.x8 = fromEnd(top[0] - 0.1 * T, top[1] - 0.3 * T, -78 + ah * 0.2, 0.32 * L, 0.36 * T);
        const tb0 = [-0.68 * L, c.bodyY(-0.68 * L) - 0.3 * T], ta = 148 - 18 * c.amp + 6 * Math.sin(TAU * c.ph - 0.6) * c.amp;
        p.x9 = fromEnd(tb0[0], tb0[1], ta, 0.4 * L, 0.55 * T);
        p.x10 = joint(endOf(tb0[0], tb0[1], ta, 0.4 * L - 0.25 * T), ta + 10 + 12 * Math.sin(TAU * c.ph - 1.6) * c.amp, 0.4 * L, 0.42 * T, 0.5 * T);
      }
    };
  });

  // Elephant — slow lateral walk on columnar legs (barely bent), a big body, a forward-tilted head with
  // an ear that flaps lazily, a tusk, and a three-part trunk that swings like a chained pendulum
  // (each part lags the one above it) with the tip curling forward.
  quadPose('elephant', 'Elephant · walk', G => {
    const { T, L } = G, a = 0.4 * L, b = 0.4 * L, bt = 2.3 * T, bl = 1.4 * L;
    return {
      a, b, ta: 1.1 * T, tb: T, hh: 0.975 * (a + b), hf: 0.975 * (a + b), up: bt / 2 - 0.35 * T,
      hindX: -0.45 * L, foreX: 0.38 * L, homeX: 0.8 * L, roam: { turn: 0.85, far: 0.6 },
      stride: 0.5 * L, beta: 0.7, freq: 0.85, lift: 0.1 * L, bob: 0.015 * L,
      build(p, c) {
        const by = c.bodyY(0);
        p.k2 = [0, by, c.pitch, bl, bt, 1];
        const nod = 3 * Math.sin(TAU * 2 * c.ph - 0.8) * c.amp, ha = 68 + c.pitch + nod, hl = 0.56 * L;
        const hc = [0.7 * L, c.bodyY(0.7 * L) - 0.2 * T];
        p.k1 = [hc[0], hc[1], ha, hl, 1.75 * T, 1];
        p.x7 = [0.5 * L, by + 0.45 * T, 97 + 6 * Math.sin(TAU * 0.45 * c.t), 0.62 * L, 1.15 * T, 1];        // ear hangs over the shoulder
        const tb0 = [hc[0] + cosd(ha) * (hl / 2 - 0.45 * T) + 0.15 * T, hc[1] + sind(ha) * (hl / 2 - 0.45 * T)];
        const w = TAU * c.ph, sw = (3 + 8 * c.amp) * Math.sin(w), sw2 = (4 + 10 * c.amp) * Math.sin(w - 0.9);
        const a1 = 86 + sw + nod, a2 = a1 + 4 + sw2, a3 = a2 - 26 + 7 * Math.sin(w - 1.8), l1 = 0.42 * L, l2 = 0.4 * L;
        p.k4 = fromEnd(tb0[0], tb0[1], a1, l1, T);
        const e1 = endOf(tb0[0], tb0[1], a1, l1 - 0.45 * T);
        p.x8 = joint(e1, a2, l2, 0.8 * T, 0.9 * T);
        const e2 = endOf(e1[0] - cosd(a2) * 0.45 * T, e1[1] - sind(a2) * 0.45 * T, a2, l2 - 0.4 * T);
        p.x9 = joint(e2, a3, 0.34 * L, 0.6 * T, 0.8 * T);
        p.x10 = fromEnd(tb0[0] - 0.1 * T, tb0[1] + 0.3 * T, 24, 0.36 * L, 0.34 * T);                            // tusk
        p.x11 = fromEnd(-bl / 2 + 0.3 * T, by - 0.5 * T, 106 + 6 * Math.sin(TAU * 0.8 * c.t), 0.4 * L, 0.28 * T);  // tail
      }
    };
  });

  // Rabbit — keyframed hop cycle (u = 0 at touch-down). The hind foot stays planted while on the
  // ground, so the body is carried by the leg; in the air the hip follows a parabola.
  const HOP = {
    hind: [[0, 30], [0.18, 14], [0.40, 95], [0.60, 140], [0.86, 60], [1, 30]],
    pitch: [[0, 8], [0.18, -4], [0.40, -22], [0.70, -2], [1, 8]],
    front: [[0, 72], [0.18, 92], [0.40, 120], [0.62, 62], [0.88, 66], [1, 72]],
    ear: [[0, -6], [0.18, 8], [0.40, 16], [0.70, 0], [0.90, -10], [1, -6]]
  };
  function rabbitPlan(G, C) {
    const { L } = G, Lh = 0.6 * L, P = 0.6, cT = Lh * (cosd(30) - cosd(95));
    const cr = C.creatures || {}, D = Math.max(0, +cr.roam || 0) * G.W, inPlace = D < 1;
    const n = inPlace ? 3 : Math.max(1, Math.round(D / (cT + 0.55 * L)));
    const step = inPlace ? 0 : Math.max(D / n, cT + 0.12 * L);
    const legs = cr.roundTrip !== false && !inPlace ? 2 : 1, form = 0.4, turn = 0.55, settle = 0.3, hopT = n * P;
    return { Lh, P, n, step, Dreal: step * n, form, turn, settle, legs, inPlace, hopT, total: form + legs * hopT + (legs === 2 ? turn : 0) + settle };
  }
  function hopState(uu, toe0, R, G) {
    const { Lh, step } = R, T = G.T, Hh = 0.42 * G.L, c1 = 0.40, pinned = !R.inPlace;
    const a = keys(HOP.hind, uu), yG = ang => -T / 2 - Lh * sind(ang), base = -Lh * cosd(14);
    let F, Y;
    if (uu <= c1) { F = pinned ? toe0 - Lh * cosd(a) : base; Y = yG(a); }
    else if (uu < 1) {
      const v = (uu - c1) / (1 - c1);
      F = pinned ? lerp(toe0 - Lh * cosd(95), toe0 + step - Lh * cosd(30), v) : base;
      Y = lerp(yG(95), yG(30), v) - Hh * 4 * v * (1 - v);
    } else { F = pinned ? toe0 + step - Lh * cosd(a) : base; Y = yG(a); }
    return { F, Y, a, pitch: keys(HOP.pitch, uu), front: keys(HOP.front, uu), ear: keys(HOP.ear, uu) };
  }
  definePose('rabbit', {
    label: 'Rabbit · hop', kind: 'sequence', duration: (G, C) => rabbitPlan(G, C).total,
    eval(t, G, C) {
      const { T, L } = G, R = rabbitPlan(G, C), tt = t - R.form;
      let phase = 0.18, toe = 0, back = 0, yaw = 0;
      if (tt > 0) {
        if (tt < R.hopT) { const h = tt / R.P, i = Math.floor(h); phase = 0.18 + h - i; toe = i * R.step; }
        else if (R.legs === 2 && tt < R.hopT + R.turn) { toe = R.n * R.step; yaw = Math.PI * easeIO((tt - R.hopT) / R.turn); }
        else if (R.legs === 2 && tt < 2 * R.hopT + R.turn) { const h = (tt - R.hopT - R.turn) / R.P, i = Math.floor(h); phase = 0.18 + h - i; toe = i * R.step; back = 1; yaw = Math.PI; }
        else { toe = R.n * R.step; back = R.legs === 2 ? 1 : 0; yaw = R.legs === 2 ? Math.PI : 0; }
      }
      const s = hopState(phase, toe, R, G), prog = R.inPlace ? 0 : s.F + R.Lh * cosd(14);
      const X = 0.2 * L + (back ? R.Dreal - prog : prog);
      const g = G.g, ab = -12 + s.pitch, db = [cosd(ab), sind(ab)], up = [sind(ab), -cosd(ab)];
      const at = (o, f, u) => [o[0] + db[0] * f + up[0] * u, o[1] + db[1] * f + up[1] * u];
      const hip = [0, s.Y], bc = at(hip, L / 2 - T / 2, T + g / 2), p = {};
      p.k2 = [bc[0], bc[1], ab, L, T, 1];                                  // body floats a half-gap above the hind foot
      p.k3 = fromEnd(hip[0], hip[1], s.a, R.Lh, T);                       // hind foot, planted while on the ground
      const ch = at(bc, L / 2 - 0.9 * T, -(T + g / 2));
      const lf = clamp((-T / 2 - ch[1]) / Math.max(0.2, sind(s.front)), 0.25 * L, 0.45 * L);
      p.k5 = fromEnd(ch[0], ch[1], s.front, lf, T);                       // front leg reaches the ground when low
      const ah = ab * 0.4, uh = [sind(ah), -cosd(ah)], hc = at(bc, L / 2 - 0.3 * T, T + 0.15 * g);
      p.k4 = [hc[0], hc[1], ah, T, T, 1];                                   // head
      const eb = [hc[0] + uh[0] * (T / 2 - 2), hc[1] + uh[1] * (T / 2 - 2)];
      p.k1 = fromEnd(eb[0] + 0.15 * T, eb[1], -92 - s.ear + ab * 0.4, 0.6 * L, 0.85 * T);    // ears trail the body (follow-through)
      p.x1 = fromEnd(eb[0] - 0.2 * T, eb[1], -106 - s.ear * 1.3 + ab * 0.4, 0.55 * L, 0.85 * T);
      const tl = at(bc, -(L / 2 - 0.05 * T), 0.3 * T);
      p.x2 = [tl[0], tl[1], ab, 0.7 * T, 0.7 * T, 1];
      return place(p, X, G.H, yaw, 0, T);
    }
  });

  // Bird — front view. Two-pill wings; outer pill lags the inner by ~55° (whip), downstroke takes 42% of the beat,
  // body rises on the downstroke, banks into the turn while flying a loop out and back.
  function birdPlan(G, C) {
    const cr = C.creatures || {}, D = Math.max(0, +cr.roam || 0) * G.W, rt = cr.roundTrip !== false;
    const form = 0.45, fly = D < 1 ? 2.4 : 1.5 + D / 95, settle = 0.4;
    return { D, rt, form, fly, settle, total: form + fly + settle };
  }
  definePose('bird', {
    label: 'Bird · fly', kind: 'sequence', duration: (G, C) => birdPlan(G, C).total,
    eval(t, G, C) {
      const { T, L, g } = G, B = birdPlan(G, C), w = frac(2.3 * t);
      const ww = w < 0.42 ? 0.5 * w / 0.42 : 0.5 + 0.5 * (w - 0.42) / 0.58;
      const th1 = 12 + 36 * Math.cos(TAU * ww), tho = 10 + 44 * Math.cos(TAU * ww - 0.95);
      const bob = -0.07 * L * Math.sin(TAU * ww);
      const tau = clamp((t - B.form) / B.fly, 0, 1), s = easeSine(tau), ds = (Math.PI / 2) * Math.sin(Math.PI * tau) / B.fly;
      let px = 0, py = 0, vx = 0;
      if (B.D >= 1) {
        if (B.rt) { px = B.D * Math.pow(Math.sin(Math.PI * s), 2); py = -0.28 * G.H * Math.sin(TAU * s); vx = B.D * Math.PI * Math.sin(TAU * s) * ds; }
        else { px = B.D * s; py = -0.22 * G.H * Math.sin(Math.PI * s); vx = B.D * ds; }
      } else py = -0.12 * G.H * Math.sin(Math.PI * s);
      const bank = clamp(0.065 * vx, -24, 24), half = (L + T) / 2, shx = T / 2 + g / 2, shy = -0.15 * L, p = {};
      p.x2 = [0, 0, 90, 0.5 * L, T, 1];
      p.k1 = [0, -0.25 * L - g / 2 - T / 2 - 0.03 * L * Math.sin(TAU * ww - 0.6), 90, T, T, 1];
      p.k4 = fromEnd(shx, shy, -th1, half, T);
      p.k5 = joint(endOf(shx, shy, -th1, half - T / 2), -tho, half, T, T);
      p.k2 = fromEnd(-shx, shy, 180 + th1, half, T);
      p.k3 = joint(endOf(-shx, shy, 180 + th1, half - T / 2), 180 + tho, half, T, T);
      return place(p, G.cx + px, G.cy + py + bob, 0, bank, T);
    }
  });

  // Fish — a chain whose joint angles carry a travelling wave toward the tail (amplitude grows along the body)
  definePose('fish', {
    label: 'Fish · swim', kind: 'sequence',
    duration: (G, C) => roam(0, G, C, 1.35 * G.L, { form: 0.4, turn: 0.75, inPlace: 2.6, settle: 0.35 }).total,
    eval(t, G, C) {
      const { T, L } = G, R = roam(t, G, C, 1.35 * L, { form: 0.4, turn: 0.75, inPlace: 2.6, settle: 0.35 });
      const act = 0.35 + 0.65 * R.amp, w = TAU * 1.6 * t, k = 0.95;
      const drift = -0.09 * L * Math.sin(TAU * 0.5 * t) * R.amp, pitch = -6 * Math.cos(TAU * 0.5 * t) * R.amp;
      // thickness tapers head → body → stalk, so the silhouette reads as a fish, not a stick
      const lh = 0.42 * L, th = 1.45 * T, lb = 0.72 * L, tb = 2.1 * T, ls = 0.42 * L, ts = 0.85 * T, lf = 0.5 * L, ov = 0.4 * T;
      const a0 = pitch + 2 * act * Math.sin(w), a1 = a0 + 4 * act * Math.sin(w - k), a2 = a1 + 8 * act * Math.sin(w - 2 * k), a3 = a2 + 13 * act * Math.sin(w - 3 * k);
      const back = (q, a, d) => [q[0] - cosd(a) * d, q[1] - sind(a) * d];
      const HF = [0.7 * L, 0], p = {};
      const c0 = back(HF, a0, lh / 2); p.k4 = [c0[0], c0[1], a0, lh, th, 1];
      const J1 = back(HF, a0, lh - ov), c1 = back(J1, a1, lb / 2 - ov); p.k1 = [c1[0], c1[1], a1, lb, tb, 1];
      const J2 = back(J1, a1, lb - 2 * ov), c2 = back(J2, a2, ls / 2 - ov); p.k2 = [c2[0], c2[1], a2, ls, ts, 1];
      const J3 = back(J2, a2, ls - 1.5 * ov);
      p.k3 = fromEnd(J3[0], J3[1], a3 + 218, lf, T);
      p.k5 = fromEnd(J3[0], J3[1], a3 + 142, lf, T);
      p.x1 = fromEnd(c1[0] + sind(a1) * (tb / 2 - 3), c1[1] - cosd(a1) * (tb / 2 - 3), a1 + 222, 0.3 * L, 0.75 * T);
      const pb = back(c1, a1, -0.12 * lb);
      p.x2 = fromEnd(pb[0] - sind(a1) * (tb / 2 - 4), pb[1] + cosd(a1) * (tb / 2 - 4), a1 + 142 + 14 * Math.sin(2 * w), 0.24 * L, 0.7 * T);
      return place(p, 1.05 * L + R.x, G.cy + drift, R.yaw, 0, T);
    }
  });

  // Snake — top view. The body follows the head along one path, which is how a snake really moves (each
  // point passes where the head has been). It starts coiled on an Archimedean spiral sized to its own
  // length, slithers out along sine curves, U-turns and comes back, flicking a forked tongue.
  const SNAKE_BODY = [['k1', 0.5, 0.9], ['k2', 0.5, 0.88], ['k3', 0.49, 0.85], ['k5', 0.48, 0.82], ['x1', 0.47, 0.78], ['x2', 0.46, 0.73],
    ['x3', 0.45, 0.67], ['x4', 0.43, 0.6], ['x5', 0.41, 0.52], ['x6', 0.39, 0.44], ['x7', 0.36, 0.36], ['x8', 0.33, 0.28]];
  function snakeLength(G) {
    const { T, L } = G; let s = 1.5 * T, prev = 1.18 * T;
    for (const [, l, th] of SNAKE_BODY) { s += l * L - Math.min(prev, th * T) / 2; prev = th * T; }
    return s;
  }
  const PATHS = new Map();
  function snakePath(G, C) {
    const cr = C.creatures || {}, D = Math.max(0, +cr.roam || 0) * G.W * 1.15, rt = cr.roundTrip !== false && D >= 1;
    const key = [G.T, G.L, G.g, D, rt].join();
    if (PATHS.has(key)) return PATHS.get(key);
    const { T, L } = G, Lb = snakeLength(G), rIn = 0.2 * L, b = 1.1 * 0.9 * T / TAU;
    const rOut = Math.max(0.5 * L, Math.sqrt(2 * b * (Lb + 0.3 * L) + rIn * rIn));
    const C0 = [G.cx, G.H - 0.45 * T - rOut], H0 = [C0[0], C0[1] + rOut], coil = [];
    for (let ph = Math.PI / 2; ; ph += 0.015) { const r = rOut - (ph - Math.PI / 2) * b; if (r < rIn) break; coil.push([C0[0] + r * Math.cos(ph), C0[1] + r * Math.sin(ph)]); }
    const base = [], ds = 2, R = 0.55 * L;
    const lane = (x0, y0, dir, len) => { for (let s = 0; s <= len; s += ds) base.push([x0 + dir * s, y0, dir, 0]); };
    if (D >= 1) {
      lane(H0[0], H0[1], 1, D);
      if (rt) {
        const cx = H0[0] + D, cy = H0[1] - R;
        for (let a = Math.PI / 2; a > -Math.PI / 2; a -= ds / R) base.push([cx + R * Math.cos(a), cy + R * Math.sin(a), Math.sin(a), -Math.cos(a)]);
        lane(H0[0] + D, H0[1] - 2 * R, -1, D);
      }
    } else lane(H0[0], H0[1], 1, 1.4 * L);
    const n = base.length, A = 0.2 * L, lam = 2.2 * L, fwd = [];
    for (let i = 0; i < n; i++) {
      const [x, y, tx, ty] = base[i], s = i * ds, amp = A * smooth(0, 0.7 * L, s) * smooth(0, 0.6 * L, (n - 1 - i) * ds);
      const o = amp * Math.sin(TAU * s / lam);
      fwd.push([x - ty * o, y + tx * o]);
    }
    const pts = coil.slice(1).reverse().concat(fwd), cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const s0 = cum[coil.length - 1], out = { pts, cum, s0, Ltot: cum[cum.length - 1] - s0 };
    PATHS.set(key, out);
    return out;
  }
  function pathAt(P, s) {
    const { pts, cum } = P, q = s + P.s0, last = pts.length - 1;
    if (q <= 0) { const d = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) || 1; return [pts[0][0] + (pts[1][0] - pts[0][0]) / d * q, pts[0][1] + (pts[1][1] - pts[0][1]) / d * q]; }
    if (q >= cum[last]) { const d = Math.hypot(pts[last][0] - pts[last - 1][0], pts[last][1] - pts[last - 1][1]) || 1, e = q - cum[last]; return [pts[last][0] + (pts[last][0] - pts[last - 1][0]) / d * e, pts[last][1] + (pts[last][1] - pts[last - 1][1]) / d * e]; }
    let lo = 0, hi = last;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= q) lo = m; else hi = m; }
    const f = (q - cum[lo]) / (cum[hi] - cum[lo] || 1);
    return [lerp(pts[lo][0], pts[hi][0], f), lerp(pts[lo][1], pts[hi][1], f)];
  }
  function snakePlan(G, C) { const P = snakePath(G, C), form = 0.55, run = 0.5 + P.Ltot / (1.9 * G.L), settle = 0.35; return { P, form, run, settle, total: form + run + settle }; }
  definePose('snake', {
    label: 'Snake · slither', kind: 'sequence', duration: (G, C) => snakePlan(G, C).total,
    eval(t, G, C) {
      const { T, L } = G, S = snakePlan(G, C), P = S.P, p = {};
      const sh = P.Ltot * easeSine((t - S.form) / S.run), hl = 1.5 * T;
      const tip = pathAt(P, sh), nk = pathAt(P, sh - hl);
      p.k4 = between(nk[0], nk[1], tip[0], tip[1], 1.18 * T);                     // head: wider than the neck
      let sf = sh - hl + Math.min(1.18 * T, 0.9 * T) / 2, prev = 1.18 * T;
      for (let i = 0; i < SNAKE_BODY.length; i++) {
        const [id, l, th] = SNAKE_BODY[i], tk = th * T, A = pathAt(P, sf), B = pathAt(P, sf - l * L);
        p[id] = between(B[0], B[1], A[0], A[1], tk);
        const next = SNAKE_BODY[i + 1]; sf = sf - l * L + Math.min(tk, next ? next[2] * T : tk) / 2; prev = tk;
      }
      // forked tongue: two quick flicks every 1.4 s
      const w = t % 1.4, e = w < 0.36 ? Math.pow(Math.sin(Math.PI * ((w / 0.18) % 1)), 0.7) : 0;
      const hd = Math.atan2(tip[1] - nk[1], tip[0] - nk[0]) * R2D, tl = 0.75 * T * e;
      p.x10 = fromEnd(tip[0], tip[1], hd - 18, tl, 0.14 * T);
      p.x11 = fromEnd(tip[0], tip[1], hd + 18, tl, 0.14 * T);
      return p;
    }
  });

  // Kangaroo — hops on both hind feet. Three-bone legs (thigh, shin, long foot) keyed like an animator's
  // curves; on the ground the toes stay planted and carry the body, in the air the hip follows a parabola.
  // The thick tail rests on the ground when crouched and swings up behind as a counterweight in flight.
  const ROO = {
    thigh: [[0, 50], [0.2, 36], [0.38, 96], [0.6, 112], [0.85, 58], [1, 50]],
    shin: [[0, 138], [0.2, 150], [0.38, 104], [0.6, 152], [0.85, 140], [1, 138]],
    foot: [[0, 4], [0.2, 0], [0.38, 58], [0.6, 118], [0.85, 16], [1, 4]],
    body: [[0, -52], [0.2, -46], [0.38, -32], [0.6, -24], [0.85, -38], [1, -52]],
    tail: [[0, 140], [0.2, 137], [0.38, 150], [0.6, 168], [0.85, 152], [1, 140]],
    bend: [[0, 24], [0.2, 27], [0.38, 14], [0.6, 6], [0.85, 16], [1, 24]],
    arm: [[0, 66], [0.2, 78], [0.38, 92], [0.6, 58], [0.85, 52], [1, 66]],
    ear: [[0, -4], [0.2, 6], [0.38, 16], [0.6, 4], [0.85, -10], [1, -4]]
  };
  function rooBones(G) { const L = G.L; return [0.42 * L, 0.5 * L, 0.42 * L]; }
  function rooV(G, u) { const [a1, a2, a3] = rooBones(G), A = keys(ROO.thigh, u), B = keys(ROO.shin, u), F = keys(ROO.foot, u); return [a1 * cosd(A) + a2 * cosd(B) + a3 * cosd(F), a1 * sind(A) + a2 * sind(B) + a3 * sind(F)]; }
  function rooPlan(G, C) {
    const { L } = G, P = 0.64, cr = C.creatures || {}, D = Math.max(0, +cr.roam || 0) * G.W, inPlace = D < 1;
    const minStep = rooV(G, 0)[0] - rooV(G, 0.38)[0] + 0.25 * L;
    const n = inPlace ? 3 : Math.max(1, Math.round(D / (0.95 * L))), step = inPlace ? 0 : Math.max(D / n, minStep);
    const legs = cr.roundTrip !== false && !inPlace ? 2 : 1, form = 0.45, turn = 0.6, settle = 0.35, hopT = n * P;
    return { P, n, step, Dreal: step * n, form, turn, settle, legs, inPlace, hopT, total: form + legs * hopT + (legs === 2 ? turn : 0) + settle };
  }
  function rooHip(uu, toe0, R, G) {   // hip position for hop phase uu ∈ [0.2, 1.2], toe0 = where the toes were planted
    const ty = -0.275 * G.T, c1 = 0.38, V = rooV(G, uu), base = -rooV(G, 0.2)[0];
    if (R.inPlace) {
      if (uu <= c1 || uu >= 1) return [base, ty - V[1]];
      const v = (uu - c1) / (1 - c1), y0 = ty - rooV(G, c1)[1], y1 = ty - rooV(G, 1)[1];
      return [base, lerp(y0, y1, v) - 0.4 * G.L * 4 * v * (1 - v)];
    }
    if (uu <= c1) return [toe0 - V[0], ty - V[1]];
    if (uu >= 1) return [toe0 + R.step - V[0], ty - V[1]];
    const v = (uu - c1) / (1 - c1), A = rooV(G, c1), B = rooV(G, 1);
    return [lerp(toe0 - A[0], toe0 + R.step - B[0], v), lerp(ty - A[1], ty - B[1], v) - 0.4 * G.L * 4 * v * (1 - v)];
  }
  function rooLeg(p, ids, hip, u, G, depth) {
    const [a1, a2, a3] = rooBones(G), T = G.T, A = keys(ROO.thigh, u), B = keys(ROO.shin, u), F = keys(ROO.foot, u);
    const K = endOf(hip[0], hip[1], A, a1), N = endOf(K[0], K[1], B, a2), E = endOf(N[0], N[1], F, a3), j = 0.3 * T;
    p[ids[0]] = between(hip[0], hip[1], K[0] + cosd(A) * j, K[1] + sind(A) * j, 1.15 * T);
    p[ids[1]] = between(K[0] - cosd(B) * j, K[1] - sind(B) * j, N[0] + cosd(B) * j, N[1] + sind(B) * j, 0.62 * T);
    p[ids[2]] = between(N[0] - cosd(F) * j, N[1] - sind(F) * j, E[0], E[1], 0.55 * T);
    for (const id of ids) p[id][6] = depth;
  }
  definePose('kangaroo', {
    label: 'Kangaroo · hop', kind: 'sequence', duration: (G, C) => rooPlan(G, C).total,
    eval(t, G, C) {
      const { T, L } = G, R = rooPlan(G, C), tt = t - R.form;
      let phase = 0.2, toe = 0, back = 0, yaw = 0;
      if (tt > 0) {
        if (tt < R.hopT) { const h = tt / R.P, i = Math.floor(h); phase = 0.2 + h - i; toe = i * R.step; }
        else if (R.legs === 2 && tt < R.hopT + R.turn) { toe = R.n * R.step; yaw = Math.PI * easeIO((tt - R.hopT) / R.turn); }
        else if (R.legs === 2 && tt < 2 * R.hopT + R.turn) { const h = (tt - R.hopT - R.turn) / R.P, i = Math.floor(h); phase = 0.2 + h - i; toe = i * R.step; back = 1; yaw = Math.PI; }
        else { toe = R.n * R.step; back = R.legs === 2 ? 1 : 0; yaw = R.legs === 2 ? Math.PI : 0; }
      }
      const hipW = rooHip(phase, toe, R, G), prog = R.inPlace ? 0 : hipW[0] + rooV(G, 0.2)[0];
      const X = 0.85 * L + (back ? R.Dreal - prog : prog), hip = [0, hipW[1]], p = {};
      rooLeg(p, ['k3', 'x1', 'k5'], hip, phase, G, -1);
      rooLeg(p, ['x3', 'x4', 'x5'], [hip[0] - 0.08 * L, hip[1] - 0.02 * L], phase - 0.02, G, 1);
      const bA = keys(ROO.body, phase), bd = [cosd(bA), sind(bA)], belly = [-sind(bA), cosd(bA)];
      p.k2 = fromEnd(hip[0], hip[1], bA, 0.88 * L, 1.45 * T);
      const sh = [hip[0] + bd[0] * 0.78 * L, hip[1] + bd[1] * 0.78 * L], ah = bA + 62 + 4 * Math.sin(TAU * phase);
      p.k1 = fromEnd(sh[0], sh[1], ah, 0.42 * L, 0.8 * T);
      const uh = [sind(ah), -cosd(ah)], eb = [sh[0] + cosd(ah) * 0.1 * L + uh[0] * 0.3 * T, sh[1] + sind(ah) * 0.1 * L + uh[1] * 0.3 * T], ea = keys(ROO.ear, phase);
      p.x7 = fromEnd(eb[0], eb[1], ah - 100 - ea, 0.3 * L, 0.38 * T);
      p.x8 = fromEnd(eb[0] - 0.2 * T, eb[1], ah - 118 - ea * 1.3, 0.28 * L, 0.38 * T);
      const ch = [hip[0] + bd[0] * 0.6 * L + belly[0] * 0.5 * T, hip[1] + bd[1] * 0.6 * L + belly[1] * 0.5 * T], am = keys(ROO.arm, phase);
      p.x2 = fromEnd(ch[0], ch[1], am, 0.32 * L, 0.42 * T); p.x2[6] = -1;
      p.x6 = fromEnd(ch[0] - 0.1 * T, ch[1] - 0.1 * T, am + 12, 0.32 * L, 0.42 * T); p.x6[6] = 1;
      const ta = keys(ROO.tail, phase), tb = keys(ROO.bend, phase);
      p.k4 = fromEnd(hip[0], hip[1], ta, 0.5 * L, 0.95 * T);
      const e1 = endOf(hip[0], hip[1], ta, 0.5 * L - 0.3 * T);
      p.x9 = joint(e1, ta + tb, 0.46 * L, 0.66 * T, 0.6 * T);
      const e2 = endOf(e1[0] - cosd(ta + tb) * 0.3 * T, e1[1] - sind(ta + tb) * 0.3 * T, ta + tb, 0.46 * L - 0.3 * T);
      p.x10 = joint(e2, ta + tb * 1.8, 0.42 * L, 0.38 * T, 0.45 * T);
      return place(p, X, G.H, yaw, 0, T);
    }
  });

  // Butterfly — seen from above. Wings fold up and open in 3-D (their width is the cosine of the flap
  // angle), downstroke quicker than upstroke, and the flight wanders: a loop out and back with layered
  // sine jitter, the body lifting on each downstroke.
  function flutterPlan(G, C) {
    const cr = C.creatures || {}, D = Math.max(0, +cr.roam || 0) * G.W * 1.1, rt = cr.roundTrip !== false;
    const form = 0.45, fly = D < 1 ? 2.6 : 2.0 + D / 80, settle = 0.45;
    return { D, rt, form, fly, settle, total: form + fly + settle };
  }
  function squeezeX(q, c) {
    const [x, y, a, l, t, s] = q, ca = cosd(a), sa = sind(a);
    return [x * c, y, Math.atan2(sa, ca * c) * R2D, l * Math.hypot(ca * c, sa), t * Math.hypot(sa * c, ca), s];
  }
  definePose('butterfly', {
    label: 'Butterfly · flutter', kind: 'sequence', duration: (G, C) => flutterPlan(G, C).total,
    eval(t, G, C) {
      const { T, L } = G, B = flutterPlan(G, C), w = frac(4.4 * t);
      const ww = w < 0.4 ? 0.5 * w / 0.4 : 0.5 + 0.5 * (w - 0.4) / 0.6, open = 0.5 + 0.5 * Math.cos(TAU * ww), c = lerp(0.1, 1, open);
      const tau = clamp((t - B.form) / B.fly, 0, 1), s = easeSine(tau), env = Math.sin(Math.PI * tau);
      let px = 0, py = 0;
      if (B.D >= 1) {
        if (B.rt) { px = B.D * Math.pow(Math.sin(Math.PI * s), 2); py = -0.26 * G.H * Math.sin(TAU * s); }
        else { px = B.D * s; py = -0.2 * G.H * Math.sin(Math.PI * s); }
      } else py = -0.12 * G.H * Math.sin(Math.PI * s);
      px += env * 0.07 * L * (Math.sin(TAU * 1.7 * t) + 0.5 * Math.sin(TAU * 3.1 * t + 1));
      py += env * 0.08 * L * (Math.sin(TAU * 1.3 * t + 0.5) + 0.6 * Math.sin(TAU * 2.9 * t)) - 0.05 * L * Math.sin(TAU * ww);
      const tilt = 9 * Math.sin(TAU * 0.8 * t) * env, p = {};
      p.k2 = [0, 0.04 * L, 90, 0.5 * L, 0.4 * T, 1];
      p.k1 = [0, -0.24 * L, 0, 0.52 * T, 0.52 * T, 1];
      p.x2 = fromEnd(0.1 * T, -0.26 * L, -62, 0.38 * L, 0.13 * T);
      p.x3 = fromEnd(-0.1 * T, -0.26 * L, -118, 0.38 * L, 0.13 * T);
      p.k4 = squeezeX(fromEnd(0.2 * T, -0.08 * L, -36, 0.62 * L, 1.55 * T), c);
      p.x1 = squeezeX(fromEnd(-0.2 * T, -0.08 * L, 216, 0.62 * L, 1.55 * T), c);
      p.k5 = squeezeX(fromEnd(0.2 * T, 0.06 * L, 42, 0.46 * L, 1.25 * T), c);
      p.k3 = squeezeX(fromEnd(-0.2 * T, 0.06 * L, 138, 0.46 * L, 1.25 * T), c);
      return place(p, G.cx + px, G.cy + py, 0, tilt, T);
    }
  });

  /* --------------------------------------------------------------- helpers */
  const IDS = ['k1', 'k2', 'k3', 'k4', 'k5', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9', 'x10', 'x11'];
  const NAMES = { k1: 'Stem · top', k2: 'Stem · middle', k3: 'Stem · bottom', k4: 'Arm', k5: 'Leg' };
  for (let i = 1; i <= 11; i++) NAMES['x' + i] = 'Spare ' + i;
  const ZERO = [0, 0, 0, 0, 0, 0, 0];
  const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
  function merge(base, over) {
    const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    if (!isObj(over)) return out;
    for (const k of Object.keys(over)) out[k] = isObj(over[k]) && isObj(base && base[k]) ? merge(base[k], over[k]) : over[k];
    return out;
  }
  const esc = v => String(v == null ? '' : v).replace(/[<>"'&]/g, '');
  const n2 = v => (Math.round(v * 100) / 100);
  function resolve(frame, id, pose, T) {
    const st = frame[id];
    if (st) return st.length > 6 ? st : st.concat(0);
    const par = (pose.hidden && pose.hidden[id]) || PARENT[id] || 'k1', ps = frame[par] || frame.k1;
    return [ps[0], ps[1], ps[2], Math.min(ps[3], T), T, 0, ps[6] || 0];
  }
  function springAdd(sp, tau, out) {
    const { w, z, x0, v0 } = sp;
    if (tau <= 0) { for (let i = 0; i < 7; i++) out[i] += x0[i]; return out; }
    if (z < 0.999) {
      const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * tau), c = Math.cos(wd * tau), s = Math.sin(wd * tau);
      for (let i = 0; i < 7; i++) out[i] += e * (x0[i] * c + (v0[i] + z * w * x0[i]) / wd * s);
    } else {
      const e = Math.exp(-w * tau);
      for (let i = 0; i < 7; i++) out[i] += (x0[i] + (v0[i] + w * x0[i]) * tau) * e;
    }
    return out;
  }
  let NOISE = {};
  function noiseURL(color) {
    if (NOISE[color]) return NOISE[color];
    try {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 1, 1);
      const [r, g, b] = x.getImageData(0, 0, 1, 1).data, img = x.createImageData(64, 64);
      for (let i = 0; i < img.data.length; i += 4) { img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = Math.random() < 0.5 ? Math.random() * 255 : 0; }
      x.putImageData(img, 0, 0);
      return (NOISE[color] = c.toDataURL());
    } catch (e) { return ''; }
  }

  /* ---------------------------------------------------------- the element */
  let UID = 0;
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };

  class KMorph extends HTMLElement {
    static get observedAttributes() { return ['config', 'hover', 'click', 'fill', 'guides']; }

    constructor() {
      super();
      this._uid = 'km' + (++UID);
      this._cfg = merge(DEFAULT_CONFIG, {});
      this._time = 0; this._raf = 0; this._last = 0;
      this._cache = new Map(); this._segs = {}; this._hist = {}; this._disp = {};
      this._mode = 'rest'; this._seq = null; this._hovering = false; this._armed = true; this._clickIdx = 0;
      this._visible = true; this._lastBusy = 0; this._highlight = null; this._frozen = null;
      const mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
      this._reduced = !!(mq && mq.matches);
      if (mq && mq.addEventListener) mq.addEventListener('change', e => { this._reduced = e.matches; });
      this._tick = this._tick.bind(this);
      const root = this.attachShadow({ mode: 'open' });
      root.innerHTML = '<style>:host{display:inline-block;position:relative;height:var(--k-morph-size,40px);aspect-ratio:112/264;vertical-align:middle;line-height:0;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;outline:none;user-select:none}:host([hidden]){display:none}:host(:focus-visible){outline:2px solid currentColor;outline-offset:6px;border-radius:2px}svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}.hit{pointer-events:all;cursor:pointer}</style>';
      this._ar = document.createElement('style'); root.appendChild(this._ar);
      this._svg = mk('svg', { part: 'svg', 'aria-hidden': 'true', focusable: 'false' }, root);
      this._defsEl = mk('defs', {}, this._svg);
      this._gGuide = mk('g', { class: 'guides' }, this._svg);
      // two stacks: far-side pieces (legs on the other side) behind, everything else in front
      this._stacks = [0, 1].map(i => { const g = mk('g', { class: i ? 'front' : 'back' }, this._svg); return { g, s: mk('g', {}, g), f: mk('g', {}, g), mask: null }; });
      this._gTop = mk('g', { class: 'marks' }, this._svg);
      this._hit = mk('rect', { class: 'hit', fill: 'none', width: 0, height: 0 }, this._svg);   // click area that travels with the pieces
      this._applyConfig(true);
      for (const id of IDS) this._segs[id] = { id, pose: 'k', t0: 0, bias: 0, spring: null, pending: null };
      this._step(0); this._render();
    }

    /* ---------- public API ---------- */
    get config() { return JSON.parse(JSON.stringify(this._cfg)); }
    set config(v) { this._cfg = merge(DEFAULT_CONFIG, isObj(v) ? v : {}); this._applyConfig(); }
    update(patch) { this._cfg = merge(this._cfg, patch); this._applyConfig(); }
    get pose() { if (this._seq) return this._seq.name; const r = this._segs.k1; return r.pending ? r.pending.pose : r.pose; }
    get highlight() { return this._highlight; }
    set highlight(id) { this._highlight = id || null; this._render(); }
    play(name, origin) {
      const p = POSES[name]; if (!p) return;
      if (name === 'k') return this.rest();
      this._go(name, origin);
      if (p.kind === 'sequence') { this._mode = 'seq'; this._seq = { name, end: this._time + this._seqDuration(name) }; this._armed = !this._hovering; }
      else { this._mode = 'hold'; this._seq = null; }
    }
    rest(order) { this._seq = null; this._mode = 'rest'; this._go('k', null, order || 'order'); }
    next() { this._playNext(); }
    // Show one frame of a pose with no springs (for inspecting); preview(null) springs back to the K.
    preview(name, t) {
      if (name && POSES[name]) { this._frozen = { name, t: Math.max(0, t || 0) }; cancelAnimationFrame(this._raf); this._raf = 0; this._render(); return; }
      if (!this._frozen) return;
      const f = this._frozen; this._frozen = null;
      for (const id of IDS) { const r = this._segs[id]; r.pose = f.name; r.t0 = this._time - f.t; r.bias = 0; r.spring = null; r.pending = null; }
      this.rest();
    }

    /* ---------- lifecycle ---------- */
    connectedCallback() {
      if (!this.hasAttribute('role')) this.setAttribute('role', 'button');
      if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
      if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label', 'K');
      this._on = this._on || {
        enter: e => this._enter(e), leave: e => this._leave(e), click: e => this._click(e),
        key: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this._click(null); } },
        focus: () => { if (this.matches(':focus-visible') && this._mode === 'rest') this._toHover(null); },
        blur: () => { if (this._mode === 'hover' && !this._hovering) this.rest('ripple'); }
      };
      this.addEventListener('pointerenter', this._on.enter);
      this.addEventListener('pointerleave', this._on.leave);
      this.addEventListener('click', this._on.click);
      this.addEventListener('keydown', this._on.key);
      this.addEventListener('focus', this._on.focus);
      this.addEventListener('blur', this._on.blur);
      if ('IntersectionObserver' in window) {
        this._io = new IntersectionObserver(es => { this._visible = es[es.length - 1].isIntersecting; if (this._visible) this._wake(); });
        this._io.observe(this);
      }
      this._setIdle();
      this._wake();
    }
    disconnectedCallback() {
      cancelAnimationFrame(this._raf); this._raf = 0;
      if (this._io) this._io.disconnect();
      clearInterval(this._idleT);
      for (const [ev, fn] of [['pointerenter', 'enter'], ['pointerleave', 'leave'], ['click', 'click'], ['keydown', 'key'], ['focus', 'focus'], ['blur', 'blur']]) this.removeEventListener(ev, this._on[fn]);
    }
    attributeChangedCallback(name, _o, v) {
      if (name === 'config') { try { this.config = merge(DEFAULT_CONFIG, JSON.parse(v || '{}')); } catch (e) { console.warn('k-morph: config is not valid JSON'); } return; }
      if (name === 'hover') this._cfg.interaction.hover = v || 'none';
      if (name === 'click') this._cfg.interaction.click = (v || '').split(',').map(s => s.trim()).filter(Boolean);
      if (name === 'fill') this._cfg.style.fill = v || 'currentColor';
      if (name === 'guides') this._cfg.guides = v !== null && v !== 'false';
      this._applyConfig();
    }

    /* ---------- interaction ---------- */
    _local(e) {
      if (!e || e.clientX == null) return null;
      const r = this.getBoundingClientRect(); if (!r.width) return null;
      return [(e.clientX - r.left) * this._G.W / r.width, (e.clientY - r.top) * this._G.H / r.height];
    }
    _enter(e) {
      if (e.pointerType === 'touch') return;
      this._hovering = true; this._ptr = this._local(e); this._touch();
      clearTimeout(this._leaveT);
      if (this._mode === 'rest' && this._armed) this._toHover(this._ptr);
    }
    _leave(e) {
      if (e.pointerType === 'touch') return;
      this._hovering = false; this._armed = true; this._ptr = this._local(e);
      if (this._mode === 'hover') {
        clearTimeout(this._leaveT);
        this._leaveT = setTimeout(() => { if (!this._hovering && this._mode === 'hover') this.rest('ripple'); }, (+this._cfg.interaction.leaveDelay || 0) * 1000);
      }
    }
    _click(e) { this._ptr = this._local(e); this._touch(); this._playNext(); }
    _toHover(origin) {
      const h = this._cfg.interaction.hover;
      if (!h || h === 'none' || !POSES[h] || h === 'k') return;
      this._go(h, origin); this._mode = 'hover';
    }
    _playNext() {
      const list = (this._cfg.interaction.click || []).filter(n => POSES[n] && n !== 'k');
      if (!list.length) return;
      let name;
      if (this._cfg.interaction.order === 'random' && list.length > 1) { do { name = list[Math.floor(Math.random() * list.length)]; } while (name === this._lastPlayed); }
      else name = list[this._clickIdx++ % list.length];
      this._lastPlayed = name;
      this.play(name, this._ptr);
    }
    _touch() { this._lastInteract = performance.now(); }
    _setIdle() {
      clearInterval(this._idleT);
      const s = +this._cfg.interaction.idle || 0;
      this._touch();
      if (s > 0) this._idleT = setInterval(() => {
        if (this._visible && this._mode === 'rest' && !document.hidden && performance.now() - this._lastInteract > s * 1000) { this._touch(); this._playNext(); }
      }, 1000);
    }

    /* ---------- motion engine ---------- */
    _motion() {
      const m = this._cfg.motion;
      if (this._reduced) return { w: TAU / 0.24, z: 1, ant: 0, arc: 0, stagger: 0, squash: 0 };
      return { w: TAU / Math.max(0.08, +m.response || 0.5), z: clamp(1 - (+m.bounce || 0), 0.12, 1), ant: +m.anticipation || 0, arc: +m.arc || 0, stagger: Math.max(0, +m.stagger || 0), squash: Math.max(0, +m.squash || 0) };
    }
    _seqDuration(name) {
      const p = POSES[name];
      if (p.kind !== 'sequence') return Infinity;
      if (this._reduced) return 1.6;
      return p.duration(this._G, this._cfg) / Math.max(0.1, +this._cfg.creatures.tempo || 1);
    }
    _frame(name, lt) {
      const pose = POSES[name] || POSES.k;
      let tt = this._reduced ? 0 : Math.max(0, lt);
      if (pose.kind === 'sequence') tt = Math.min(tt * Math.max(0.1, +this._cfg.creatures.tempo || 1), pose.duration(this._G, this._cfg));
      const key = name + '|' + tt.toFixed(5);
      let f = this._cache.get(key);
      if (!f) { f = pose.eval(tt, this._G, this._cfg); this._cache.set(key, f); }
      return f;
    }
    _target(id, name, t0, t) { return resolve(this._frame(name, t - t0), id, POSES[name] || POSES.k, this._G.T); }
    _display(id, t) {
      const r = this._segs[id], out = this._target(id, r.pose, r.t0, t).slice();
      out[2] += r.bias;
      if (r.spring && t - r.spring.t0 < r.spring.settle) springAdd(r.spring, t - r.spring.t0, out);
      return out;
    }
    _go(name, origin, order) {
      const now = this._time, M = this._motion(), cfg = this._cfg.motion;
      const cur = {};
      for (const id of IDS) cur[id] = this._display(id, now);
      order = order || (cfg.ripple !== false ? 'ripple' : 'order');
      const delay = {};
      if (order === 'ripple') {
        let o = origin, vis = IDS.filter(id => cur[id][5] > 0.05);
        if (!o) { o = [0, 0]; for (const id of vis) { o[0] += cur[id][0] / vis.length; o[1] += cur[id][1] / vis.length; } }
        let lo = Infinity, hi = -Infinity; const d = {};
        for (const id of IDS) { d[id] = Math.hypot(cur[id][0] - o[0], cur[id][1] - o[1]); lo = Math.min(lo, d[id]); hi = Math.max(hi, d[id]); }
        for (const id of IDS) delay[id] = M.stagger * (hi > lo ? (d[id] - lo) / (hi - lo) : 0);
      } else IDS.forEach((id, i) => { delay[id] = order === 'none' ? 0 : M.stagger * 1.6 * i / (IDS.length - 1); });
      for (const id of IDS) this._segs[id].pending = { pose: name, t0: now, at: now + delay[id] };
      this.dispatchEvent(new CustomEvent('kmorph:pose', { detail: { pose: name }, bubbles: true, composed: true }));
      this._wake();
    }
    _switch(r, name, t0, ts, cur, vel) {
      const h = 1 / 240, M = this._motion();
      if (!cur) {
        cur = this._display(r.id, ts); const prev = this._display(r.id, ts - h);
        vel = cur.map((v, i) => (i === 2 ? wrapAx(v - prev[i]) : v - prev[i]) / h);
      }
      const tg = this._target(r.id, name, t0, ts), tp = this._target(r.id, name, t0, ts - h);
      const bias = 180 * Math.round((cur[2] - tg[2]) / 180), x0 = [], v0 = [];
      for (let i = 0; i < 7; i++) {
        x0[i] = cur[i] - tg[i] - (i === 2 ? bias : 0);
        v0[i] = vel[i] - (i === 2 ? wrapAx(tg[2] - tp[2]) : tg[i] - tp[i]) / h;
      }
      // anticipation: start by moving slightly *away* from the target; arc: curl the path sideways
      v0[0] += M.w * (M.ant * x0[0] - M.arc * x0[1]);
      v0[1] += M.w * (M.ant * x0[1] + M.arc * x0[0]);
      v0[2] += M.w * M.ant * x0[2];
      const W = [1, 1, 0.5, 1, 1, 60, 30];
      let A = 0; for (let i = 0; i < 7; i++) A = Math.max(A, (Math.abs(x0[i]) + Math.abs(v0[i]) / M.w) * W[i]);
      const settle = A < 0.02 ? 0 : (Math.log(A / 0.02) + 1.5) / (Math.min(M.z, 1) * M.w);
      r.pose = name; r.t0 = t0; r.bias = bias;
      r.spring = settle > 0 ? { t0: ts, x0, v0, w: M.w, z: M.z, settle } : null;
    }
    _step(t) {
      this._cache.clear();
      if (this._seq && t >= this._seq.end) { const hov = this._hovering; this.rest('order'); this._armed = !hov; }
      let busy = !!this._seq;
      for (const id of IDS) {
        const r = this._segs[id];
        if (r.pending && t >= r.pending.at) { const p = r.pending; r.pending = null; this._switch(r, p.pose, p.t0, Math.min(t, p.at)); }
        if (r.pending) busy = true;
        if (r.spring && t - r.spring.t0 >= r.spring.settle) r.spring = null;
        if (r.spring) busy = true;
        if (!(POSES[r.pose] || POSES.k).isStatic) busy = true;
      }
      // displayed states (+ squash & stretch from the spring's own speed along the piece's axis)
      const M = this._motion(), h = 1 / 120, L = this._G.L;
      for (const id of IDS) {
        const r = this._segs[id], st = this._display(id, t);
        if (M.squash > 0 && r.spring && st[5] > 0.05) {
          const a = springAdd(r.spring, t - r.spring.t0, ZERO.slice()), b = springAdd(r.spring, t - h - r.spring.t0, ZERO.slice());
          const vx = (a[0] - b[0]) / h, vy = (a[1] - b[1]) / h, va = Math.abs(vx * cosd(st[2]) + vy * sind(st[2]));
          const e = clamp(M.squash * va / (L * M.w) * 1.6, 0, 0.45);
          st[3] *= 1 + e; st[4] /= Math.sqrt(1 + e);
        }
        this._disp[id] = st;
        const H = this._hist[id] || (this._hist[id] = []);
        H.push([t, st]);
      }
      const keep = this._maxLag + 0.2;
      for (const id of IDS) { const H = this._hist[id]; while (H.length > 2 && H[1][0] < t - keep) H.shift(); }
      if (busy) this._lastBusy = t;
      return busy || (this._maxLag > 0 && t - this._lastBusy < this._maxLag + 0.1);
    }
    _wake() {
      if (this._raf || this._frozen || !this._visible || !this.isConnected) return;
      this._last = performance.now();
      const H = this._hist; for (const id of IDS) if (H[id] && H[id].length) H[id].push([this._time, H[id][H[id].length - 1][1]]);
      this._raf = requestAnimationFrame(this._tick);
    }
    _tick(now) {
      this._raf = 0;
      const dt = Math.min(0.05, Math.max(0, (now - this._last) / 1000));
      this._last = now;
      this._time += dt * clamp(+this._cfg.motion.speed || 1, 0.05, 4);
      const busy = this._step(this._time);
      this._render();
      if (busy && this._visible) this._raf = requestAnimationFrame(this._tick);
    }
    _sample(id, t) {
      const H = this._hist[id]; if (!H || !H.length) return this._disp[id];
      if (t <= H[0][0]) return H[0][1];
      for (let i = H.length - 1; i > 0; i--) {
        if (H[i - 1][0] <= t) {
          const [ta, a] = H[i - 1], [tb, b] = H[i], f = tb > ta ? (t - ta) / (tb - ta) : 1;
          return a.map((v, k) => (k === 2 ? v + wrapAx(b[2] - v) * f : lerp(v, b[k], f)));
        }
      }
      return H[H.length - 1][1];
    }

    /* ---------- config → DOM ---------- */
    _applyConfig(first) {
      const C = this._cfg, oldG = this._G, G = geo(C.module);
      let cur = null;
      if (!first && oldG && (oldG.T !== G.T || oldG.L !== G.L || oldG.g !== G.g)) {
        cur = {}; const h = 1 / 240;
        for (const id of IDS) { const a = this._display(id, this._time), b = this._display(id, this._time - h); cur[id] = [a, a.map((v, i) => (i === 2 ? wrapAx(v - b[i]) : v - b[i]) / h)]; }
      }
      this._G = G; this._cache.clear();
      this._svg.setAttribute('viewBox', `0 0 ${n2(G.W)} ${n2(G.H)}`);
      this._ar.textContent = `:host{aspect-ratio:${n2(G.W)}/${n2(G.H)}}`;
      this._buildPieces();
      this._maxLag = Math.max(0, ...(C.clones || []).map(c => +c.lag || 0));
      if (cur) for (const id of IDS) { const r = this._segs[id]; this._switch(r, r.pending ? r.pending.pose : r.pose, r.pending ? r.pending.t0 : r.t0, this._time, cur[id][0], cur[id][1]); }
      if (!first) { this._setIdle(); this._step(this._time); this._render(); this._wake(); }
    }
    _style(id) { const s = Object.assign({}, this._cfg.style, (this._cfg.pieces || {})[id] || {}); return s; }
    _paint(s) {
      const tex = s.texture || 'solid', fill = esc(s.fill || 'currentColor');
      if (tex === 'solid') return fill;
      const key = [tex, fill, s.textureColor, s.textureOpacity, s.textureScale, s.gradientTo].join('|');
      if (this._defs.has(key)) return `url(#${this._defs.get(key)})`;
      const id = `${this._uid}-p${this._defs.size}`, u = this._G.T / 20 * (+s.textureScale || 1);
      const fg = esc(s.textureColor || '#fff'), op = clamp(+s.textureOpacity, 0, 1);
      let html = '';
      if (tex === 'gradient') html = `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${fill}"/><stop offset="1" stop-color="${esc(s.gradientTo || '#888')}"/></linearGradient>`;
      else {
        const z = { hatch: 5, dots: 5, grid: 6, stripes: 5, grain: 16 }[tex] * u || 5 * u;
        let inner = '';
        if (tex === 'hatch') inner = `<rect width="${n2(z * 0.36)}" height="${n2(z)}" fill="${fg}" fill-opacity="${op}"/>`;
        else if (tex === 'stripes') inner = `<rect width="${n2(z)}" height="${n2(z * 0.34)}" fill="${fg}" fill-opacity="${op}"/>`;
        else if (tex === 'dots') inner = `<circle cx="${n2(z / 2)}" cy="${n2(z / 2)}" r="${n2(z * 0.23)}" fill="${fg}" fill-opacity="${op}"/>`;
        else if (tex === 'grid') inner = `<path d="M0 0H${n2(z)}M0 0V${n2(z)}" stroke="${fg}" stroke-opacity="${op}" stroke-width="${n2(z * 0.16)}"/>`;
        else if (tex === 'grain') { const col = fg === 'currentColor' ? getComputedStyle(this).color : fg; inner = `<image href="${noiseURL(col)}" width="${n2(z)}" height="${n2(z)}" opacity="${op}" preserveAspectRatio="none"/>`; }
        html = `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${n2(z)}" height="${n2(z)}"${tex === 'hatch' ? ' patternTransform="rotate(45)"' : ''}><rect width="${n2(z)}" height="${n2(z)}" fill="${fill}"/>${inner}</pattern>`;
      }
      this._defsEl.insertAdjacentHTML('beforeend', html);
      this._defs.set(key, id);
      return `url(#${id})`;
    }
    _buildPieces() {
      const C = this._cfg, S = C.style, uid = this._uid;
      this._defs = new Map(); this._defsEl.textContent = '';
      const goo = +S.merge || 0, hollow = !!S.outlineOnly, sw = Math.max(0, +S.strokeWidth || 0);
      if (goo > 0) this._defsEl.insertAdjacentHTML('beforeend', `<filter id="${uid}-goo" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${n2(goo * this._G.T / 20)}"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 22 -10.5"/><feComposite in="SourceGraphic" operator="atop"/></filter>`);
      this._stacks.forEach((k, i) => {
        if (goo > 0 && i === 1) k.g.setAttribute('filter', `url(#${uid}-goo)`); else k.g.removeAttribute('filter');
        k.s.textContent = ''; k.f.textContent = '';
        if (hollow) {
          k.mask = mk('mask', { id: `${uid}-m${i}`, maskUnits: 'userSpaceOnUse', x: -5000, y: -5000, width: 10000, height: 10000 }, this._defsEl);
          mk('rect', { x: -5000, y: -5000, width: 10000, height: 10000, fill: '#fff' }, k.mask);
          k.s.setAttribute('mask', `url(#${uid}-m${i})`);
        } else { k.mask = null; k.s.removeAttribute('mask'); }
      });
      const list = [], clones = (C.clones || []).map((c, i) => (c && IDS.includes(c.of) ? Object.assign({ ci: i }, c) : null)).filter(Boolean);
      for (const id of IDS) {
        const add = cl => {
          const s = cl ? Object.assign(this._style(id), cl.style || {}) : this._style(id);
          if (s.hidden) return;
          const pw = Math.max(0, s.strokeWidth != null ? +s.strokeWidth : sw), paint = hollow ? null : this._paint(s);
          const p = { id, clone: cl || null, ci: cl ? cl.ci : -1, s, sw: hollow ? Math.max(pw, 0.5) : pw, r: +s.radius || 0, op: s.opacity != null ? +s.opacity : 1, els: [], side: -1, lastOp: -1 };
          for (const k of this._stacks) {
            const e = {};
            if (hollow || p.sw > 0) e.st = mk('rect', { fill: esc(s.stroke || 'currentColor') }, k.s);
            if (hollow) e.mk = mk('rect', { fill: '#000' }, k.mask);
            else e.fl = mk('rect', { fill: paint }, k.f);
            p.els.push(e);
          }
          list.push(p);
        };
        clones.filter(c => c.of === id && !c.above).forEach(c => add(c));
        add(null);
        clones.filter(c => c.of === id && c.above).forEach(c => add(c));
      }
      this._pieces = list;
    }

    /* ---------- drawing ---------- */
    _state(p) {
      if (this._frozen) {
        const f = this._frozen, pose = POSES[f.name];
        let tt = f.t; if (pose.kind === 'sequence') tt = Math.min(tt, pose.duration(this._G, this._cfg));
        const st = resolve(pose.eval(tt, this._G, this._cfg), p.id, pose, this._G.T).slice();
        return p.clone ? this._cloneOf(st, p.clone) : st;
      }
      const base = this._disp[p.id] || ZERO;
      if (!p.clone) return base;
      return this._cloneOf(+p.clone.lag > 0 ? this._sample(p.id, this._time - p.clone.lag) : base, p.clone);
    }
    _cloneOf(st, c) {
      const dx = +c.dx || 0, dy = +c.dy || 0, k = c.scale != null ? +c.scale : 1, a = st[2];
      return [st[0] + dx * cosd(a) - dy * sind(a), st[1] + dx * sind(a) + dy * cosd(a), a + (+c.da || 0), st[3] * k, st[4] * k, st[5], st[6] || 0];
    }
    _rect(el, st, grow, r) {
      const s = Math.max(0, st[5]);
      if (s < 0.004) { el.setAttribute('width', 0); el.setAttribute('height', 0); return; }
      const l = Math.max(0, st[3] * s + 2 * grow), t = Math.max(0, st[4] * s + 2 * grow);
      const rr = Math.max(0, Math.min(r * s + grow, l / 2, t / 2));
      el.setAttribute('x', n2(-l / 2)); el.setAttribute('y', n2(-t / 2));
      el.setAttribute('width', n2(l)); el.setAttribute('height', n2(t)); el.setAttribute('rx', n2(rr));
      el.setAttribute('transform', `translate(${n2(st[0])} ${n2(st[1])}) rotate(${n2(st[2])})`);
    }
    _render() {
      if (!this._pieces) return;
      const S = this._cfg.style, hollow = !!S.outlineOnly, D = S.depthOpacity != null ? clamp(+S.depthOpacity, 0, 1) : 0.4;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const p of this._pieces) {
        const st = this._state(p), d = clamp(st[6] || 0, 0, 1), side = d > 0.5 ? 0 : 1, op = p.op * (1 - d * (1 - D));
        if (side !== p.side) { const off = p.els[1 - side]; for (const k in off) this._rect(off[k], ZERO, 0, 0); p.side = side; p.lastOp = -1; }
        const e = p.els[side];
        if (Math.abs(op - p.lastOp) > 0.002) { if (e.st) e.st.setAttribute('opacity', n2(op)); if (e.fl) e.fl.setAttribute('opacity', n2(op)); p.lastOp = op; }
        if (e.st) this._rect(e.st, st, hollow ? 0 : p.sw, p.r);
        if (e.mk) this._rect(e.mk, st, -p.sw, p.r);
        if (e.fl) this._rect(e.fl, st, 0, p.r);
        const s = st[5];
        if (s > 0.05) {
          const ca = Math.abs(cosd(st[2])), sa = Math.abs(sind(st[2])), hw = (ca * st[3] + sa * st[4]) * s / 2, hh = (sa * st[3] + ca * st[4]) * s / 2;
          x0 = Math.min(x0, st[0] - hw); x1 = Math.max(x1, st[0] + hw); y0 = Math.min(y0, st[1] - hh); y1 = Math.max(y1, st[1] + hh);
        }
      }
      if (x1 > x0) {   // the click area follows the creature wherever it goes
        const pad = this._G.T * 0.5, h = this._hit;
        h.setAttribute('x', n2(x0 - pad)); h.setAttribute('y', n2(y0 - pad)); h.setAttribute('width', n2(x1 - x0 + 2 * pad)); h.setAttribute('height', n2(y1 - y0 + 2 * pad));
      }
      this._drawGuides();
    }
    _drawGuides() {
      const C = this._cfg, G = this._G, col = esc(C.guideColor || '#E8461C'), on = !!C.guides, hl = this._highlight;
      if (!on && !hl) { if (this._gGuide.firstChild || this._gTop.firstChild) { this._gGuide.textContent = ''; this._gTop.textContent = ''; } return; }
      const sw = G.T / 40;
      let g = '', top = '';
      if (on) {
        const { T, L, g: gp, W, H } = G, xs = [0, T, T + gp, W], ys = [0, L, L + gp, 2 * L + gp, 2 * L + 2 * gp, H];
        g += `<g stroke="${col}" stroke-width="${n2(sw)}" stroke-opacity=".35" fill="none" stroke-dasharray="${n2(T / 5)} ${n2(T / 7)}">`;
        for (const x of xs) g += `<line x1="${n2(x)}" y1="${n2(-T * 1.5)}" x2="${n2(x)}" y2="${n2(H + T * 1.5)}"/>`;
        for (const y of ys) g += `<line x1="${n2(-T * 1.5)}" y1="${n2(y)}" x2="${n2(W + T * 1.5)}" y2="${n2(y)}"/>`;
        g += `<line x1="${n2(-W * 2)}" y1="${n2(H)}" x2="${n2(W * 6)}" y2="${n2(H)}" stroke-dasharray="none" stroke-opacity=".5"/></g>`;
        top += `<g stroke="${col}" stroke-width="${n2(sw)}" fill="${col}">`;
        for (const id of IDS) {
          const st = this._state({ id }); if (st[5] < 0.05) continue;
          const hx = cosd(st[2]) * st[3] * st[5] / 2, hy = sind(st[2]) * st[3] * st[5] / 2;
          top += `<line x1="${n2(st[0] - hx)}" y1="${n2(st[1] - hy)}" x2="${n2(st[0] + hx)}" y2="${n2(st[1] + hy)}" stroke-opacity=".9"/><circle cx="${n2(st[0])}" cy="${n2(st[1])}" r="${n2(G.T / 9)}"/>`;
        }
        top += '</g>';
      }
      let hst = null;
      if (hl && IDS.includes(hl)) hst = this._state({ id: hl });
      else if (hl && /^c\d+$/.test(hl)) { const p = (this._pieces || []).find(q => q.ci === +hl.slice(1)); if (p) hst = this._state(p); }
      if (hst) {
        const st = hst, s = Math.max(st[5], 0.3), l = st[3] * s + G.T * 0.5, t = st[4] * s + G.T * 0.5;
        top += `<rect x="${n2(-l / 2)}" y="${n2(-t / 2)}" width="${n2(l)}" height="${n2(t)}" rx="${n2(G.T / 4)}" fill="none" stroke="${col}" stroke-width="${n2(G.T / 12)}" transform="translate(${n2(st[0])} ${n2(st[1])}) rotate(${n2(st[2])})"/>`;
      }
      this._gGuide.innerHTML = g; this._gTop.innerHTML = top;
    }

    /* ---------- static helpers (for thumbnails, tests, your own poses) ---------- */
    static get defaults() { return JSON.parse(JSON.stringify(DEFAULT_CONFIG)); }
    static get pieces() { return IDS.map(id => ({ id, name: NAMES[id] })); }
    static get poses() { return Object.keys(POSES).map(k => ({ name: k, label: POSES[k].label, kind: POSES[k].kind })); }
    static duration(name, config) { const C = merge(DEFAULT_CONFIG, config || {}), p = POSES[name]; return p ? p.duration(geo(C.module), C) : 0; }
    static frame(name, t, config) {
      const C = merge(DEFAULT_CONFIG, config || {}), G = geo(C.module), p = POSES[name] || POSES.k;
      let tt = t || 0; if (p.kind === 'sequence') tt = Math.min(tt, p.duration(G, C));
      const f = p.eval(tt, G, C), out = {};
      for (const id of IDS) out[id] = resolve(f, id, p, G.T).slice();
      return { G, parts: out };
    }
  }
  KMorph.definePose = definePose;
  KMorph.helpers = { fromEnd, endOf, between, joint, limb2, place, roam, quad, quadPose, human, humanParts, kParts, keys, geo };
  window.KMorph = KMorph;
  customElements.define('k-morph', KMorph);
})();
