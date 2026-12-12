/*!
 * Hero One · Boot Sequence  (333BI ecosystem)
 *
 * One master clock drives every beat, so Skip, Replay and ?at= always land on
 * a consistent frame. Beats:
 *
 *   0.00s  POWER     scanline, HUD and registration marks come up
 *   0.25s  CONSOLE   333BI secure-channel log starts reporting
 *   0.35s  GUIDES    blueprint construction lines measure the bolt
 *   0.70s  TRACE     a pen of light draws the H outline (58 vertices)
 *   2.50s  CHARGE    pulses race the outline, arcs crawl its edges, dust is pulled in
 *   3.65s  HUSH      the room goes dark and silent for 200 ms
 *   3.85s  STRIKE    lightning hits, flash, shockwave, the gold H is cast
 *   4.25s  LETTERS   "ero One" is thrown out of the bolt
 *   5.00s  CAPTION   tagline decodes
 *   5.90s  READY     console stands down, the mark centres and idles
 *
 * Public API: window.HeroOneBoot.play(), .skip(), .exit()
 * Event:      window 'heroone:boot-complete' after exit
 * URL params: ?at=4000 (start at ms), ?speed=0.5, ?once=1
 *
 * Root attributes:
 *   data-auto-exit="true"  leave on its own shortly after Ready; Skip leaves at once
 *   data-once="true"       play once per browser session
 *   data-gated             only run when <html> carries .h1boot-on (set by an
 *                          inline gate in <head>); otherwise remove itself. Lets a
 *                          page-swapping site re-run this script without replaying.
 *   data-h-src             URL of the H glyph to preload (default below)
 *   data-focus             selector to focus after exit (default: nothing)
 */
(() => {
  'use strict';

  const root = document.getElementById('h1boot');
  if (!root) return;
  const html = document.documentElement;
  const GATED = root.hasAttribute('data-gated');
  if (GATED && !html.classList.contains('h1boot-on')) { root.remove(); return; }

  /* ─────────────── Config ─────────────── */

  const params = new URLSearchParams(location.search);
  const SPEED = Math.max(0.05, parseFloat(params.get('speed')) || 1);
  const START_AT = Math.max(0, parseFloat(params.get('at')) || 0);
  const AUTO_EXIT = root.dataset.autoExit === 'true';
  const ONCE = root.dataset.once === 'true' || params.get('once') === '1';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const H_SRC = root.dataset.hSrc || '/assets/img/brand/lettering/H-lightning.png';

  const T = {
    power: 0, console: 250, guides: 350,
    trace0: 700, trace1: 2500,
    charge0: 2500, charge1: 3650,
    hush: 3650, strike: 3850,
    letters: 4250, caption: 5000,
    ready: 5900, sheenEvery: Math.max(1500, parseFloat(root.dataset.sheenEvery) || 7000),
  };

  // The H bolt, traced from the original lettering at 528 × 960 (logo units 1568 × 960).
  const H_PATH = 'M326 2 L327 23 L325 63 L323 282 L314 303 L309 308 L269 313 L193 318 L180 321 L176 325 L165 346 L167 349 L184 350 L203 354 L215 360 L220 367 L219 384 L200 428 L374 429 L381 421 L420 342 L448 296 L524 296 L525 299 L504 338 L484 382 L441 469 L435 478 L433 485 L402 545 L373 607 L331 688 L314 726 L200 956 L203 677 L207 671 L321 672 L326 671 L329 668 L340 645 L338 643 L322 642 L302 636 L292 628 L289 620 L289 611 L294 594 L312 556 L139 555 L133 562 L115 597 L95 620 L85 627 L64 636 L15 644 L4 661 L2 662 L2 659 Z';
  const VB = { w: 1568, h: 960 };
  const P = { top: [326, 2], right: [525, 297], bottom: [200, 956], left: [2, 660], centre: [300, 480] };
  // The bolt's spine, used by the strike to run through the mark.
  const SPINE = [[326, 2], [300, 210], [262, 330], [300, 480], [350, 560], [262, 740], [200, 956]];

  const LOG = [
    ['Initializing Hero One core v1.0', T.console, T.console + 420],
    ['Mounting catalogue · Beats & Blues', T.console + 360, T.console + 900],
    ['Connecting DSP network · 7 nodes', T.console + 720, T.console + 1350],
    ['Verifying master integrity · −14 LUFS', T.console + 1080, T.console + 1700],
    ['Tracing bolt geometry · 58 vertices', T.trace0 + 650, T.trace1],
    ['Charging bolt capacitor', T.charge0 + 50, T.charge1],
    ['System ready · stage armed', T.ready - 200, T.ready, 'READY'],
  ];

  /* ─────────────── DOM ─────────────── */

  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  const mark = $('[data-mark]');
  const stage = $('.h1boot__stage');
  const glyphH = $('[data-glyph-h]');
  const letters = $$('[data-letter]');
  const flash = $('[data-flash]');
  const logEl = $('[data-log]');
  const tcEl = $('[data-tc]');
  const frameEl = $('[data-frame]');
  const chargeEl = $('[data-charge]');
  const chargeBar = $('[data-charge-bar]');
  const pctEl = $('[data-pct]');
  const pctBar = $('[data-pct-bar]');
  const announce = $('[data-announce]');
  const soundBtn = $('[data-sound]');
  const soundLbl = $('[data-sound-label]');
  const pulsePath = $('[data-pulse]');
  const tracePaths = $$('[data-trace]');
  const focusTarget = root.dataset.focus ? document.querySelector(root.dataset.focus) : null;

  $$('[data-hpath]').forEach((p) => p.setAttribute('d', H_PATH));
  const pathLen = tracePaths[0].getTotalLength();
  tracePaths.forEach((p) => { p.style.strokeDasharray = `${pathLen} ${pathLen}`; p.style.strokeDashoffset = pathLen; });

  // Sample the outline once (logo units) for pen, arcs and dust targets.
  const SAMPLES = 260;
  const outline = Array.from({ length: SAMPLES }, (_, i) => {
    const pt = tracePaths[0].getPointAtLength((i / SAMPLES) * pathLen);
    return [pt.x, pt.y];
  });

  // The bolt's vertices, and its roomiest point (centre of the largest circle that
  // fits inside it). The bolt-in hole grows from there, so it always covers the screen.
  const H_PTS = [...H_PATH.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);
  const H_CORE = (() => {
    const g = document.createElement('canvas').getContext('2d'), hp = new Path2D(H_PATH);
    let c = P.centre, r2 = 0;
    for (let y = 30; y < 950; y += 10) for (let x = 10; x < 520; x += 10) {
      if (!g.isPointInPath(hp, x, y)) continue;
      let m = Infinity;
      for (const [ox, oy] of outline) m = Math.min(m, (ox - x) ** 2 + (oy - y) ** 2);
      if (m > r2) { r2 = m; c = [x, y]; }
    }
    return { c, r: Math.sqrt(r2) };
  })();
  // The H is the button: it lives on the root, laid over the glyph every frame.
  const hBtn = $('.h1boot__hbtn');
  if (hBtn) root.appendChild(hBtn);

  const logRows = LOG.map(([text, , , final]) => {
    const li = document.createElement('li');
    if (final) li.classList.add('is-final');
    li.innerHTML = '<span class="m">›</span><span class="t"></span><span class="s"></span>';
    logEl?.appendChild(li);
    return { li, t: li.querySelector('.t'), s: li.querySelector('.s'), text, final };
  });

  /* ─────────────── Maths ─────────────── */

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const prog = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const easeIn = (x) => x * x * x;
  const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;

  /* ─────────────── Canvas ─────────────── */

  const cBack = $('[data-fx-back]');
  const cFront = $('[data-fx-front]');
  const gB = cBack.getContext('2d');
  const gF = cFront.getContext('2d');
  let W = 0, H = 0, DPR = 1;

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = root.clientWidth; H = root.clientHeight;
    for (const c of [cBack, cFront]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
    gB.setTransform(DPR, 0, 0, DPR, 0, 0);
    gF.setTransform(DPR, 0, 0, DPR, 0, 0);
    // Blueprint labels: hold ~10px on screen whatever the mark's size.
    mark.style.setProperty('--bp-fs', ((10 * VB.w) / Math.max(1, mark.offsetWidth)).toFixed(2));
  }

  // Logo units → screen pixels, read from the live (tilted, shifted) mark box.
  let mrect = { left: 0, top: 0, width: 1, height: 1 };
  // hOff: how far the H stands from its home in the wordmark (px). It is zero
  // through the boot; while the H waits to be tapped it sits at the centre of
  // the screen, and everything drawn on the H (arcs, sparks, the tap target,
  // the bolt-in hole) follows it through here.
  let hOff = [0, 0];
  const toScreen = (x, y) => [mrect.left + (x / VB.w) * mrect.width + hOff[0], mrect.top + (y / VB.h) * mrect.height + hOff[1]];
  const unit = () => mrect.width / VB.w;

  /* ─────────────── Particles ─────────────── */

  let dust = [];
  let sparks = [];
  let arcs = [];
  let rings = [];

  function seedDust() {
    const n = Math.round(clamp((W * H) / 9000, 70, 220));
    dust = Array.from({ length: n }, () => ({
      x: rand(0, W), y: rand(0, H),
      vx: rand(-0.12, 0.12), vy: rand(-0.18, 0.06),
      r: rand(0.4, 1.6),
      a: rand(0.15, 0.6),
      gold: Math.random() < 0.55,
      tw: rand(0, TAU),
      target: Math.floor(rand(0, SAMPLES)),
    }));
  }

  function burst(x, y, n, opts = {}) {
    const { speed = [2, 9], spread = TAU, dir = 0, life = [500, 1300], gravity = 0.045, white = 0.35, width = [0.8, 2] } = opts;
    for (let i = 0; i < n; i++) {
      const a = dir + rand(-spread / 2, spread / 2);
      const s = rand(speed[0], speed[1]);
      sparks.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rand(life[0], life[1]), age: 0, g: gravity,
        w: rand(width[0], width[1]),
        c: Math.random() < white ? '255,250,232' : Math.random() < 0.8 ? '236,210,138' : '79,240,224',
      });
    }
  }

  // Midpoint-displacement lightning between two points.
  function jag(x1, y1, x2, y2, disp, detail = 3) {
    let pts = [[x1, y1], [x2, y2]];
    let d = disp;
    while (d > detail) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
        const nx = -(by - ay), ny = bx - ax, L = Math.hypot(nx, ny) || 1;
        const o = (Math.random() - 0.5) * d;
        next.push([(ax + bx) / 2 + (nx / L) * o, (ay + by) / 2 + (ny / L) * o], [bx, by]);
      }
      pts = next; d /= 2;
    }
    return pts;
  }

  function strokePts(g, pts) {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
  }

  function drawBolt(g, pts, intensity, scale = 1) {
    if (intensity <= 0) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = `rgba(201,168,76,${0.16 * intensity})`; g.lineWidth = 18 * scale; strokePts(g, pts);
    g.shadowColor = 'rgba(236,210,138,0.9)'; g.shadowBlur = 24 * scale;
    g.strokeStyle = `rgba(236,210,138,${0.55 * intensity})`; g.lineWidth = 5 * scale; strokePts(g, pts);
    g.shadowBlur = 0;
    g.strokeStyle = `rgba(255,253,245,${intensity})`; g.lineWidth = 1.8 * scale; strokePts(g, pts);
    g.restore();
  }

  /* ─────────────── Strike geometry (built at the moment of impact) ─────────────── */

  let strike = null;
  function buildStrike() {
    const top = toScreen(...P.top);
    const left = toScreen(...P.left);
    // Come in along the bolt's own 63.8° slant, from above the viewport.
    const ux = top[0] - left[0], uy = top[1] - left[1], L = Math.hypot(ux, uy);
    const k = (top[1] + 40) / (-uy / L);
    const sky = [top[0] + (ux / L) * k, -40];
    const spine = SPINE.map((p) => toScreen(...p));
    const bottom = spine[spine.length - 1];
    const ground = [bottom[0] - (ux / L) * (H - bottom[1] + 60) / (uy / -L) * 0.4, H + 40];
    const u = unit();
    const make = () => {
      let main = jag(sky[0], sky[1], top[0], top[1], 160 * Math.max(0.6, u * 1.6));
      for (let i = 0; i < spine.length - 1; i++) {
        main = main.concat(jag(spine[i][0], spine[i][1], spine[i + 1][0], spine[i + 1][1], 40 * u * 1.6, 2).slice(1));
      }
      main = main.concat(jag(bottom[0], bottom[1], ground[0], ground[1], 120).slice(1));
      const forks = [];
      for (let i = 0; i < 6; i++) {
        const idx = Math.floor(rand(4, main.length * 0.45));
        const [fx, fy] = main[idx];
        const a = rand(0.3, 1.25) * (Math.random() < 0.5 ? -1 : 1) + Math.PI / 2;
        const len = rand(60, 220);
        forks.push(jag(fx, fy, fx + Math.cos(a) * len, fy + Math.sin(a) * len, 60));
      }
      return { main, forks };
    };
    strike = { a: make(), b: make(), centre: toScreen(...P.centre) };
  }

  /* ─────────────── Audio (synthesised, opt-in) ─────────────── */

  // One synth, two outputs: live (AudioContext, after a gesture) and offline
  // (OfflineAudioContext, for rendering the Reel soundtrack). Every voice takes
  // an absolute start time t, so a recorded cue log replays sample-accurately.
  function createSynth(ctx, out) {
    const nb = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    function env(node, t0, a, peak, d) {
      node.gain.setValueAtTime(0.0001, t0);
      node.gain.exponentialRampToValueAtTime(peak, t0 + a);
      node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    }
    function noise(t0, dur, type, f0, f1, peak, a = 0.004) {
      const s = ctx.createBufferSource(); s.buffer = nb;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t0);
      if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      const g = ctx.createGain(); env(g, t0, a, peak, dur);
      s.connect(f).connect(g).connect(out); s.start(t0); s.stop(t0 + dur + 0.1);
    }
    function tone(t0, type, f0, f1, dur, peak, a = 0.005) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      const g = ctx.createGain(); env(g, t0, a, peak, dur);
      o.connect(g).connect(out); o.start(t0); o.stop(t0 + a + dur + 0.05);
    }
    return {
      tick(t) { tone(t, 'square', 2400, 1800, 0.03, 0.035); },
      ok(t) { tone(t, 'sine', 1320, 0, 0.07, 0.05); },
      drone(t, dur) {
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + dur);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 9;
        f.frequency.setValueAtTime(160, t); f.frequency.exponentialRampToValueAtTime(3200, t + dur);
        const oscs = [0, 7, -5].map((det) => {
          const o = ctx.createOscillator(); o.type = 'sawtooth';
          o.frequency.setValueAtTime(42, t); o.frequency.exponentialRampToValueAtTime(118, t + dur);
          o.detune.value = det; o.connect(f); o.start(t); return o;
        });
        f.connect(g).connect(out);
        return { g, oscs, t, dur };
      },
      stopDrone(d, t, hard) {
        if (!d) return;
        d.g.gain.cancelScheduledValues(t);
        // Where the ramp had got to by t (exponential from 0.0001 to 0.32).
        const k = Math.min(1, Math.max(0, (t - d.t) / d.dur));
        d.g.gain.setValueAtTime(0.0001 * Math.pow(0.32 / 0.0001, k), t);
        d.g.gain.exponentialRampToValueAtTime(0.0001, t + (hard ? 0.02 : 0.25));
        d.oscs.forEach((o) => o.stop(t + 0.3));
      },
      strike(t) {
        noise(t, 0.09, 'highpass', 2200, 0, 0.9, 0.001);          // crack
        noise(t + 0.01, 2.6, 'lowpass', 7000, 140, 0.75, 0.01);    // thunder body
        noise(t + 0.18, 1.8, 'bandpass', 400, 90, 0.35, 0.05);     // roll
        tone(t, 'sine', 96, 26, 1.6, 0.95, 0.004);                 // sub drop
        tone(t, 'triangle', 196, 98, 0.5, 0.2, 0.002);
      },
      crackle(t) { for (let i = 0; i < 4; i++) noise(t + i * rand(0.01, 0.03), 0.03, 'highpass', 3500, 0, rand(0.05, 0.14), 0.001); },
      chime(t) { [659.25, 987.77, 1318.5, 1975.5].forEach((f, i) => tone(t + i * 0.06, 'sine', f, 0, 2.2 - i * 0.3, 0.07 - i * 0.012, 0.01)); },
      land(t, i) { tone(t, 'sine', 520 + i * 70, 260, 0.12, 0.05); },
    };
  }

  function makeMaster(ctx) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    const master = ctx.createGain(); master.gain.value = 0.8;
    master.connect(comp).connect(ctx.destination);
    return master;
  }

  const Audio = (() => {
    let ctx = null, synth = null, drone = null, on = false;
    // In capture mode the recorder supplies a log; every cue is noted with its
    // timeline time whether or not live sound is on.
    const log = (name, ...args) => { if (window.__H1_AUDIO_LOG) window.__H1_AUDIO_LOG.push([name, clock / SPEED, ...args]); };
    function ensure() {
      if (ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      synth = createSynth(ctx, makeMaster(ctx));
    }
    const live = () => on && ctx;
    return {
      get on() { return on; },
      set(v) {
        on = v;
        if (on) { ensure(); ctx && ctx.resume(); }
        else this.stopDrone(true);
      },
      tick() { log('tick'); if (live()) synth.tick(ctx.currentTime); },
      ok() { log('ok'); if (live()) synth.ok(ctx.currentTime); },
      startDrone(dur) {
        log('drone', dur);
        if (!live() || drone) return;
        drone = synth.drone(ctx.currentTime, dur);
      },
      stopDrone(hard) {
        log('stopDrone', !!hard);
        if (!drone || !ctx) return;
        synth.stopDrone(drone, ctx.currentTime, hard);
        drone = null;
      },
      strike() { log('strike'); if (live()) synth.strike(ctx.currentTime); },
      crackle() { log('crackle'); if (live()) synth.crackle(ctx.currentTime); },
      chime() { log('chime'); if (live()) synth.chime(ctx.currentTime); },
      land(i) { log('land', i); if (live()) synth.land(ctx.currentTime, i); },
    };
  })();

  // Render a recorded cue log to a 48 kHz stereo WAV (base64), for the Reel.
  async function renderAudio(events, seconds, offsetMs = 0) {
    const sr = 48000;
    const octx = new OfflineAudioContext(2, Math.ceil(sr * seconds), sr);
    const syn = createSynth(octx, makeMaster(octx));
    let d = null;
    const at = (ms) => Math.max(0, (ms - offsetMs) / 1000);
    for (const [name, ms, a] of events) {
      const t = at(ms);
      if (t >= seconds) continue;
      if (name === 'drone') { if (!d) d = syn.drone(t, a); }
      else if (name === 'stopDrone') { syn.stopDrone(d, t, a); d = null; }
      else if (name === 'land') syn.land(t, a);
      else if (syn[name]) syn[name](t);
    }
    const buf = await octx.startRendering();
    // 16-bit PCM WAV
    const ch = [buf.getChannelData(0), buf.getChannelData(1)], n = buf.length;
    const view = new DataView(new ArrayBuffer(44 + n * 4));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); view.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
    view.setUint32(24, sr, true); view.setUint32(28, sr * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, n * 4, true);
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) { const v = Math.max(-1, Math.min(1, ch[c][i])); view.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
    const bytes = new Uint8Array(view.buffer);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  const SOUND_KEY = 'h1boot:sound';
  function setSound(v) {
    Audio.set(v);
    soundBtn?.setAttribute('aria-pressed', String(v));
    if (soundLbl) soundLbl.textContent = v ? 'Sound on' : 'Sound off';
    try { localStorage.setItem(SOUND_KEY, v ? '1' : '0'); } catch (_) {}
    if (v && clock > T.charge0 && clock < T.strike) Audio.startDrone((T.strike - clock) / 1000 / SPEED);
  }
  soundBtn?.addEventListener('click', () => setSound(!Audio.on));
  // Browsers only allow audio after a gesture: remember the wish and arm on first touch.
  let wantSound = false;
  try { wantSound = localStorage.getItem(SOUND_KEY) === '1'; } catch (_) {}
  if (wantSound) {
    soundBtn?.setAttribute('aria-pressed', 'true'); if (soundLbl) soundLbl.textContent = 'Sound on';
    const arm = () => { if (!Audio.on) setSound(true); };
    window.addEventListener('pointerdown', arm, { once: true });
    window.addEventListener('keydown', arm, { once: true });
  }

  /* ─────────────── Text scramble ─────────────── */

  const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>=+*·';
  function scramble(el, text, dur = 700, instant = false) {
    if (instant || reduceMotion) { el.textContent = text; return; }
    const t0 = performance.now();
    const step = (now) => {
      const p = clamp((now - t0) / (dur / SPEED));
      const n = Math.floor(p * text.length);
      let out = text.slice(0, n);
      for (let i = n; i < text.length; i++) out += text[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      el.textContent = out;
      if (p < 1) requestAnimationFrame(step); else el.textContent = text;
    };
    requestAnimationFrame(step);
  }

  /* ─────────────── Timeline ─────────────── */

  let clock = 0;           // ms on the boot timeline
  let last = 0;            // last rAF timestamp
  let running = false;
  let fired = new Set();
  let ready = false;
  let exiting = null;      // exit animation state
  let homing = false;      // tapped: the H is gliding home before it bolts in
  let soloP = 0, soloTo = 0; // 0 = H at home, 1 = H alone at the centre
  const GLIDE = 950;
  let idle = { nextArc: 0, nextSheen: 0 };
  let tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  let exitTimer = 0;

  const cues = [];
  const cue = (at, id, fn) => cues.push({ at, id, fn });

  cue(T.power, 'power', (instant) => { root.classList.add('is-power'); if (!instant) root.classList.add('is-scan'); });
  cue(T.console, 'console', () => root.classList.add('is-console'));
  cue(T.guides, 'guides', () => root.classList.add('is-guides'));
  LOG.forEach(([text, on, done, final], i) => {
    cue(on, `log-on-${i}`, (instant) => {
      const r = logRows[i];
      r.li.classList.add('is-on');
      scramble(r.t, text, 420, instant);
      r.s.className = 's is-wait';
      if (!instant) Audio.tick();
    });
    cue(done, `log-done-${i}`, (instant) => {
      const r = logRows[i];
      r.s.className = `s ${final ? 'is-ready' : 'is-ok'}`;
      r.s.textContent = final || 'OK';
      if (!instant && !final) Audio.ok();
    });
  });
  cue(T.charge0, 'charge', (instant) => {
    root.classList.add('is-charging');
    if (!instant) Audio.startDrone((T.strike - T.charge0) / 1000 / SPEED);
  });
  cue(T.hush, 'hush', (instant) => { if (!instant) root.classList.add('is-hush'); });
  cue(T.strike, 'strike', (instant) => {
    root.classList.remove('is-hush');
    root.classList.add('is-struck');
    Audio.stopDrone(true);
    if (instant) return;
    buildStrike();
    Audio.strike();
    // Ignite the outline: sparks thrown off every edge of the bolt.
    const u = unit();
    for (let i = 0; i < SAMPLES; i += 3) {
      const [x, y] = toScreen(...outline[i]);
      const [cx, cy] = strike.centre;
      burst(x, y, 2, { dir: Math.atan2(y - cy, x - cx), spread: 1.1, speed: [3, 14 * Math.max(0.6, u * 1.4)], life: [600, 1500] });
    }
    rings.push({ t: 0, delay: 0, c: '236,210,138', w: 22 }, { t: 0, delay: 110, c: '79,240,224', w: 8 }, { t: 0, delay: 260, c: '201,168,76', w: 4 });
    dust.forEach((d) => {
      const [cx, cy] = strike.centre;
      const a = Math.atan2(d.y - cy, d.x - cx);
      const s = rand(6, 18);
      d.vx = Math.cos(a) * s; d.vy = Math.sin(a) * s;
    });
    announce.textContent = 'Hero One.';
  });
  cue(T.letters, 'letters', (instant) => {
    root.classList.add('is-letters');
    if (instant) return;
    letters.forEach((el, i) => {
      setTimeout(() => {
        if (!running) return;
        const r = el.getBoundingClientRect();
        burst(r.left + r.width / 2, r.bottom - r.height * 0.1, 14, { dir: -Math.PI / 2, spread: 2.2, speed: [1, 4.5], life: [300, 700], gravity: 0.08, width: [0.6, 1.4] });
        Audio.land(i);
      }, (420 + i * 85) / SPEED);
    });
  });
  cue(T.caption, 'caption', (instant) => {
    root.classList.add('is-caption');
    $$('[data-scramble]').forEach((el, i) => {
      const go = () => scramble(el, el.dataset.scramble, 900, instant);
      instant ? go() : setTimeout(go, (i * 260) / SPEED);
    });
    if (!instant) { root.classList.add('is-sheen'); Audio.chime(); }
  });
  cue(T.ready, 'ready', (instant) => {
    root.classList.add('is-ready', 'is-solo');
    ready = true;
    soloTo = 1;
    idle.nextArc = clock + 1800;
    idle.nextSheen = clock + T.sheenEvery;
    announce.textContent = 'Hero One is ready. Press the H to enter.';
    if (AUTO_EXIT) exitTimer = setTimeout(() => exit(), (instant ? 900 : 1700) / SPEED);
    else requestAnimationFrame(() => root.querySelector('[data-enter]')?.focus({ preventScroll: true }));
  });
  cues.sort((a, b) => a.at - b.at);

  function runCues(instantBelow = -1) {
    for (const c of cues) {
      if (c.at <= clock && !fired.has(c.id)) {
        fired.add(c.id);
        c.fn(c.at < instantBelow);
      }
    }
  }

  /* ─────────────── Render ─────────────── */

  function render(dt) {
    const t = clock;
    mrect = mark.getBoundingClientRect();
    const u = unit();
    // The H glides between home and the centre of the screen.
    soloP = soloTo ? Math.min(1, soloP + dt / GLIDE) : Math.max(0, soloP - dt / GLIDE);
    {
      const g = easeInOut(soloP);
      const hx = mrect.left + (264 / VB.w) * mrect.width;
      hOff = [(W / 2 - hx) * g, 0];   // across to the centre, level with the wordmark (which is centred)
      glyphH.style.translate = g ? `${hOff[0].toFixed(2)}px ${hOff[1].toFixed(2)}px` : '';
    }
    if (homing && soloP === 0) {
      // Home: now the full bolt-in.
      homing = false;
      exiting = { start: clock, struck: false, bolt: null };
      Audio.startDrone(X.strike / 1000 / SPEED);
    }
    if (hBtn) {
      const [x0, y0] = toScreen(0, 0), [x1, y1] = toScreen(528, 960);
      hBtn.style.left = `${x0.toFixed(1)}px`; hBtn.style.top = `${y0.toFixed(1)}px`;
      hBtn.style.width = `${(x1 - x0).toFixed(1)}px`; hBtn.style.height = `${(y1 - y0).toFixed(1)}px`;
    }

    // HUD clock
    const ms = Math.floor(t), mm = Math.floor(ms / 60000), ss = Math.floor((ms % 60000) / 1000), mss = ms % 1000;
    if (tcEl) tcEl.textContent = `T+${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(mss).padStart(3, '0')}`;
    if (frameEl) frameEl.textContent = String(Math.floor(t / (1000 / 60))).padStart(4, '0');

    // Progress & charge meters
    const pct = Math.round(easeInOut(prog(t, 0, T.ready)) * 100);
    if (pctEl) pctEl.textContent = `${pct}%`;
    pctBar?.style.setProperty('--v', pct / 100);
    const charge = easeIn(prog(t, T.charge0, T.charge1));
    const gv = t >= T.strike ? 1.21 : charge * 1.21 + (charge > 0 && charge < 1 ? rand(-0.015, 0.015) : 0);
    if (chargeEl) chargeEl.textContent = `${Math.max(0, gv).toFixed(2)} GV`;
    chargeBar?.style.setProperty('--v', t >= T.strike ? 1 : charge);

    // Trace
    const tp = easeInOut(prog(t, T.trace0, T.trace1));
    const off = pathLen * (1 - tp);
    tracePaths.forEach((p) => { p.style.strokeDashoffset = off; });

    // Charge pulses along the outline
    if (t >= T.charge0 && t < T.strike) {
      const k = prog(t, T.charge0, T.charge1);
      pulsePath.style.opacity = String(0.35 + 0.65 * k);
      pulsePath.style.strokeDasharray = `${lerp(10, 34, k)} ${lerp(115, 70, k)}`;
      pulsePath.style.strokeDashoffset = String(-((t - T.charge0) * lerp(0.25, 1.6, k)));
      tracePaths[1].style.stroke = t >= T.hush ? '#ffffff' : '';
    } else if (t < T.charge0) {
      pulsePath.style.opacity = '0';
    }

    // Screen shake
    let shake = 0;
    if (t >= T.charge0 && t < T.strike) shake = easeIn(prog(t, T.charge0, T.strike)) * 2.2;
    if (t >= T.strike) shake = 16 * Math.exp(-(t - T.strike) / 150);
    if (reduceMotion) shake = 0;
    stage.style.setProperty('--shx', `${(rand(-1, 1) * shake).toFixed(2)}px`);
    stage.style.setProperty('--shy', `${(rand(-1, 1) * shake).toFixed(2)}px`);

    // Strike: flash, cast reveal, chromatic split
    const st = t - T.strike;
    if (st >= 0 && st < 1200 && strike) {
      const restrike = st > 110 && st < 200 ? 0.75 : 0;
      flash.style.opacity = String(clamp(0.92 * Math.exp(-st / 110) + restrike * Math.exp(-(st - 110) / 60)));
      const rp = easeOut(prog(st, 0, 220));
      const m = `linear-gradient(172deg, #000 ${rp * 130 - 18}%, transparent ${rp * 130}%)`;
      glyphH.style.webkitMaskImage = m; glyphH.style.maskImage = m;
      const ab = 7 * Math.exp(-st / 140), br = 1 + 2.4 * Math.exp(-st / 240);
      mark.style.filter = `brightness(${br.toFixed(3)}) drop-shadow(${ab.toFixed(2)}px 0 0 rgba(255,102,95,.55)) drop-shadow(${(-ab).toFixed(2)}px 0 0 rgba(79,240,224,.55))`;
    } else if (st >= 1200 && mark.style.filter) {
      mark.style.filter = ''; flash.style.opacity = '0';
      glyphH.style.webkitMaskImage = ''; glyphH.style.maskImage = '';
    }

    // The wordmark holds still: once ready, only the H moves (its heartbeat, in CSS).

    drawBack(t, dt, u);
    drawFront(t, dt, u);
  }

  function drawBack(t, dt, u) {
    gB.clearRect(0, 0, W, H);
    const [cx, cy] = toScreen(...P.centre);
    const k = dt / 16.67;
    const charge = t >= T.charge0 && t < T.strike ? easeIn(prog(t, T.charge0, T.strike)) : 0;
    const intro = prog(t, 0, 900);

    // Signal field: a slowly turning mesh of rays around the bolt (333BI motif).
    const meshIn = t >= T.strike ? easeOut(prog(t, T.strike + 200, T.ready + 600)) : charge * 0.35;
    if (meshIn > 0) {
      const N = 120, R0 = mrect.height * 0.62, amp = mrect.height * 0.22;
      gB.save();
      gB.globalCompositeOperation = 'lighter';
      for (const [col, ph, alpha] of [['79,240,224', 0, 0.085], ['201,168,76', 2.1, 0.11]]) {
        gB.beginPath();
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * TAU + t / 9000 + ph * 0.1;
          const n = Math.sin(i * 0.7 + t / 900 + ph) * 0.5 + Math.sin(i * 1.9 - t / 1300 + ph) * 0.35 + Math.sin(i * 4.3 + t / 700) * 0.15;
          const r = R0 + n * amp * (0.7 + charge * 0.6);
          const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.92;
          i ? gB.lineTo(x, y) : gB.moveTo(x, y);
          if (i % 2 === 0) { gB.moveTo(cx + Math.cos(a) * R0 * 0.55, cy + Math.sin(a) * R0 * 0.5); gB.lineTo(x, y); }
        }
        gB.strokeStyle = `rgba(${col},${alpha * meshIn})`;
        gB.lineWidth = 0.7;
        gB.stroke();
      }
      gB.restore();
    }

    // Shockwave rings
    for (const r of rings) {
      r.t += dt;
      const p = prog(r.t - r.delay, 0, 1100);
      if (p <= 0 || p >= 1) continue;
      const maxR = Math.hypot(W, H) * 0.75;
      gB.beginPath();
      gB.arc(cx, cy, easeOut(p) * maxR, 0, TAU);
      gB.strokeStyle = `rgba(${r.c},${(1 - p) * 0.55})`;
      gB.lineWidth = r.w * (1 - p) + 0.5;
      gB.stroke();
    }
    rings = rings.filter((r) => r.t - r.delay < 1100);

    // Bloom behind the mark after impact
    const st = t - T.strike;
    if (st > 0) {
      const b = st < 1400 ? Math.exp(-st / 450) * 0.9 + 0.12 : 0.12 + Math.sin(t / 1400) * 0.02;
      const R = mrect.height * (0.9 + (st < 1400 ? (1 - Math.exp(-st / 300)) * 0.6 : 0.6));
      const grd = gB.createRadialGradient(cx, cy, 0, cx, cy, R);
      grd.addColorStop(0, `rgba(236,210,138,${b * 0.55})`);
      grd.addColorStop(0.35, `rgba(201,168,76,${b * 0.22})`);
      grd.addColorStop(1, 'rgba(201,168,76,0)');
      gB.fillStyle = grd;
      gB.fillRect(cx - R, cy - R, R * 2, R * 2);
    }

    // Dust
    gB.save();
    gB.globalCompositeOperation = 'lighter';
    const hush = t >= T.hush && t < T.strike;
    for (const d of dust) {
      if (charge > 0 && !hush) {
        const [tx, ty] = toScreen(...outline[d.target]);
        const dx = tx - d.x, dy = ty - d.y, dist = Math.hypot(dx, dy) || 1;
        const f = charge * charge * 0.9;
        d.vx += (dx / dist) * f * k + (-dy / dist) * f * 0.5 * k;
        d.vy += (dy / dist) * f * k + (dx / dist) * f * 0.5 * k;
      }
      const drag = t >= T.strike && t < T.strike + 2000 ? 0.94 : charge > 0 ? 0.9 : 0.995;
      d.vx *= Math.pow(drag, k); d.vy *= Math.pow(drag, k);
      if (t >= T.strike + 1500 || t < T.charge0) {
        // settle back into a slow drift
        d.vx += (rand(-0.02, 0.02)) * k; d.vy += (rand(-0.025, 0.015)) * k;
        const sp = Math.hypot(d.vx, d.vy);
        if (sp > 0.35) { d.vx *= 0.97; d.vy *= 0.97; }
      }
      d.x += d.vx * k; d.y += d.vy * k;
      if (d.x < -20) d.x = W + 20; else if (d.x > W + 20) d.x = -20;
      if (d.y < -20) d.y = H + 20; else if (d.y > H + 20) d.y = -20;
      d.tw += 0.03 * k;
      const a = d.a * intro * (0.6 + 0.4 * Math.sin(d.tw)) * (hush ? 0.15 : 1) * (1 + charge * 1.5);
      gB.fillStyle = d.gold ? `rgba(236,210,138,${a})` : `rgba(79,240,224,${a * 0.8})`;
      gB.beginPath(); gB.arc(d.x, d.y, d.r * (1 + charge), 0, TAU); gB.fill();
    }
    gB.restore();
  }

  function drawFront(t, dt, u) {
    gF.clearRect(0, 0, W, H);
    const k = dt / 16.67;

    // Pen of light while tracing
    if (t > T.trace0 && t < T.trace1 + 120) {
      const tp = easeInOut(prog(t, T.trace0, T.trace1));
      const pt = tracePaths[0].getPointAtLength(tp * pathLen);
      const [x, y] = toScreen(pt.x, pt.y);
      const fade = 1 - prog(t, T.trace1, T.trace1 + 120);
      const g = gF.createRadialGradient(x, y, 0, x, y, 26);
      g.addColorStop(0, `rgba(255,252,240,${0.95 * fade})`);
      g.addColorStop(0.25, `rgba(236,210,138,${0.55 * fade})`);
      g.addColorStop(1, 'rgba(236,210,138,0)');
      gF.fillStyle = g; gF.fillRect(x - 26, y - 26, 52, 52);
      if (Math.random() < 0.7 * k) burst(x, y, 1, { speed: [0.5, 2.6], life: [250, 600], gravity: 0.06, width: [0.6, 1.2] });
      // Coordinate tag riding with the pen
      gF.font = '500 10px "IBM Plex Mono", monospace';
      gF.fillStyle = `rgba(79,240,224,${0.75 * fade})`;
      gF.fillText(`${pt.x.toFixed(0).padStart(3, '0')},${pt.y.toFixed(0).padStart(3, '0')}`, x + 14, y - 10);
    }

    // Arcs crawling the edges during charge, and now and then once idle
    const charging = t >= T.charge0 && t < T.strike;
    if (charging) {
      const c = prog(t, T.charge0, T.charge1);
      if (Math.random() < (0.12 + c * 0.75) * k) spawnArc(c);
    }
    if (ready && !exiting && t >= idle.nextArc) {
      const n = Math.random() < 0.4 ? 2 : 1;
      for (let i = 0; i < n; i++) spawnArc(0.4);
      Audio.crackle();
      idle.nextArc = t + rand(2600, 5200);
    }
    if (ready && !exiting && t >= idle.nextSheen) {
      root.classList.remove('is-sheen'); void root.offsetWidth; root.classList.add('is-sheen');
      idle.nextSheen = t + T.sheenEvery;
    }
    for (const a of arcs) {
      a.age += dt;
      const life = 1 - a.age / a.life;
      if (life <= 0) continue;
      if (Math.random() < 0.5) a.pts = jag(...a.p1, ...a.p2, a.disp);
      drawBolt(gF, a.pts, life * a.i, 0.45);
    }
    arcs = arcs.filter((a) => a.age < a.life);

    // The strike itself: hit, dark gap, re-strike, decay
    const st = t - T.strike;
    if (strike && st >= 0 && st < 520) {
      let I = 0, which = strike.a;
      if (st < 70) I = 1;
      else if (st < 110) I = 0.12;
      else if (st < 200) { I = 1; which = strike.b; }
      else I = Math.exp(-(st - 200) / 110);
      const s = Math.max(0.8, u * 2.2);
      drawBolt(gF, which.main, I, s);
      which.forks.forEach((f) => drawBolt(gF, f, I * 0.55, s * 0.6));
    }

    // Sparks
    gF.save();
    gF.globalCompositeOperation = 'lighter';
    gF.lineCap = 'round';
    for (const s of sparks) {
      s.age += dt;
      s.vx *= Math.pow(0.975, k); s.vy = s.vy * Math.pow(0.975, k) + s.g * k;
      s.x += s.vx * k; s.y += s.vy * k;
      const life = 1 - s.age / s.life;
      if (life <= 0) continue;
      gF.strokeStyle = `rgba(${s.c},${life})`;
      gF.lineWidth = s.w;
      gF.beginPath(); gF.moveTo(s.x, s.y); gF.lineTo(s.x - s.vx * 2.2, s.y - s.vy * 2.2); gF.stroke();
    }
    gF.restore();
    sparks = sparks.filter((s) => s.age < s.life);

    // Exit: a burning edge along the wipe
    if (exiting) drawExit(dt);
  }

  function spawnArc(c) {
    const i = Math.floor(rand(0, SAMPLES));
    const j = (i + Math.floor(rand(4, 18 + c * 30))) % SAMPLES;
    const p1 = toScreen(...outline[i]), p2 = toScreen(...outline[j]);
    const disp = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 0.6 + 10;
    arcs.push({ p1, p2, disp, pts: jag(...p1, ...p2, disp), age: 0, life: rand(90, 200), i: 0.5 + c * 0.5 });
  }

  /* ─────────────── Loop ─────────────── */

  let gen = 0;
  function frame(now, g) {
    if (!running || g !== gen) return;
    // The timeline follows wall time (so a slow device still lands on cue);
    // physics steps are capped so particles never teleport.
    const dt = Math.min(250, Math.max(0, now - last)) * SPEED;
    last = now;
    clock += dt;
    try {
      runCues();
      render(Math.min(dt, 50));
    } catch (err) {
      // Never leave the site covered: on any failure, hand over immediately.
      console.error('[HeroOneBoot]', err);
      finish();
      return;
    }
    requestAnimationFrame((n) => frame(n, g));
  }

  /* ─────────────── Control ─────────────── */

  function reset() {
    clearTimeout(exitTimer);
    fired = new Set(); ready = false; exiting = null; strike = null;
    homing = false; soloP = 0; soloTo = 0; hOff = [0, 0]; glyphH.style.translate = '';
    sparks = []; arcs = []; rings = [];
    root.classList.remove(...[...root.classList].filter((c) => c.startsWith('is-')));
    root.style.clipPath = ''; glyphH.style.filter = '';
    mark.style.filter = ''; flash.style.opacity = '0';
    glyphH.style.maskImage = ''; glyphH.style.webkitMaskImage = '';
    tracePaths[1].style.stroke = '';
    logRows.forEach((r) => { r.li.className = r.final ? 'is-final' : ''; r.t.textContent = ''; r.s.textContent = ''; r.s.className = 's'; });
    $$('[data-scramble]').forEach((el) => { el.textContent = ''; });
    announce.textContent = 'Hero One is starting.';
  }

  async function play(at = 0) {
    reset();
    root.hidden = false;
    html.classList.add('h1boot-lock', 'h1boot-hold');
    resize();
    seedDust();
    // Wait for the mark and type, but never longer than 1.5 s.
    const myGen = ++gen;
    const img = new Image(); img.src = H_SRC;
    await Promise.race([
      Promise.all([img.decode().catch(() => {}), document.fonts ? document.fonts.ready : null]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
    if (myGen !== gen) return;
    requestAnimationFrame(() => root.classList.add('is-live'));
    clock = reduceMotion ? T.ready : at;
    if (clock > 0) {
      // Land on a consistent frame: fire everything earlier without effects.
      runCues(clock + 1);
      if (clock >= T.strike) dust.forEach((d) => { d.vx = rand(-0.1, 0.1); d.vy = rand(-0.1, 0.1); });
    }
    if (clock >= T.letters) letters.forEach((el) => { el.style.transitionDelay = '0ms'; requestAnimationFrame(() => (el.style.transitionDelay = '')); });
    running = true;
    last = performance.now();
    requestAnimationFrame((now) => frame(now, myGen));
  }

  function skip() {
    if (ready || exiting) return;
    Audio.stopDrone(false);
    sparks = []; arcs = [];
    root.classList.remove('is-hush');
    mark.style.filter = ''; flash.style.opacity = '0';
    glyphH.style.maskImage = ''; glyphH.style.webkitMaskImage = '';
    clock = T.ready;
    runCues(T.ready + 1);
    dust.forEach((d) => { d.vx = rand(-0.1, 0.1); d.vy = rand(-0.1, 0.1); });
  }

  // Bolt in: the H charges, lightning strikes it, and the site appears through
  // an H-shaped hole that tears open until it fills the screen.
  const X = { strike: 440, hold: 640, done: 1500 };

  function exit() {
    if (exiting || homing || !running) return;
    if (!ready) skip();
    clearTimeout(exitTimer);
    root.classList.add('is-exiting');    // the pump stops and the H stops taking taps
    root.classList.remove('is-solo');    // "ero One" lights up as the H returns
    announce.textContent = 'Entering Hero One.';
    if (reduceMotion) { finish(); return; }
    soloTo = 0;
    homing = true;                       // render() starts the bolt-in once the H is home
  }

  function drawExit(dt) {
    const e = clock - exiting.start;
    const k1 = dt / 16.67;
    const shakeTo = (v) => {
      stage.style.setProperty('--shx', `${(rand(-1, 1) * v).toFixed(2)}px`);
      stage.style.setProperty('--shy', `${(rand(-1, 1) * v).toFixed(2)}px`);
    };

    if (e < X.strike) {
      // Charge: the H goes white-hot, arcs crawl its edges, the screen trembles.
      const c = easeIn(prog(e, 0, X.strike));
      glyphH.style.filter = `brightness(${(1 + c * 1.7).toFixed(3)}) drop-shadow(0 0 ${(6 + c * 34).toFixed(1)}px rgba(255,236,170,${(0.4 + c * 0.6).toFixed(2)}))`;
      if (Math.random() < (0.3 + c * 1.2) * k1) spawnArc(0.5 + c * 0.5);
      if (Math.random() < 0.6 * k1) {
        const [x, y] = toScreen(...outline[Math.floor(rand(0, SAMPLES))]);
        burst(x, y, 1, { speed: [0.5, 2.5], life: [200, 500], gravity: -0.02, width: [0.6, 1.2] });
      }
      shakeTo(c * 4);
      return;
    }

    const s = e - X.strike;
    const [cx, cy] = toScreen(...H_CORE.c);
    if (!exiting.struck) {
      exiting.struck = true;
      buildStrike(); exiting.bolt = strike;
      Audio.stopDrone(true); Audio.strike();
      html.classList.remove('h1boot-hold');   // the page's own entrance plays as it bolts in
      glyphH.style.filter = '';
      const u = unit();
      for (let i = 0; i < SAMPLES; i += 2) {
        const [x, y] = toScreen(...outline[i]);
        burst(x, y, 2, { dir: Math.atan2(y - cy, x - cx), spread: 0.9, speed: [3, 16 * Math.max(0.6, u * 1.4)], life: [500, 1300] });
      }
      rings.push({ t: 0, delay: 0, c: '255,250,232', w: 26 }, { t: 0, delay: 90, c: '79,240,224', w: 8 }, { t: 0, delay: 200, c: '201,168,76', w: 4 });
    }

    // The strike: hit, dark gap, re-strike, decay; with the flash and a hard shake.
    if (s < 520) {
      let I = 0, which = exiting.bolt.a;
      if (s < 70) I = 1;
      else if (s < 110) I = 0.12;
      else if (s < 200) { I = 1; which = exiting.bolt.b; }
      else I = Math.exp(-(s - 200) / 110);
      const sc = Math.max(0.8, unit() * 2.2);
      drawBolt(gF, which.main, I, sc);
      which.forks.forEach((f) => drawBolt(gF, f, I * 0.55, sc * 0.6));
    }
    flash.style.opacity = String(clamp(0.85 * Math.exp(-s / 90) + (s > 110 && s < 200 ? 0.55 : 0) * Math.exp(-(s - 110) / 60)));
    shakeTo(18 * Math.exp(-s / 170));

    // The hole: exactly the H at first (the gold becomes a window onto the
    // site), then it tears open — slow, then explosive — until it fills the screen.
    const K = (Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) / Math.max(1, H_CORE.r * unit())) * 1.1;
    const p = prog(s, X.hold - X.strike, X.done - X.strike);
    const k = Math.exp(Math.log(K) * Math.pow(p, 2.4));
    const pts = H_PTS.map(([x, y]) => { const [sx, sy] = toScreen(x, y); return [cx + (sx - cx) * k, cy + (sy - cy) * k]; });
    const d = 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';
    root.style.clipPath = `path(evenodd, "M-10 -10H${W + 10}V${H + 10}H-10Z ${d}")`;

    // Its burning rim, throwing sparks outward as it grows.
    const heat = 1 - p * 0.35;
    gF.save();
    gF.globalCompositeOperation = 'lighter';
    gF.lineJoin = 'round';
    gF.shadowColor = 'rgba(236,210,138,1)'; gF.shadowBlur = 26 + k * 0.6;
    gF.strokeStyle = `rgba(236,210,138,${(0.8 * heat).toFixed(3)})`; gF.lineWidth = 7;
    gF.stroke(new Path2D(d));
    gF.shadowBlur = 8;
    gF.strokeStyle = `rgba(255,250,232,${heat.toFixed(3)})`; gF.lineWidth = 2.2;
    gF.stroke(new Path2D(d));
    gF.restore();
    const n = Math.round((2 + p * 10) * k1);
    for (let i = 0; i < n; i++) {
      const j = Math.floor(rand(0, pts.length)), a = pts[j], b = pts[(j + 1) % pts.length], f = rand();
      const x = lerp(a[0], b[0], f), y = lerp(a[1], b[1], f);
      if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
      burst(x, y, 1, { dir: Math.atan2(y - cy, x - cx), spread: 0.8, speed: [3, 10 + p * 14], life: [300, 800], gravity: 0.05 });
    }

    if (s >= X.done - X.strike) finish();
  }

  function finish() {
    if (root.hidden) return;
    running = false;
    clearTimeout(exitTimer);
    Audio.stopDrone(true);
    const hadFocus = root.contains(document.activeElement);
    root.hidden = true;
    root.style.clipPath = ''; glyphH.style.filter = ''; flash.style.opacity = '0';
    html.classList.remove('h1boot-lock', 'h1boot-hold', 'h1boot-on');
    try { sessionStorage.setItem('h1boot:done', '1'); } catch (_) {}
    if (focusTarget) focusTarget.focus({ preventScroll: true });
    else if (hadFocus) document.activeElement.blur();
    window.dispatchEvent(new CustomEvent('heroone:boot-complete'));
    if (GATED) teardown();
  }

  /* ─────────────── Input ─────────────── */

  // With auto-exit on, "Skip" means "take me to the site", not "show me the end".
  const skipOrLeave = () => (AUTO_EXIT ? exit() : skip());
  root.querySelector('[data-skip]')?.addEventListener('click', skipOrLeave);
  root.querySelector('[data-enter]')?.addEventListener('click', exit);
  root.querySelector('[data-replay]')?.addEventListener('click', () => { running = false; play(0); });
  document.querySelector('[data-replay-site]')?.addEventListener('click', () => play(0));

  const onKey = (e) => {
    if (root.hidden) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' || (e.key === ' ' && !ready)) { e.preventDefault(); ready ? exit() : skipOrLeave(); }
    else if (ready && ((e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') || e.key === 'h' || e.key === 'H')) { e.preventDefault(); exit(); }
  };
  const onMove = (e) => {
    if (!ready) return;
    tilt.tx = (e.clientX / W) * 2 - 1;
    tilt.ty = (e.clientY / H) * 2 - 1;
  };
  const onResize = () => { resize(); seedDust(); };
  window.addEventListener('keydown', onKey);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });

  // Stop everything and let go of the page (after exit on a gated page, or
  // when a page-swapping site navigates away mid-boot).
  function teardown() {
    running = false; gen++;
    clearTimeout(exitTimer);
    Audio.stopDrone(true);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('resize', onResize);
    html.classList.remove('h1boot-lock', 'h1boot-hold', 'h1boot-on');
    root.remove();
  }
  if (GATED) (window.__heroCleanup = window.__heroCleanup || []).push(teardown);

  window.HeroOneBoot = { play, skip, exit, renderAudio, get clock() { return clock; } };

  if (ONCE) {
    let done = false;
    try { done = sessionStorage.getItem('h1boot:done') === '1'; } catch (_) {}
    if (done) { GATED ? teardown() : (root.hidden = true); return; }
  }
  play(START_AT);
})();
