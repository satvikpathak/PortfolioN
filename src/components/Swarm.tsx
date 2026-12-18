"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A flock of small arrow "agents" over the page. They flock (separation, alignment, cohesion), split up between the
 * blocks marked data-agent-target that are on screen and run laps around their outlines, drawing a thin box with
 * corner ticks once enough of them have arrived. A few peel off to follow the pointer.
 *
 * Cost: one canvas, one requestAnimationFrame loop, at most 120 agents (40 on phones), device pixel ratio capped at
 * 1.5, element rects cached and only re-read on scroll or resize, 30 frames a second on phones. It sleeps when no
 * target is on screen, the tab is hidden or nobody has moved, scrolled or typed for a few seconds (the agents hold where
 * they are and carry on with the next input), and is off entirely under reduced motion.
 */

const COLORS = ["#2f6bff", "#ff5a1f", "#11a36a", "#d6336c", "#f2b705", "#7a5af8"];
const BOX = "#2f6bff";

type Agent = { x: number; y: number; vx: number; vy: number; c: string; t: number; u: number; s: number; pointer: boolean };
type Target = { el: Element; x: number; y: number; w: number; h: number; on: boolean; seen: number };

/** A point on a rectangle's outline, u in [0, 1) going clockwise from the top-left corner, pushed out by pad. */
function onOutline(t: Target, u: number, pad: number) {
  const w = t.w + pad * 2;
  const h = t.h + pad * 2;
  const p = 2 * (w + h);
  let d = (((u % 1) + 1) % 1) * p;
  const x0 = t.x - pad;
  const y0 = t.y - pad;
  if (d < w) return [x0 + d, y0];
  d -= w;
  if (d < h) return [x0 + w, y0 + d];
  d -= h;
  if (d < w) return [x0 + w - d, y0 + h];
  d -= w;
  return [x0, y0 + h - d];
}

export default function Swarm() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  const [on, setOn] = useState(true);
  const [usable, setUsable] = useState(false);
  const onRef = useRef(on);

  // once the pill has rendered, place it (on phones it starts out of the way)
  useEffect(() => {
    if (usable) window.dispatchEvent(new Event("swarm:place"));
  }, [usable]);

  useEffect(() => {
    onRef.current = on;
    window.dispatchEvent(new Event("swarm:toggle"));
  }, [on]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // reduced motion keeps it asleep (and follows the setting if it changes while the page is open)
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const g2 = canvas.getContext("2d");
    if (!g2) return;
    const ctx: CanvasRenderingContext2D = g2;
    const phone = !window.matchMedia("(hover: hover) and (pointer: fine)").matches || window.innerWidth < 760;
    const N = phone ? 40 : 120;
    const POINTER = phone ? 0 : 8;
    canvas.dataset.agents = String(N);

    let W = 0;
    let H = 0;
    let dpr = 1;
    const size = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    };
    size();

    const targets: Target[] = Array.from(document.querySelectorAll("[data-agent-target]")).map((el) => ({
      el,
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      on: false,
      seen: 0,
    }));
    if (!targets.length) return;
    // rects are cached and refreshed only when the page moves
    let dirty = true;
    const refresh = () => {
      // only the part of each block that is on screen, so tall blocks still get a box you can see
      const m = 14;
      for (const t of targets) {
        const r = t.el.getBoundingClientRect();
        const x0 = Math.max(r.left, m);
        const y0 = Math.max(r.top, m + 56);
        const x1 = Math.min(r.right, W - m);
        const y1 = Math.min(r.bottom, H - m);
        t.x = x0;
        t.y = y0;
        t.w = Math.max(0, x1 - x0);
        t.h = Math.max(0, y1 - y0);
      }
      dirty = false;
    };

    const agents: Agent[] = Array.from({ length: N }, (_, i) => ({
      x: Math.random() * W,
      y: H + 20 + Math.random() * 80,
      vx: (Math.random() - 0.5) * 2,
      vy: -1 - Math.random() * 2,
      c: COLORS[i % COLORS.length],
      t: -1,
      u: Math.random(),
      s: 0.0009 + Math.random() * 0.0012,
      pointer: i < POINTER,
    }));

    let px = -1;
    let py = -1;
    let lastInput = performance.now();
    const IDLE = 6000;
    const onMove = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
      lastInput = performance.now();
      wake();
    };
    const onInput = () => {
      lastInput = performance.now();
      wake();
    };

    // hand the agents out between the targets on screen
    const assign = () => {
      const live = targets.map((t, i) => (t.on ? i : -1)).filter((i) => i >= 0);
      let k = 0;
      for (const a of agents) {
        if (a.pointer) continue;
        a.t = live.length ? live[k++ % live.length] : -1;
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const t = targets.find((x) => x.el === e.target);
          if (t) t.on = e.isIntersecting;
        }
        dirty = true;
        assign();
        wake();
      },
      { threshold: 0.05 },
    );
    targets.forEach((t) => io.observe(t.el));
    // blocks can change size without scrolling (fonts, images, the badge): re-read their rects then
    const ro = new ResizeObserver(() => {
      dirty = true;
    });
    targets.forEach((t) => ro.observe(t.el));
    // content above a block can move it without resizing it; that always resizes the page itself
    ro.observe(document.getElementById("main") ?? document.body);

    let raf = 0;
    let tick = 0;
    let last = 0;
    let running = false;
    const html = document.documentElement;
    const active = () =>
      onRef.current && !reduce.matches && !document.hidden && html.classList.contains("ready") && targets.some((t) => t.on);
    const wake = () => {
      if (running || !active()) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const sleep = () => {
      running = false;
      cancelAnimationFrame(raf);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };

    const SEP = 14;
    const VIEW = 46;
    const MAX = phone ? 2.6 : 3.2;

    function frame(now: number) {
      if (!active()) {
        sleep();
        return;
      }
      // idle: stop drawing, keep the last frame; the next input carries on from here
      if (now - lastInput > IDLE) {
        running = false;
        return;
      }
      // phones: 30 frames a second is plenty
      if (phone && now - last < 30) {
        raf = requestAnimationFrame(frame);
        return;
      }
      const dt = Math.min(2, (now - last) / 16.67);
      last = now;
      // also re-read now and then: a block can move without anything resizing
      if (dirty || ++tick % 30 === 0) refresh();

      // flocking forces from neighbours (n is at most 120, so a plain double loop is cheap)
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        let sx = 0;
        let sy = 0;
        let ax = 0;
        let ay = 0;
        let cx = 0;
        let cy = 0;
        let n = 0;
        for (let j = 0; j < agents.length; j++) {
          if (i === j) continue;
          const b = agents[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > VIEW * VIEW) continue;
          if (d2 < SEP * SEP && d2 > 0.01) {
            const d = Math.sqrt(d2);
            sx += (dx / d) * (SEP - d);
            sy += (dy / d) * (SEP - d);
          }
          ax += b.vx;
          ay += b.vy;
          cx += b.x;
          cy += b.y;
          n++;
        }
        let fx = sx * 0.06;
        let fy = sy * 0.06;
        // free agents flock; agents on an outline mostly just keep their distance
        if (n && a.t < 0) {
          fx += (ax / n - a.vx) * 0.035 + (cx / n - a.x) * 0.0006;
          fy += (ay / n - a.vy) * 0.035 + (cy / n - a.y) * 0.0006;
        }
        // goal: the pointer, a lap around the assigned outline, or a slow drift
        let gx = W / 2 + Math.cos(now / 3000 + i) * W * 0.35;
        let gy = H / 2 + Math.sin(now / 2600 + i * 1.7) * H * 0.3;
        let pull = 0.006;
        if (a.pointer && px >= 0) {
          gx = px + Math.cos(now / 400 + i * 0.8) * 26;
          gy = py + Math.sin(now / 400 + i * 0.8) * 26;
          pull = 0.02;
        } else if (a.t >= 0) {
          const t = targets[a.t];
          a.u += a.s * dt;
          [gx, gy] = onOutline(t, a.u, 10);
          pull = 0.03;
          a.vx *= 0.9;
          a.vy *= 0.9;
        }
        fx += (gx - a.x) * pull;
        fy += (gy - a.y) * pull;
        a.vx += fx * dt;
        a.vy += fy * dt;
        const sp = Math.hypot(a.vx, a.vy);
        if (sp > MAX) {
          a.vx = (a.vx / sp) * MAX;
          a.vy = (a.vy / sp) * MAX;
        }
        a.x += a.vx * dt;
        a.y += a.vy * dt;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // boxes: drawn in as agents arrive on the outline
      for (let ti = 0; ti < targets.length; ti++) {
        const t = targets[ti];
        let near = 0;
        let mine = 0;
        if (t.on) {
          for (const a of agents) {
            if (a.t !== ti) continue;
            mine++;
            const inX = a.x > t.x - 24 && a.x < t.x + t.w + 24;
            const inY = a.y > t.y - 24 && a.y < t.y + t.h + 24;
            const edge = Math.min(Math.abs(a.x - t.x), Math.abs(a.x - t.x - t.w), Math.abs(a.y - t.y), Math.abs(a.y - t.y - t.h));
            if (inX && inY && edge < 24) near++;
          }
        }
        const goal = mine ? Math.min(1, (near / mine) * 1.6) : 0;
        t.seen += (goal - t.seen) * 0.06 * dt;
        if (t.seen < 0.02) continue;
        const x = Math.round(t.x - 10) + 0.5;
        const y = Math.round(t.y - 10) + 0.5;
        const w = Math.round(t.w + 20);
        const h = Math.round(t.h + 20);
        ctx.globalAlpha = t.seen * 0.55;
        ctx.strokeStyle = BOX;
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, h);
        ctx.globalAlpha = t.seen;
        ctx.lineWidth = 2;
        const k = 12;
        ctx.beginPath();
        for (const [cx, cy, sx, sy] of [
          [x, y, 1, 1],
          [x + w, y, -1, 1],
          [x + w, y + h, -1, -1],
          [x, y + h, 1, -1],
        ]) {
          ctx.moveTo(cx + sx * k, cy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx, cy + sy * k);
        }
        ctx.stroke();
      }

      // arrows
      ctx.globalAlpha = 0.9;
      for (const a of agents) {
        if (a.x < -20 || a.y < -20 || a.x > W + 20 || a.y > H + 20) continue;
        const ang = Math.atan2(a.vy, a.vx);
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        ctx.fillStyle = a.c;
        ctx.beginPath();
        ctx.moveTo(a.x + c * 6, a.y + s * 6);
        ctx.lineTo(a.x - c * 4 - s * 3.4, a.y - s * 4 + c * 3.4);
        ctx.lineTo(a.x - c * 2, a.y - s * 2);
        ctx.lineTo(a.x - c * 4 + s * 3.4, a.y - s * 4 - c * 3.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    }

    // the pill steps aside while the page scrolls
    let pillTimer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      dirty = true;
      onInput();
      pillRef.current?.classList.add("away");
      clearTimeout(pillTimer);
      pillTimer = setTimeout(placePill, 700);
    };
    // once scrolling stops the pill comes back, unless a link or button sits under it; then it stays out of the way
    function placePill() {
      const pill = pillRef.current;
      if (!pill) return;
      const r = pill.getBoundingClientRect();
      const L = r.left - 4, R = r.right + 4, T = r.top - 4, B = r.bottom + 4;
      // any visible control whose boxes touch the pill (plus a few pixels): a few dozen elements, checked once a scroll ends
      const covers = [...document.querySelectorAll("a, button, input, select, textarea, video, [role='button']")].some(
        (el) =>
          el !== pill &&
          !pill.contains(el) &&
          [...el.getClientRects()].some((b) => b.width > 0 && b.height > 0 && b.left < R && b.right > L && b.top < B && b.bottom > T),
      );
      pill.classList.toggle("away", covers);
    }

    const onResize = () => {
      size();
      dirty = true;
      // size() clears the canvas: draw again even if the loop had gone idle
      lastInput = performance.now();
      wake();
      placePill();
    };
    const onVis = () => {
      if (document.hidden) return sleep();
      // coming back counts as activity, so the swarm draws again instead of staying blank
      lastInput = performance.now();
      wake();
    };
    const onToggle = () => (active() ? wake() : sleep());
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onInput, { passive: true });
    window.addEventListener("keydown", onInput);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("swarm:toggle", onToggle);
    window.addEventListener("swarm:place", placePill);
    reduce.addEventListener("change", onToggle);
    // the swarm starts once the visitor is through the intro
    const start = () => {
      setUsable(true);
      lastInput = performance.now();
      wake();
    };
    if (document.documentElement.classList.contains("ready")) start();
    else window.addEventListener("site:ready", start, { once: true });
    return () => {
      sleep();
      io.disconnect();
      ro.disconnect();
      reduce.removeEventListener("change", onToggle);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onInput);
      window.removeEventListener("keydown", onInput);
      clearTimeout(pillTimer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("swarm:toggle", onToggle);
      window.removeEventListener("swarm:place", placePill);
      window.removeEventListener("site:ready", start);
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="swarm" aria-hidden="true" />
      {usable && (
        <button ref={pillRef} type="button" className="swarm-pill" aria-pressed={on} onClick={() => setOn((v) => !v)}>
          <span className="swarm-dot" aria-hidden="true" />
          Agents {on ? "on" : "off"}
        </button>
      )}
    </>
  );
}
