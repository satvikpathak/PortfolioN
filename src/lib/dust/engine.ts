/**
 * The footer wordmark's dust: Northstar's landing-page particle engine (Satvik Pathak's own project), ported.
 * Changed: it lives in a canvas over the footer (canvas-local coordinates, not the viewport), there is no dock, the
 * wordmark is drawn in silver (setStyle), and it pauses while off screen (setVisible) as well as while the tab is
 * hidden. The footer uses it without the intro: the letters are solid from the start, dust only under the pointer.
 *
 *   1. Intro (optional): grains leave seven edge streams of the footer, travel along them, then spring into the wordmark's
 *      pixels; the grain solidifies into crisp type.
 *   2. Rest: the wordmark is one crisp quad. The pointer (or a finger) is a brush: grains under it are pushed out and
 *      swirl, then spring back home. When nothing moves the engine sleeps (no simulation, no draw calls).
 *
 * The simulation runs on the CPU in typed arrays and the GPU only draws. It advances in fixed steps whatever the
 * display rate, each frame drawn blended between the last two steps. The grain count adapts down if the engine's own
 * work per frame stays too slow. `destroy()` removes every listener and frees the GL context.
 */
import { PARTICLE_CONFIG as C } from "./config";
import { createNoise2D, mulberry32 } from "./noise";
import { createFixedStepper } from "./clock";
import { buildTrail, createState, emptyBrush, MODE, stepFree, stepParticle, type PointerSample, type ParticleState } from "./physics";
import { Renderer } from "./renderer";
import { boundsOf, rasterizeText, sampleTargets, type Box } from "./sampler";
import { buildStreams, type Stream } from "./streams";
import { INTRO_END, smoothstep, solidProgress } from "./timeline";

export interface DustOptions {
  /** The canvas over the footer (its CSS box is the stage the streams cross). */
  canvas: HTMLCanvasElement;
  /** The wordmark element: one block child per line. */
  wordmark: HTMLElement;
  /** Play the intro once start() is called (false = start settled). */
  intro: boolean;
  /** The first look (setStyle changes it). */
  style: DustStyle;
  /** Called once the intro has ended (or was skipped). */
  onSettled?: () => void;
  /** Called once if the GPU context is lost; the engine has stopped by then. */
  onLost?: () => void;
}

export interface DustStyle {
  /** The letters' vertical gradient, top to bottom (CSS colours). */
  stops: readonly (readonly [number, string])[];
  /** Loose grains, 0..1 rgb. */
  grain: [number, number, number];
}

export interface DustEngine {
  /** Repaint in a new style at once (same frame: a theme switch shows no old colours). */
  setStyle(style: DustStyle): void;
  /** Begin the intro (no-op once begun). */
  start(): void;
  /** On screen or not: off screen nothing runs. */
  setVisible(on: boolean): void;
  /** Re-measure after a layout change (the footer moved or resized). */
  relayout(): void;
  skipIntro(): void;
  readonly introDone: boolean;
  destroy(): void;
}

function deviceProfile() {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 4;
  const budget = coarse ? C.budget.mobile : cores <= 4 ? C.budget.low : C.budget.desktop;
  const dpr = Math.min(window.devicePixelRatio || 1, coarse ? C.maxDpr.mobile : C.maxDpr.desktop);
  return { budget, dpr };
}

/** Stream index marking a late "spike" grain instead of a tendril grain. */
const SPIKE = 255;

export function createDustEngine(opts: DustOptions): DustEngine {
  const renderer = new Renderer(opts.canvas);
  const noise = createNoise2D(11);
  const profile = deviceProfile();
  let quality = 1;
  let dprCap = Infinity;
  let slowFrames = 0;
  let downgrades = 0;

  let viewW = 1;
  let viewH = 1;
  let dpr = profile.dpr;
  let s: ParticleState = createState(0);
  let points = new Float32Array(0);
  let prevPoints = new Float32Array(0);
  let drawPoints = new Float32Array(0);
  let mask = new Uint8Array(0);
  let streams: Stream[] = [];
  let word: Box = { left: 0, top: 0, right: 0, bottom: 0 };
  let style: DustStyle = opts.style;
  let scale = 1;

  let t = 0;
  let introDone = !opts.intro;
  let begun = !opts.intro;
  let visible = false;
  let raf = 0;
  let drawRaf = 0;
  let last = 0;
  let sleeping = false;
  let destroyed = false;
  let needsDraw = true;

  const brush = emptyBrush();
  const samples: PointerSample[] = [];
  let pointerInside = false;
  let warmFrames = 0;
  let warmFrom = 0;
  let started = !opts.intro;
  const stepper = createFixedStepper(C.sim.step, C.sim.maxSteps, (h) => simulate(h));

  // the letters are rasterised at the screen's own resolution (up to 2x): smooth edges even if the canvas is capped lower
  const textDpr = () => Math.max(dpr, Math.min(window.devicePixelRatio || 1, 2));
  /** The canvas's box on the page, read when needed (the footer scrolls). */
  const origin = () => opts.canvas.getBoundingClientRect();

  function build(initial: boolean) {
    const o = origin();
    viewW = Math.max(1, o.width);
    viewH = Math.max(1, o.height);
    dpr = Math.min(deviceProfile().dpr, dprCap);
    renderer.resize(viewW, viewH, dpr);
    scale = Math.hypot(viewW, viewH) / Math.hypot(C.ref.width, C.ref.height);

    const raster = rasterizeText(opts.wordmark, textDpr(), o, style.stops);
    const targets = sampleTargets(raster, Math.round(profile.budget * quality));
    word = boundsOf(targets);
    renderer.setText(raster, targets.gridW, targets.gridH, targets.stride);

    const n = targets.count;
    s = createState(n);
    points = new Float32Array(n * 3);
    prevPoints = new Float32Array(n * 3);
    drawPoints = new Float32Array(n * 3);
    mask = new Uint8Array(targets.gridW * targets.gridH).fill(255); // solid until a grain leaves
    renderer.setCount(n);
    streams = buildStreams(viewW, viewH, C.ref.width, C.ref.height, word, 1.5, C.streams.leaveMargin);

    const rand = mulberry32(1234);
    const [gaMin, gaMax] = C.grain.alpha;
    for (let i = 0; i < n; i++) {
      s.tx[i] = targets.x[i];
      s.ty[i] = targets.y[i];
      s.cov[i] = targets.cov[i];
      s.cell[i] = targets.cell[i];
      s.seed[i] = rand();
      s.galpha[i] = gaMin + (gaMax - gaMin) * rand();
      // intro stream: the one whose end is nearest, with noise so the regions blend
      let best = 0;
      let bestD = Infinity;
      for (let k = 0; k < streams.length; k++) {
        const d = Math.hypot(streams[k].endX - s.tx[i], streams[k].endY - s.ty[i]) * (0.55 + 0.9 * rand());
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      s.stream[i] = best;
      const rank = Math.pow(rand(), 1 / C.streams.ramp);
      s.launch[i] = C.timeline.streamsStart + best * C.streams.stagger + rank * C.streams.emitWindow;
      const base = Math.max(C.streams.speed * scale, streams[best].length / C.streams.maxTravel);
      const lead = (1 - rank) * (1 - rank);
      s.speed[i] = base * (1 + C.streams.speedAccel * rank) * (1 + (rand() * 2 - 1) * (C.streams.speedJitter + C.streams.headScatter * lead));
      s.lat[i] = (rand() + rand() - 1) * (1 + C.streams.headFray * lead);
      s.galpha[i] *= 1 - C.streams.headFade * lead;
      if (rand() < C.streams.spikeShare) {
        s.stream[i] = SPIKE;
        s.launch[i] = C.streams.spikeStart + rand() * C.streams.spikeWindow;
      }
    }

    // before the intro has begun the grains wait off stage; a rebuild once it has begun (resize, fewer grains)
    // finishes it: the word appears whole, no replay
    const waiting = opts.intro && !introDone && (!begun || initial);
    for (let i = 0; i < n; i++) {
      if (waiting) {
        s.mode[i] = MODE.WAIT;
        s.px[i] = -9999;
        s.py[i] = -9999;
      } else {
        s.mode[i] = MODE.FREE;
        s.px[i] = s.tx[i];
        s.py[i] = s.ty[i];
      }
    }
    if (!waiting && !introDone) finishIntro();
    // a fingertip is wider than a cursor and the phone wordmark is small: a wider, full-strength brush there
    const finger = window.matchMedia("(pointer: coarse)").matches;
    const reach = finger ? Math.max(1, scale) : scale;
    brush.radius = Math.min(C.cursor.maxRadius, Math.max(finger ? 26 : C.cursor.minRadius, (word.bottom - word.top) * C.cursor.radius));
    brush.push = C.cursor.push * reach;
    brush.swirl = C.cursor.swirl * reach;
    brush.drag = C.cursor.drag;
    brush.edgeNoise = C.cursor.edgeNoise;
    needsDraw = true;
  }

  function finishIntro() {
    const was = introDone;
    introDone = true;
    begun = true;
    started = true;
    t = Math.max(t, INTRO_END);
    if (!was) opts.onSettled?.();
  }

  function simulate(dt: number) {
    if (!introDone) {
      t += dt;
      if (t >= INTRO_END) finishIntro();
    }
    const S = introDone ? 1 : solidProgress(t);
    const springP = { ...(t < C.timeline.solidifyEnd ? C.physics.intro : C.physics.rest), maxSpeed: C.physics.maxSpeed, wander: C.physics.wander };
    const b = brush;
    const widthEdge = C.streams.widthEdge * scale;
    const widthEnd = C.streams.widthEnd * scale;
    let settled = 0;
    prevPoints.set(points);
    // every cell is solid unless its grain has been knocked away (edge cells with no grain of their own stay solid)
    mask.fill(255);

    for (let i = 0; i < s.n; i++) {
      let mode = s.mode[i];
      const o = i * 3;

      if (mode === MODE.WAIT) {
        if (t < s.launch[i]) {
          points[o + 2] = 0;
          continue;
        }
        if (s.stream[i] === SPIKE) {
          const cxw = (word.left + word.right) / 2;
          const cyw = (word.top + word.bottom) / 2;
          const spikes = C.streams.spikes;
          const a0 = Math.atan2(s.ty[i] - cyw, s.tx[i] - cxw);
          const a = Math.round((a0 / (2 * Math.PI)) * spikes) * ((2 * Math.PI) / spikes) + 0.35 + (s.seed[i] - 0.5) * 0.05;
          const d = (C.streams.spikeLength[0] + (C.streams.spikeLength[1] - C.streams.spikeLength[0]) * s.seed[i]) * scale;
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          const hw = (word.right - word.left) / 2;
          const hh = (word.bottom - word.top) / 2;
          const edge = Math.min(Math.abs(dx) > 1e-3 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-3 ? hh / Math.abs(dy) : Infinity);
          const side = (((i * 7919) % 1000) / 1000 - 0.5) * 6 * scale;
          s.px[i] = cxw + dx * (edge + d) - dy * side;
          s.py[i] = cyw + dy * (edge + d) + dx * side;
          s.vx[i] = 0;
          s.vy[i] = 0;
          mode = s.mode[i] = MODE.FREE;
        } else mode = s.mode[i] = MODE.PATH;
      }

      if (mode === MODE.PATH) {
        const st = streams[s.stream[i]];
        const arc = (t - s.launch[i]) * s.speed[i];
        const u = arc / st.length;
        const lastPt = st.pts.length / 2 - 1;
        const fk = Math.min(lastPt, arc / st.step);
        const k = Math.min(lastPt - 1, Math.floor(fk));
        const f = fk - k;
        const wdt = widthEdge + (widthEnd - widthEdge) * Math.pow(Math.min(1, u), C.streams.widthPower);
        const wob = Math.sin(s.seed[i] * 43.7 + t * 2.3) * 0.22;
        const lat = (s.lat[i] + wob) * wdt;
        const cx = st.pts[k * 2] + (st.pts[k * 2 + 2] - st.pts[k * 2]) * f;
        const cy = st.pts[k * 2 + 1] + (st.pts[k * 2 + 3] - st.pts[k * 2 + 1]) * f;
        const x = cx + st.nrm[k * 2] * lat;
        const y = cy + st.nrm[k * 2 + 1] * lat;
        s.px[i] = x;
        s.py[i] = y;
        const leave = st.enter + (st.length - st.enter) * C.streams.leaveDepth * ((s.seed[i] * 7.31) % 1);
        if (u >= 1 || arc >= leave) {
          s.mode[i] = MODE.FREE;
          s.vx[i] = st.tan[k * 2] * s.speed[i] * C.physics.handoff;
          s.vy[i] = st.tan[k * 2 + 1] * s.speed[i] * C.physics.handoff;
        }
        points[o] = x;
        points[o + 1] = y;
        points[o + 2] = s.galpha[i];
        continue;
      }

      // FREE / REST: physics. After the intro, particles that are home and still rest and cost nothing.
      const d = introDone ? stepParticle(s, i, dt, springP, b, noise, t, C.settle) : stepFree(s, i, dt, springP, b, noise, t);
      if (s.mode[i] === MODE.REST) {
        points[o] = s.px[i];
        points[o + 1] = s.py[i];
        points[o + 2] = 0;
        settled++;
        continue;
      }
      const home = S * (1 - smoothstep(C.settle.distance, 2, d));
      mask[s.cell[i]] = Math.round(home * 255);
      let alpha = s.galpha[i] * (1 - home);
      if (S < 1) alpha = Math.max(alpha, s.galpha[i] * 0.85 * (1 - S));
      points[o] = s.px[i];
      points[o + 1] = s.py[i];
      points[o + 2] = alpha;
    }

    // sleep when every particle rests exactly home and the brush is not pushing
    if (introDone && settled === s.n && !brush.active) {
      prevPoints.set(points);
      sleeping = true;
    }
  }

  function draw(blend = 1) {
    const n3 = points.length;
    for (let o = 0; o < n3; o += 3) {
      const a0 = prevPoints[o + 2];
      if (a0 === 0 || blend >= 1) {
        drawPoints[o] = points[o];
        drawPoints[o + 1] = points[o + 1];
      } else {
        drawPoints[o] = prevPoints[o] + (points[o] - prevPoints[o]) * blend;
        drawPoints[o + 1] = prevPoints[o + 1] + (points[o + 1] - prevPoints[o + 1]) * blend;
      }
      drawPoints[o + 2] = points[o + 2];
    }
    renderer.upload(drawPoints, mask);
    renderer.draw({ viewW, viewH, dpr, grainSize: C.grain.size * Math.max(1, scale), color: style.grain, quadColor: [1, 1, 1], quadOpacity: 1, pointOpacity: 1 });
    needsDraw = false;
  }

  function frame(now: number) {
    raf = 0;
    if (destroyed || !visible) return;
    const elapsed = Math.max(0, (now - last) / 1000);
    last = now;
    if (!started) {
      // warm-up: draw (nothing visible yet) until two frames in a row arrive on time, then start the intro clock
      draw();
      warmFrames = elapsed > 0 && elapsed < C.sim.warmFrameMax ? warmFrames + 1 : 0;
      if (warmFrames >= 2 || now - warmFrom > 600) started = true;
      raf = requestAnimationFrame(frame);
      return;
    }
    const work0 = performance.now();
    updateBrush(work0 / 1000);
    const blend = stepper.advance(Math.min(elapsed, C.sim.maxElapsed));
    draw(brush.active ? 1 : blend);
    adapt(performance.now() - work0);
    if (!sleeping) raf = requestAnimationFrame(frame);
  }

  function adapt(workMs: number) {
    const A = C.adapt;
    if (!introDone || downgrades >= A.steps) return;
    slowFrames = workMs > A.budgetMs ? slowFrames + 1 : 0;
    if (slowFrames < A.frames) return;
    slowFrames = 0;
    downgrades++;
    quality *= A.scale;
    dprCap = Math.min(dprCap, A.dpr);
    build(false);
    wake();
  }

  const brushReady = () => introDone || t >= C.timeline.solidifyEnd;

  function updateBrush(nowSec: number) {
    const on = pointerInside && brushReady();
    while (samples.length > 2 && nowSec - samples[1].t > C.cursor.trail.life) samples.shift();
    if (!on || !buildTrail(brush, samples, nowSec, C.cursor.trail)) brush.active = false;
  }

  function wake() {
    if (destroyed || document.hidden || !visible || !begun) return;
    sleeping = false;
    if (!raf) {
      last = performance.now();
      if (!started && !warmFrom) warmFrom = last;
      stepper.reset();
      raf = requestAnimationFrame(frame);
    }
  }

  function requestDraw() {
    needsDraw = true;
    if (!raf && !drawRaf && !destroyed && visible) {
      drawRaf = requestAnimationFrame(() => {
        drawRaf = 0;
        if (needsDraw && !raf) draw();
      });
    }
  }

  // --- input (canvas-local coordinates) ------------------------------------------------------------------
  function onPointerMove(e: PointerEvent) {
    if (!visible || !brushReady()) return;
    const o = origin();
    const list = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
    for (const ev of list.length ? list : [e]) samples.push({ x: ev.clientX - o.left, y: ev.clientY - o.top, t: (ev.timeStamp || performance.now()) / 1000 });
    while (samples.length > 48) samples.shift();
    pointerInside = true;
    // wake only when the stroke can reach the wordmark (rim plus stretch around the block)
    const x = e.clientX - o.left;
    const y = e.clientY - o.top;
    const reach = brush.radius * 2.5;
    if (x > word.left - reach && x < word.right + reach && y > word.top - reach && y < word.bottom + reach) wake();
  }
  function onPointerLeave() {
    pointerInside = false;
    samples.length = 0;
  }
  function onPointerUp(e: PointerEvent) {
    // a finger lifted from the screen is no longer a brush; a mouse keeps hovering
    if (e.pointerType !== "mouse") onPointerLeave();
  }
  // the page scrolled under a resting mouse: its old samples would read as a fast stroke
  function onScroll() {
    samples.length = 0;
  }

  function onVisibility() {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else if (!sleeping) wake();
    else requestDraw();
  }

  const moveEvent = "onpointerrawupdate" in window ? "pointerrawupdate" : "pointermove";
  window.addEventListener(moveEvent, onPointerMove as EventListener, { passive: true });
  window.addEventListener("pointerdown", onPointerMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onPointerLeave);
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("pointercancel", onPointerUp, { passive: true });
  window.addEventListener("blur", onPointerLeave);
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);

  function onContextLost(e: Event) {
    e.preventDefault();
    teardown();
    opts.onLost?.();
  }
  opts.canvas.addEventListener("webglcontextlost", onContextLost);

  function teardown() {
    if (destroyed) return;
    destroyed = true;
    if (raf) cancelAnimationFrame(raf);
    if (drawRaf) cancelAnimationFrame(drawRaf);
    window.removeEventListener(moveEvent, onPointerMove as EventListener);
    window.removeEventListener("pointerdown", onPointerMove);
    document.documentElement.removeEventListener("pointerleave", onPointerLeave);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    window.removeEventListener("blur", onPointerLeave);
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", onVisibility);
    opts.canvas.removeEventListener("webglcontextlost", onContextLost);
    renderer.dispose();
  }

  function skip() {
    if (introDone) return;
    for (let i = 0; i < s.n; i++) {
      s.mode[i] = MODE.FREE;
      s.px[i] = s.tx[i];
      s.py[i] = s.ty[i];
      s.vx[i] = 0;
      s.vy[i] = 0;
    }
    finishIntro();
    wake();
  }

  try {
    build(true);
  } catch (err) {
    teardown();
    throw err;
  }

  return {
    setStyle(next) {
      style = next;
      if (destroyed) return;
      // the same letters in the new colours (the grains keep their places), drawn now
      const raster = rasterizeText(opts.wordmark, textDpr(), origin(), style.stops);
      const t2 = sampleTargets(raster, Math.round(profile.budget * quality));
      if (t2.gridW * t2.gridH !== mask.length || t2.count !== s.n) build(false);
      else renderer.setText(raster, t2.gridW, t2.gridH, t2.stride);
      if (visible) draw();
      else needsDraw = true;
    },
    start() {
      if (begun) return;
      begun = true;
      wake();
    },
    setVisible(on) {
      if (on === visible) return;
      visible = on;
      if (!on) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        onPointerLeave();
      } else if (begun && !sleeping) wake();
      else requestDraw();
    },
    relayout() {
      if (destroyed) return;
      const o = origin();
      if (Math.abs(o.width - viewW) < 0.5 && Math.abs(o.height - viewH) < 0.5 && Math.min(deviceProfile().dpr, dprCap) === dpr) return;
      build(false);
      if (begun) wake();
      else requestDraw();
    },
    skipIntro: skip,
    get introDone() {
      return introDone;
    },
    destroy() {
      teardown();
    },
  };
}
