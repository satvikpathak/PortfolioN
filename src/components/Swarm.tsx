"use client";

import { swarmBus } from "@/lib/swarmBus";
import { useEffect, useRef, useState } from "react";

/**
 * The page builds itself. Each block marked data-build="Name" starts as a wireframe; it is built the first time it is
 * on screen after its section (data-build-section) has come into view, so a tall section builds block by block as it
 * scrolls in. The first time its section
 * (data-build-section) comes into view. Small squads of agent cursors fly in on curved paths, one of them drags a
 * rubber-band selection from one corner of the block to the opposite corner, a skeleton fills the box, the real block
 * is revealed from the drag corner, a guide line and crosshairs flash, a tag says it is built, and the squad moves to
 * the next block or leaves. When nothing is building the overlay stops completely (no animation frames).
 *
 * Only with JavaScript, motion allowed and the intro shown: crawlers, reduced motion and no-JS readers get the finished
 * page. The pace is readable: on the first screen each beat is about twice as slow as a quick UI animation (fly in,
 * drag, a short snap, the fill), later sections about 1.4x, with 2-3 selections at once. Every block also has a failsafe:
 * it is revealed 2.2 s after its section comes into view whatever happens, at once if it takes focus or a press, at once
 * (no agents) if the page is flicked past at speed, and quietly if its section leaves the screen before its agents get
 * there. Each block builds once per visit; Replay in the pill rebuilds the section on screen.
 */

// the page's ink and paper, read from the theme (dark arrows on light, light arrows on dark)
let INK = "#111111";
let PAPER = "#f3f2ef";
let INK_RGB = "17,17,17";
let PAPER_RGB = "243,242,239";
function readTheme() {
  const cs = getComputedStyle(document.documentElement);
  const i = cs.getPropertyValue("--ink-rgb").trim().split(/\s+/).join(",");
  const p = cs.getPropertyValue("--paper-rgb").trim().split(/\s+/).join(",");
  if (i) INK = `rgb(${(INK_RGB = i)})`;
  if (p) PAPER = `rgb(${(PAPER_RGB = p)})`;
}
const ACCENT = "#2f6bff";
const GUIDE = "#e5484d";

/**
 * The beats of one build, in ms: the agents fly in (ease-out), the leader drags the selection, the selection snaps
 * (a 1 px flash) and holds, then the block fills in from the drag corner and its tag shows. The first screen runs at
 * the slow pace, later sections at the quicker one.
 */
type Pace = { fly: [number, number]; drag: number; hold: number; reveal: number; tag: number; self: number };
const SLOW: Pace = { fly: [560, 700], drag: 560, hold: 140, reveal: 480, tag: 1100, self: 1650 };
const QUICK: Pace = { fly: [400, 520], drag: 420, hold: 120, reveal: 380, tag: 800, self: 1450 };
const STAGGER = 40;
const EXIT = 500;
/**
 * A block in view and still not built after its pace's `self` builds itself, unless its agents are already dragging:
 * then they get the rest of their drag and snap (plus this margin) before it is shown whatever is going on. So a block
 * is never idle and unbuilt for more than `self` (1.45-1.65 s), and never unbuilt at all past about 2.5 s.
 */
// a block something is waiting on (a project row about to open its band in the middle of a phone screen) is finished
// this soon: by its squad if one is on it by then, otherwise it snaps in (compact rows pass the middle in half a second)
const HURRY = 250;
const FAILSAFE_MARGIN = 150;
/** Scrolling faster than this (px/s) as a section comes in: it is built at once, without agents. */
const FLICK = 2500;

/**
 * Paints a waiting block as a wireframe of its own content: a grey bar for every line of text (measured from the
 * real text, which is laid out but transparent) and a grey block for every picture, as CSS background layers.
 */
const WIRE_TEXT = "var(--skel)";
const WIRE_MEDIA = "var(--skel-media)";
function measureWire(el: HTMLElement): string {
  const o = el.getBoundingClientRect();
  if (o.width < 4 || o.height < 4) return "none";
  const layers: string[] = [];
  const add = (r: DOMRect | { left: number; top: number; width: number; height: number }, color: string) => {
    if (r.width < 2 || r.height < 2 || layers.length > 80) return;
    const x = Math.max(0, r.left - o.left);
    const y = Math.max(0, r.top - o.top);
    if (x >= o.width - 1 || y >= o.height - 1) return;
    layers.push(`linear-gradient(${color}, ${color}) ${x.toFixed(1)}px ${y.toFixed(1)}px / ${Math.min(r.width, o.width - x).toFixed(1)}px ${r.height.toFixed(1)}px no-repeat`);
  };
  const media = [...el.querySelectorAll<HTMLElement>("img, video, canvas, picture, iframe, .badge-card")].filter(
    (m, i, all) => !all.some((p, j) => j !== i && p.contains(m)),
  );
  if (el.dataset.buildKind === "media" && media.length === 0) add(o, WIRE_MEDIA);
  media.forEach((m) => add(m.getBoundingClientRect(), WIRE_MEDIA));
  // text: one bar per rendered line, a little shorter than the line box
  const lines: { left: number; right: number; top: number; height: number }[] = [];
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let nodes = 0;
  for (let n = walk.nextNode(); n && lines.length < 60 && nodes < 400; n = walk.nextNode()) {
    nodes++;
    if (!n.textContent?.trim()) continue;
    const host = n.parentElement;
    if (!host || host.closest(".sr-only, [aria-hidden='true'] .sr-only") || media.some((m) => m.contains(host))) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width < 2) continue;
      const same = lines.find((l) => Math.abs(l.top - r.top) < r.height * 0.5 && r.left <= l.right + 24);
      if (same) {
        same.left = Math.min(same.left, r.left);
        same.right = Math.max(same.right, r.right);
        same.height = Math.max(same.height, r.height);
      } else lines.push({ left: r.left, right: r.right, top: r.top, height: r.height });
    }
  }
  lines.forEach((l) => {
    const h = Math.max(6, l.height * 0.56);
    add({ left: l.left, top: l.top + (l.height - h) / 2, width: l.right - l.left, height: h }, WIRE_TEXT);
  });
  return layers.join(", ") || "none";
}
/** Measure every block first, then write, so the browser lays out once. */
function wire(...els: HTMLElement[]) {
  const all = els.map(measureWire);
  els.forEach((el, i) => el.style.setProperty("--bp-wire", all[i]));
}
const unwire = (el: HTMLElement) => el.style.removeProperty("--bp-wire");

type Corner = 0 | 1 | 2 | 3; // top-left, top-right, bottom-right, bottom-left
type Box = { l: number; t: number; r: number; b: number };
type Pt = [number, number];
type Move = { from: Pt; start: number; dur: number; bend: number; ease: (t: number) => number };
type Agent = { x: number; y: number; target: () => Pt; move: Move | null; off: boolean; label: string };
type Job = {
  el: HTMLElement;
  name: string;
  section: Element;
  corner: Corner;
  squad: number;
  dragAt: number;
  revealAt: number;
  pace: Pace;
  revealed: boolean;
  queued: boolean;
  bars: number[];
  /** skeleton shape, read from the block the first time it is drawn */
  shape?: { media: boolean; barH: number; step: number };
  timer?: ReturnType<typeof setTimeout>;
  /** asked to hurry (something waits on it): its deadline is set once, never pushed back */
  hurry?: boolean;
};

const outExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const outCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const inCubic = (t: number) => t * t * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** The part of a block on screen below the sticky nav (with a small inset), or its full box if it is off screen. */
let navBottom = 0;
function visibleBox(el: Element, W: number, H: number): Box {
  const r = el.getBoundingClientRect();
  const v = { l: Math.max(r.left, 6), t: Math.max(r.top, navBottom + 6), r: Math.min(r.right, W - 6), b: Math.min(r.bottom, H - 6) };
  return v.r - v.l > 8 && v.b - v.t > 8 ? v : { l: r.left, t: r.top, r: r.right, b: r.bottom };
}
const cornerOf = (b: Box, c: Corner): Pt => [c === 0 || c === 3 ? b.l : b.r, c < 2 ? b.t : b.b];

/** The marquee while dragging: from corner c towards the opposite corner, p in [0, 1]. */
function marquee(b: Box, c: Corner, p: number): Box {
  const [ax, ay] = cornerOf(b, c);
  const [cx, cy] = cornerOf(b, ((c + 2) % 4) as Corner);
  const ex = ax + (cx - ax) * p;
  const ey = ay + (cy - ay) * p;
  return { l: Math.min(ax, ex), t: Math.min(ay, ey), r: Math.max(ax, ex), b: Math.max(ay, ey) };
}

/** A point on a box's outline, u in [0, 1) clockwise from the top-left corner. */
function onOutline(b: Box, u: number): Pt {
  const w = b.r - b.l;
  const h = b.b - b.t;
  let d = (((u % 1) + 1) % 1) * 2 * (w + h);
  if (d < w) return [b.l + d, b.t];
  d -= w;
  if (d < h) return [b.r, b.t + d];
  d -= h;
  if (d < w) return [b.r - d, b.b];
  return [b.l, b.b - (d - w)];
}

/** clip-path start for a reveal growing out of the drag corner. */
const CLIP_FROM = ["inset(0 100% 100% 0)", "inset(0 0 100% 100%)", "inset(100% 0 0 100%)", "inset(100% 100% 0 0)"];

function drawArrow(x: CanvasRenderingContext2D, px: number, py: number) {
  x.save();
  x.translate(Math.round(px) + 0.5, Math.round(py) + 0.5);
  x.beginPath();
  x.moveTo(0, 0);
  x.lineTo(0, 15);
  x.lineTo(3.8, 11.6);
  x.lineTo(6.6, 17.6);
  x.lineTo(9, 16.5);
  x.lineTo(6.3, 10.7);
  x.lineTo(11.2, 10.7);
  x.closePath();
  x.shadowColor = "rgba(0,0,0,0.22)";
  x.shadowBlur = 4;
  x.shadowOffsetY = 1.5;
  x.fillStyle = INK;
  x.fill();
  x.shadowColor = "transparent";
  x.lineWidth = 1;
  x.strokeStyle = PAPER;
  x.stroke();
  x.restore();
}

function cross(x: CanvasRenderingContext2D, px: number, py: number) {
  x.beginPath();
  x.moveTo(px - 4, py + 0.5);
  x.lineTo(px + 5, py + 0.5);
  x.moveTo(px + 0.5, py - 4);
  x.lineTo(px + 0.5, py + 5);
  x.stroke();
}

export default function Swarm() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const replayRef = useRef<() => void>(() => {});
  const [usable, setUsable] = useState(false);
  const [count, setCount] = useState({ agents: 0, built: 0, total: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const html = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    // finished page for crawlers (intro skipped), reduced motion, or if the intro is already gone
    if (reduce.matches || html.getAttribute("data-intro") !== "show" || typeof IntersectionObserver === "undefined") return;
    const g2 = canvas.getContext("2d");
    if (!g2) return;
    const ctx: CanvasRenderingContext2D = g2;
    readTheme();
    // a theme switch repaints the agents in the new ink
    const themeWatch = new MutationObserver(readTheme);
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const phone = !window.matchMedia("(hover: hover) and (pointer: fine)").matches || window.innerWidth < 760;
    const N = phone ? 12 : 24;
    const SQUADS = 3;
    const per = N / SQUADS;

    // the wireframe state, before anything is painted (the intro still covers the page)
    const sections = [...document.querySelectorAll<HTMLElement>("[data-build-section]")];
    const jobs: Job[] = [];
    sections.forEach((s) => {
      const els = s.matches("[data-build]") ? [s] : [...s.querySelectorAll<HTMLElement>("[data-build]")];
      els.forEach((el, i) => {
        el.classList.add("bp-wait");
        jobs.push({
          el,
          name: el.dataset.build || "Block",
          section: s,
          corner: ([0, 0, 1, 3] as Corner[])[(jobs.length + i) % 4],
          squad: -1,
          dragAt: 0,
          revealAt: 0,
          pace: s.getBoundingClientRect().top < window.innerHeight ? SLOW : QUICK,
          revealed: false,
          queued: false,
          bars: Array.from({ length: 24 }, () => rand(0.35, 0.95)),
        });
      });
    });
    wire(...jobs.map((j) => j.el));
    let built = 0;
    const publish = () => setCount({ agents: N, built, total: jobs.length });
    publish();

    let W = 0;
    let H = 0;
    let dpr = 1;
    const size = () => {
      navBottom = document.querySelector(".nav")?.getBoundingClientRect().bottom ?? 0;
      W = window.innerWidth;
      H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    };
    size();

    const agents: Agent[] = Array.from({ length: N }, (_, i) => ({
      x: -40,
      y: -40,
      target: () => [-40, -40],
      move: null,
      off: true,
      label: i % 7 === 2 ? `ag-${String(i + 1).padStart(2, "0")}` : "",
    }));
    swarmBus.agents = agents;
    const squadOf = (s: number) => agents.slice(s * per, (s + 1) * per);
    const squadJob: (Job | null)[] = Array(SQUADS).fill(null);
    const queue: Job[] = [];
    // effects that outlive the squad: reveal, crosshairs, guide line, tag
    const fx: Job[] = [];
    // the red guide line: one at a time, owned by the block that last finished
    let guideJob: Job | null = null;

    // the time of the frame being drawn; targets read it so everything moves on one clock
    let clock = performance.now();

    const go = (a: Agent, target: () => Pt, now: number, delay: number, dur: number, ease = outExpo) => {
      if (a.off) {
        // come in from the side nearest the target, a little spread out
        // come in from the edge nearest the target, spread along that edge
        const [tx, ty] = target();
        // every other agent takes the nearest side edge or the nearest of top and bottom, so a squad arrives from
        // two directions at once; the top edge counts from under the sticky nav
        const top = navBottom;
        const sideE = tx < W - tx ? 0 : 1;
        const vertE = ty - top < H - ty ? 2 : 3;
        const e = Math.random() < 0.5 ? sideE : vertE;
        const spread = rand(-200, 200);
        if (e === 0) [a.x, a.y] = [-24 - rand(0, 40), ty + spread];
        else if (e === 1) [a.x, a.y] = [W + 24 + rand(0, 40), ty + spread];
        else if (e === 2) [a.x, a.y] = [tx + spread, top - 4];
        else [a.x, a.y] = [tx + spread, H + 24 + rand(0, 40)];
        a.off = false;
      }
      a.move = { from: [a.x, a.y], start: now + delay, dur, bend: rand(0.12, 0.3) * (Math.random() < 0.5 ? -1 : 1), ease };
      a.target = target;
    };

    // running reveal animations, so a switch to reduced motion can stop them
    const anims = new Set<Animation>();
    const track = (a: Animation) => {
      anims.add(a);
      a.onfinish = a.oncancel = () => anims.delete(a);
    };
    const reveal = (job: Job, quiet = false) => {
      if (job.revealed) return;
      job.revealed = true;
      job.queued = false;
      clearTimeout(job.timer);
      const qi = queue.indexOf(job);
      if (qi >= 0) queue.splice(qi, 1);
      job.el.classList.remove("bp-wait");
      unwire(job.el);
      if (quiet) {
        built += 1;
        publish();
        return;
      }
      try {
        track(
          job.el.animate([{ clipPath: CLIP_FROM[job.corner] }, { clipPath: "inset(0 0 0 0)" }], {
            duration: job.pace.reveal,
            easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
          }),
        );
        // a one- or two-frame doubled echo on headings
        job.el.querySelectorAll("h1, h2, h3").forEach((h) =>
          track(h.animate(
            [
              { textShadow: `3px 0 0 rgba(${INK_RGB},0.32)`, transform: "translateX(-1px)" },
              { textShadow: `-2px 0 0 rgba(${INK_RGB},0.22)`, transform: "translateX(1px)" },
              { textShadow: "none", transform: "none" },
            ],
            { duration: 120, easing: "steps(3, end)" },
          )),
        );
      } catch {
        /* the content is visible either way */
      }
      built += 1;
      publish();
    };

    const exit = (a: Agent, now: number) => {
      if (a.off) return;
      const tx = a.x < W / 2 ? -60 - rand(0, 60) : W + 60 + rand(0, 60);
      const ty = a.y + rand(-120, 120);
      go(a, () => [tx, ty], now, rand(0, 60), EXIT, inCubic);
    };

    const start = (s: number, job: Job, now: number) => {
      squadJob[s] = job;
      job.squad = s;
      job.dragAt = Infinity;
      job.revealAt = Infinity;
      const box = () => visibleBox(job.el, W, H);
      let lead = 0;
      squadOf(s).forEach((a, j) => {
        const dur = rand(job.pace.fly[0], job.pace.fly[1]) * (phone ? 0.85 : 1);
        if (j === 0) {
          // the leader goes to the drag corner, then holds the moving corner
          lead = dur;
          go(a, () => {
            const b = box();
            if (clock < job.dragAt) return cornerOf(b, job.corner);
            const p = inOut(clamp01((clock - job.dragAt) / job.pace.drag));
            const m = marquee(b, job.corner, p);
            return cornerOf(m, ((job.corner + 2) % 4) as Corner);
          }, now, 0, dur, outCubic);
        } else {
          // helpers spread over the growing outline
          const u = job.corner / 4 + (j / per) * 0.9 + rand(-0.03, 0.03);
          go(a, () => {
            const b = box();
            const p = clock < job.dragAt ? 0.08 : inOut(clamp01((clock - job.dragAt) / job.pace.drag));
            const m = marquee(b, job.corner, Math.max(p, 0.08));
            const [px, py] = onOutline(m, u);
            return [px + 10, py + 8];
          }, now, j * STAGGER, dur, outCubic);
        }
      });
      job.dragAt = now + lead;
      job.revealAt = job.dragAt + job.pace.drag + job.pace.hold;
    };

    // blocks still below (or above) the screen when their section comes in wait for their own turn on screen, so a
    // tall section (the project rows, the lists) is built row by row as it scrolls in, not all at once out of sight
    const onScreen = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight;
    };
    // (only fed by arrive(), so always after the intro: no ready check, which would drop its first notification)
    const later = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          later.unobserve(e.target);
          enqueue(jobs.filter((j) => j.el === e.target));
        });
      },
      { rootMargin: "0px" },
    );
    // the next queued block still on screen; one that scrolled away while it waited goes back to waiting for its
    // next visit (no squad flies off to the screen edge for it, and no self-build happens out of sight)
    const take = () => {
      for (;;) {
        const job = queue.shift();
        if (!job) return undefined;
        if (job.el.getClientRects().length === 0 || onScreen(job.el)) return job;
        job.queued = false;
        job.hurry = false;
        clearTimeout(job.timer);
        later.observe(job.el);
      }
    };

    const next = (s: number, t: number) => {
      const job = take();
      if (job) start(s, job, t);
      else {
        squadJob[s] = null;
        squadOf(s).forEach((a) => exit(a, t));
      }
    };

    // scroll speed (px/s), smoothed over the last few scroll events
    let lastScrollY = window.scrollY;
    let lastScrollT = performance.now();
    let speed = 0;
    const onScrollSpeed = () => {
      const t = performance.now();
      const dt = t - lastScrollT;
      if (dt > 0) {
        const v = (Math.abs(window.scrollY - lastScrollY) / dt) * 1000;
        speed = dt > 200 ? v : speed * 0.5 + v * 0.5;
      }
      lastScrollY = window.scrollY;
      lastScrollT = t;
    };
    const scrollSpeed = (t: number) => (t - lastScrollT > 150 ? 0 : speed);
    window.addEventListener("scroll", onScrollSpeed, { passive: true });

    let raf = 0;
    let running = false;
    // set once reduced motion is switched on mid-visit: the overlay never draws again
    let halted = false;
    const wake = () => {
      if (running || halted) return;
      running = true;
      raf = requestAnimationFrame(frame);
    };

    const selfBuild = (j: Job) => {
      if (j.revealed) return;
      const s = squadJob.indexOf(j);
      // still queued but scrolled away meanwhile: back to waiting for its next visit, not built out of sight
      if (s < 0 && j.el.getClientRects().length > 0 && !onScreen(j.el)) {
        const qi = queue.indexOf(j);
        if (qi >= 0) queue.splice(qi, 1);
        j.queued = false;
        j.hurry = false;
        later.observe(j.el);
        return;
      }
      // its agents are already dragging: let them finish, with a hard stop in case frames have stopped
      if (s >= 0 && performance.now() >= j.dragAt) {
        j.timer = setTimeout(() => reveal(j, true), Math.max(0, j.dragAt + j.pace.drag + j.pace.hold - performance.now()) + FAILSAFE_MARGIN);
        return;
      }
      reveal(j);
      if (s >= 0) j.revealAt = performance.now();
      wake();
    };

    const enqueue = (list: Job[]) => {
      const t = performance.now();
      // the page is being flicked at speed: nobody can follow agents, so the blocks just fill in
      const flick = scrollSpeed(t) > FLICK;
      list.forEach((j) => {
        if (j.revealed || j.queued) return;
        if (flick) return reveal(j);
        // not rendered at this width (the phone-only headline lines on a desktop, and the reverse): nothing to build
        if (j.el.getClientRects().length === 0) return reveal(j, true);
        j.queued = true;
        queue.push(j);
        j.timer = setTimeout(() => selfBuild(j), j.pace.self);
      });
      for (let s = 0; s < SQUADS; s++) {
        if (squadJob[s]) continue;
        const job = take();
        if (job) start(s, job, t + s * 90);
      }
      wake();
    };

    function frame(now: number) {
      if (halted) return;
      raf = 0;
      clock = now;
      try {
        // squads: reveal at the end of the drag, then move on
        for (let s = 0; s < SQUADS; s++) {
          const job = squadJob[s];
          if (!job) continue;
          if (now >= job.revealAt && !job.revealed) {
            reveal(job);
            fx.push(job);
            guideJob = job;
          }
          if (job.revealed && now >= job.revealAt + 90) next(s, now);
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        // marquees and skeletons for blocks being dragged
        for (const job of squadJob) {
          if (!job || job.revealed || now < job.dragAt) continue;
          const b = visibleBox(job.el, W, H);
          const since = now - job.dragAt;
          const m = marquee(b, job.corner, inOut(clamp01(since / job.pace.drag)));
          drawSkeleton(job, b, m, 1);
          // the snap: a 1 px flash around the finished selection, for the first part of the hold
          const snap = since >= job.pace.drag && since < job.pace.drag + 70;
          drawMarquee(m, 1, snap);
          drawSize(m, job.corner);
        }
        // after the drag: skeleton fades under the reveal, crosshairs, guide line, tag
        for (let i = fx.length - 1; i >= 0; i--) {
          const job = fx[i];
          const t = now - job.revealAt;
          const REVEAL = job.pace.reveal;
          const TAG = job.pace.tag;
          if (t > REVEAL + TAG + 200) {
            fx.splice(i, 1);
            continue;
          }
          const b = visibleBox(job.el, W, H);
          if (t < REVEAL) {
            drawSkeleton(job, b, b, 1 - t / REVEAL);
            drawMarquee(b, 1 - t / REVEAL);
          }
          if (t < 260) {
            const a = 1 - t / 260;
            ctx.globalAlpha = a;
            if (job === guideJob) {
              ctx.strokeStyle = GUIDE;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(Math.round(b.l) + 0.5, 0);
              ctx.lineTo(Math.round(b.l) + 0.5, H);
              ctx.stroke();
            }
            ctx.strokeStyle = `rgba(${INK_RGB},0.5)`;
            cross(ctx, b.l - 9, b.t - 9);
            cross(ctx, b.r + 9, b.t - 9);
            cross(ctx, b.r + 9, b.b + 9);
            cross(ctx, b.l - 9, b.b + 9);
            ctx.globalAlpha = 1;
          }
          const ta = t < REVEAL ? clamp01(t / 80) : 1 - clamp01((t - REVEAL - TAG + 200) / 200);
          if (ta > 0) drawTag(`${job.name} \u2713 built`, b.l, b.t, ta);
        }

        // agents
        let moving = false;
        for (const a of agents) {
          if (a.off) continue;
          const [tx, ty] = a.target();
          const m = a.move;
          if (m && now < m.start + m.dur) {
            moving = true;
            const p = m.ease(clamp01((now - m.start) / m.dur));
            const [fx0, fy0] = m.from;
            const dx = tx - fx0;
            const dy = ty - fy0;
            const cx = fx0 + dx / 2 - dy * m.bend;
            const cy = fy0 + dy / 2 + dx * m.bend;
            const q = 1 - p;
            a.x = q * q * fx0 + 2 * q * p * cx + p * p * tx;
            a.y = q * q * fy0 + 2 * q * p * cy + p * p * ty;
          } else {
            a.move = null;
            a.x = tx;
            a.y = ty;
          }
          if (a.x < -50 || a.x > W + 50) {
            if (!a.move) a.off = true;
            continue;
          }
          drawArrow(ctx, a.x, a.y);
          if (a.label) drawLabel(a.label, a.x + 13, a.y + 22);
        }

        const busy = squadJob.some(Boolean) || fx.length > 0 || moving || agents.some((a) => !a.off);
        swarmBus.active = busy;
        if (busy) raf = requestAnimationFrame(frame);
        else {
          running = false;
          ctx.clearRect(0, 0, W, H);
        }
      } catch {
        // never leave the page half built
        running = false;
        jobs.forEach((j) => reveal(j, true));
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas!.width, canvas!.height);
      }
    }

    function shapeOf(job: Job) {
      if (job.shape) return job.shape;
      const media = job.el.dataset.buildKind === "media";
      const text = job.el.querySelector<HTMLElement>("h1, h2, h3, p, dd, a") || job.el;
      const cs = getComputedStyle(text);
      const fs = parseFloat(cs.fontSize) || 16;
      const lh = parseFloat(cs.lineHeight) || fs * 1.2;
      job.shape = { media, barH: Math.max(8, Math.round(fs * 0.5)), step: Math.max(20, Math.round(lh)) };
      return job.shape;
    }

    function drawSkeleton(job: Job, b: Box, m: Box, alpha: number) {
      if (alpha <= 0) return;
      const shape = shapeOf(job);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.rect(m.l, m.t, m.r - m.l, m.b - m.t);
      ctx.clip();
      ctx.fillStyle = `rgba(${INK_RGB},0.045)`;
      ctx.fillRect(m.l, m.t, m.r - m.l, m.b - m.t);
      // the bars themselves are the block's CSS wireframe, already on the page under the selection
      void shape;
      ctx.restore();
    }

    function drawMarquee(m: Box, alpha: number, snap = false) {
      if (alpha <= 0) return;
      const l = Math.round(m.l) + 0.5;
      const t = Math.round(m.t) + 0.5;
      const w = Math.round(m.r - m.l);
      const h = Math.round(m.b - m.t);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = snap ? "rgba(47,107,255,0.16)" : "rgba(47,107,255,0.08)";
      ctx.fillRect(l, t, w, h);
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 1;
      ctx.strokeRect(l, t, w, h);
      if (snap) ctx.strokeRect(l - 1, t - 1, w + 2, h + 2);
      // handles: corners and edge midpoints
      ctx.fillStyle = PAPER;
      for (const [hx, hy] of [
        [l, t], [l + w / 2, t], [l + w, t], [l + w, t + h / 2], [l + w, t + h], [l + w / 2, t + h], [l, t + h], [l, t + h / 2],
      ]) {
        ctx.fillRect(Math.round(hx) - 2.5, Math.round(hy) - 2.5, 5, 5);
        ctx.strokeRect(Math.round(hx) - 2.5, Math.round(hy) - 2.5, 5, 5);
      }
      ctx.globalAlpha = 1;
    }

    // the selection's size, by its moving corner, while it is dragged and held
    function drawSize(m: Box, corner: Corner) {
      const w = Math.round(m.r - m.l);
      const h = Math.round(m.b - m.t);
      if (w < 12 || h < 8) return;
      const text = `${w} \u00d7 ${h}`;
      ctx.save();
      ctx.font = "500 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const tw = Math.ceil(ctx.measureText(text).width) + 8;
      const moving = (corner + 2) % 4;
      let x = moving === 1 || moving === 2 ? m.r + 6 : m.l - tw - 6;
      let y = moving >= 2 ? m.b + 6 : m.t - 20;
      x = Math.min(W - tw - 4, Math.max(4, x));
      y = Math.min(H - 18, Math.max(navBottom + 4, y));
      ctx.fillStyle = INK;
      ctx.fillRect(Math.round(x), Math.round(y), tw, 14);
      ctx.fillStyle = PAPER;
      ctx.fillText(text, Math.round(x) + 4, Math.round(y) + 10);
      ctx.restore();
    }

    function drawTag(text: string, x: number, y: number, alpha: number) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const tw = ctx.measureText(text).width;
      const ty = y - 18 < 2 ? y + 2 : y - 18;
      ctx.fillStyle = ACCENT;
      ctx.fillRect(Math.round(x), Math.round(ty), Math.ceil(tw) + 10, 16);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(text, Math.round(x) + 5, Math.round(ty) + 11.5);
      ctx.restore();
    }

    function drawLabel(text: string, x: number, y: number) {
      ctx.font = "500 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = `rgba(${PAPER_RGB},0.9)`;
      ctx.fillRect(Math.round(x) - 2, Math.round(y) - 9, Math.ceil(tw) + 4, 12);
      ctx.fillStyle = `rgba(${INK_RGB},0.72)`;
      ctx.fillText(text, Math.round(x), Math.round(y));
    }

    const arrive = (list: Job[]) => {
      const now: Job[] = [];
      list.forEach((j) => {
        if (j.revealed || j.queued) return;
        // not rendered at this width, or on screen: enqueue (which shows the first at once)
        if (j.el.getClientRects().length === 0 || onScreen(j.el)) {
          later.unobserve(j.el);
          now.push(j);
        } else later.observe(j.el);
      });
      enqueue(now);
    };

    // a block something else is waiting on (a project row about to open its band): it jumps the queue, the next free
    // squad takes it, and it builds itself within HURRY ms if none is free by then
    const onBuildNow = (e: Event) => {
      const j = jobs.find((x) => x.el === e.target);
      if (!j || j.revealed || j.hurry) return;
      j.hurry = true;
      if (squadJob.includes(j)) {
        // its squad is on the way: it gets until HURRY, then the block snaps in
      } else if (!j.queued) {
        later.unobserve(j.el);
        j.queued = true;
        queue.unshift(j);
      } else {
        const qi = queue.indexOf(j);
        if (qi > 0) queue.unshift(...queue.splice(qi, 1));
      }
      clearTimeout(j.timer);
      j.timer = setTimeout(() => {
        if (j.revealed) return;
        const s = squadJob.indexOf(j);
        reveal(j);
        if (s >= 0) j.revealAt = performance.now();
        wake();
      }, HURRY);
      const t = performance.now();
      for (let s = 0; s < SQUADS; s++) {
        if (squadJob[s]) continue;
        const next = take();
        if (next) start(s, next, t);
      }
      wake();
    };
    document.addEventListener("swarm:build", onBuildNow);

    // sections build the first time they come into view, after the intro
    const io = new IntersectionObserver(
      (entries) => {
        if (!html.classList.contains("ready")) return;
        entries.forEach((e) => {
          const mine = jobs.filter((j) => j.section === e.target);
          if (e.isIntersecting) arrive(mine);
          // scrolled past before its agents got there: nobody is watching, so just show it
          // (a squad heading there is freed at once for whatever is on screen now)
          else
            mine.forEach((j) => {
              if (j.revealed) return;
              const owned = squadJob.includes(j);
              if (!j.queued && !owned) return;
              reveal(j, true);
              if (owned) {
                j.revealAt = performance.now() - 100;
                wake();
              }
            });
        });
      },
      { rootMargin: "0px" },
    );

    const onReady = () => {
      if (halted) return;
      rewireAll();
      setUsable(true);
      sections.forEach((s) => {
        io.unobserve(s);
        io.observe(s);
      });
    };

    replayRef.current = () => {
      if (halted) return;
      // the section taking most of the screen
      let best: Element | null = null;
      let most = 0;
      sections.forEach((s) => {
        const r = s.getBoundingClientRect();
        const seen = Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0));
        if (seen > most) {
          most = seen;
          best = s;
        }
      });
      if (!best) return;
      // its blocks on screen only: the rest of a tall section stays built
      const list = jobs.filter((j) => j.section === best && j.revealed && !j.queued && !squadJob.includes(j) && !fx.includes(j) && onScreen(j.el));
      list.forEach((j) => {
        j.revealed = false;
        j.hurry = false;
        j.queued = false;
        j.el.classList.add("bp-wait");
        wire(j.el);
        built -= 1;
      });
      publish();
      enqueue(list);
    };

    let rewire = 0;
    const rewireAll = () => wire(...jobs.filter((j) => !j.revealed).map((j) => j.el));
    // web fonts can change line wrapping after the first measure
    document.fonts?.ready.then(() => !halted && rewireAll()).catch(() => {});
    const onResize = () => {
      size();
      wake();
      clearTimeout(rewire);
      rewire = window.setTimeout(rewireAll, 150);
    };
    window.addEventListener("resize", onResize);
    if (html.classList.contains("ready")) onReady();
    else window.addEventListener("site:ready", onReady, { once: true });
    // a change to reduced motion mid-visit: finish everything at once
    const onReduce = () => {
      if (!reduce.matches) return;
      halted = true;
      anims.forEach((a) => a.cancel());
      jobs.forEach((j) => reveal(j, true));
      queue.length = 0;
      squadJob.fill(null);
      fx.length = 0;
      agents.forEach((a) => {
        a.off = true;
        a.move = null;
      });
      cancelAnimationFrame(raf);
      running = false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setUsable(false);
    };
    // a keyboard user tabbing into a block that is still waiting: show it at once
    // (and a press on a waiting block, whose content takes no pointer input until then)
    const onFocus = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.("[data-build].bp-wait");
      const job = el && jobs.find((j) => j.el === el);
      if (job) reveal(job, true);
    };
    document.addEventListener("focusin", onFocus);
    document.addEventListener("pointerdown", onFocus, true);
    // a project row under the mouse (moved onto, or scrolled under it) builds at once, so its band is never hidden
    let hx = -1;
    let hy = -1;
    let hraf = 0;
    const hoverCheck = () => {
      hraf = 0;
      const t = hx < 0 ? null : document.elementFromPoint(hx, hy);
      if (t?.closest(".flowing-menu__item")) onFocus({ target: t } as unknown as Event);
    };
    const onHover = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      hx = e.clientX;
      hy = e.clientY;
      if (!hraf) hraf = requestAnimationFrame(hoverCheck);
    };
    const onHoverScroll = () => {
      if (hx >= 0 && !hraf) hraf = requestAnimationFrame(hoverCheck);
    };
    window.addEventListener("pointermove", onHover, { passive: true });
    window.addEventListener("scroll", onHoverScroll, { passive: true });
    reduce.addEventListener("change", onReduce);

    // only now, with everything above set up, do the waiting blocks actually hide (html.bp turns the CSS on)
    html.classList.add("bp");

    return () => {
      themeWatch.disconnect();
      halted = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      later.disconnect();
      document.removeEventListener("swarm:build", onBuildNow);
      window.removeEventListener("resize", onResize);
      clearTimeout(rewire);
      window.removeEventListener("site:ready", onReady);
      reduce.removeEventListener("change", onReduce);
      document.removeEventListener("focusin", onFocus);
      window.removeEventListener("scroll", onScrollSpeed);
      document.removeEventListener("pointerdown", onFocus, true);
      cancelAnimationFrame(hraf);
      window.removeEventListener("pointermove", onHover);
      window.removeEventListener("scroll", onHoverScroll);
      swarmBus.active = false;
      jobs.forEach((j) => {
        clearTimeout(j.timer);
        j.el.classList.remove("bp-wait");
        unwire(j.el);
      });
      html.classList.remove("bp");
    };
  }, []);

  // the pill comes back after a scroll only when no link or button is under it
  useEffect(() => {
    if (!usable) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const place = () => {
      const pill = pillRef.current;
      if (!pill) return;
      const r = pill.getBoundingClientRect();
      const L = r.left - 4, R = r.right + 4, T = r.top - 4, B = r.bottom + 4;
      const covers = [...document.querySelectorAll("a, button, input, select, textarea, video, iframe, [role='button']")].some(
        (el) =>
          !pill.contains(el) &&
          [...el.getClientRects()].some((b) => b.width > 0 && b.height > 0 && b.left < R && b.right > L && b.top < B && b.bottom > T),
      );
      pill.classList.toggle("away", covers);
    };
    const onScroll = () => {
      pillRef.current?.classList.add("away");
      clearTimeout(timer);
      timer = setTimeout(place, 700);
    };
    place();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", place);
    };
  }, [usable]);

  return (
    <>
      <canvas ref={canvasRef} className="swarm" aria-hidden="true" />
      {usable && (
        <div ref={pillRef} className="swarm-pill">
          <span className="swarm-dot" aria-hidden="true" />
          <span>
            {count.agents} agents · {count.built}/{count.total} built
          </span>
          <button type="button" onClick={() => replayRef.current()}>
            Replay
          </button>
        </div>
      )}
    </>
  );
}
