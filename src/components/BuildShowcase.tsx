"use client";

import { useEffect, useRef } from "react";
import LiveFrame from "@/components/LiveFrame";
import { NARRATIVE, projects } from "@/data/site";

const BEATS = ["Problem", "What I built", "Result"] as const;
const shown = projects.filter((p) => NARRATIVE.build.beats[p.title]);

/**
 * Chapter 02, Build. The headline projects told in three beats each: the problem, what I built, the result (a real
 * number where one exists, a real fact otherwise; NARRATIVE.build.beats).
 *
 * In the HTML it is a plain list, each project with its three beats and its still: that is what reduced motion, no-JS
 * readers and crawlers get. With motion allowed the script pins it: the page holds still
 * while scrolling drives the story. Paper turns to ink as the chapter opens, each project comes forward out of the
 * dark, its picture grows into a framed card and its clip plays on "What I built", a field of dots draws its initial,
 * and the result lands; then it falls back and the next comes forward. Ink turns back to paper at the end. Phones get the
 * same pinned story in one column (the card on top, the beats one at a time below it).
 *
 * The card is the live site (LiveFrame): it is mounted when its project reaches "What I built" and removed when the
 * project leaves, so at most one live site runs, and never one that is off screen. Only transform, opacity and
 * clip-path animate, from one rAF-throttled scroll handler that runs while the chapter is on screen.
 */
export default function BuildShowcase() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop = () => {};

    const run = () => {
      const items = [...root.querySelectorAll<HTMLElement>(".bs-p")];
      const glyph = root.querySelector<HTMLCanvasElement>(".bs-glyph");
      const curtain = root.querySelector<HTMLElement>(".bs-ink");
      const rail = root.querySelector<HTMLElement>(".bs-rail i");
      const N = items.length;
      const STEPS = N * BEATS.length;
      root.classList.add("bs-pin");

      // the dot field: each project's initial sampled once into target points
      const ctx = glyph?.getContext("2d") ?? null;
      let gw = 0;
      let gh = 0;
      let dpr = 1;
      const DOTS = 150;
      const seeds = Array.from({ length: DOTS }, (_, i) => ({ a: (i * 2.399963) % (Math.PI * 2), r: 0.35 + ((i * 0.618034) % 1) * 0.65 }));
      let targets: [number, number][][] = [];
      const sample = () => {
        if (!glyph || !ctx) return;
        const r = glyph.getBoundingClientRect();
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        gw = Math.max(1, Math.round(r.width * dpr));
        gh = Math.max(1, Math.round(r.height * dpr));
        glyph.width = gw;
        glyph.height = gh;
        const off = document.createElement("canvas");
        const S = 120;
        off.width = S;
        off.height = S;
        const o = off.getContext("2d");
        if (!o) return;
        const font = getComputedStyle(root).getPropertyValue("--font-display") || "sans-serif";
        targets = items.map((li) => {
          o.clearRect(0, 0, S, S);
          o.fillStyle = "#fff";
          o.textAlign = "center";
          o.textBaseline = "middle";
          o.font = `900 ${S * 0.92}px ${font}, sans-serif`;
          o.fillText((li.dataset.title || "?").charAt(0).toUpperCase(), S / 2, S / 2 + S * 0.04);
          const px = o.getImageData(0, 0, S, S).data;
          const pts: [number, number][] = [];
          for (let y = 0; y < S; y += 3) for (let x = 0; x < S; x += 3) if (px[(y * S + x) * 4 + 3] > 128) pts.push([x / S, y / S]);
          // spread the dots over the letter evenly
          return Array.from({ length: DOTS }, (_, i) => pts[Math.floor((i / DOTS) * pts.length)] || [0.5, 0.5]);
        });
      };
      const drawGlyph = (project: number, form: number) => {
        if (!ctx || !targets[project]) return;
        ctx.clearRect(0, 0, gw, gh);
        const t = targets[project];
        const ease = 1 - Math.pow(1 - form, 3);
        const size = Math.min(gw, gh);
        const ox = (gw - size) / 2;
        const oy = (gh - size) / 2;
        const dot = Math.max(1.1, size / 120);
        const rgb = getComputedStyle(root).getPropertyValue("--paper-rgb").trim().split(/\s+/).join(",") || "243,242,239";
        ctx.fillStyle = `rgba(${rgb},0.9)`;
        for (let i = 0; i < DOTS; i++) {
          const s = seeds[i];
          const fx = gw / 2 + Math.cos(s.a + project) * s.r * gw * 0.55;
          const fy = gh / 2 + Math.sin(s.a + project) * s.r * gh * 0.55;
          const x = fx + (ox + t[i][0] * size - fx) * ease;
          const y = fy + (oy + t[i][1] * size - fy) * ease;
          ctx.globalAlpha = 0.25 + 0.75 * ease;
          ctx.beginPath();
          ctx.arc(x, y, dot, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      };

      let raf = 0;
      let on = false;
      // the project whose live site may run (its card is mounted by LiveFrame while its item carries data-live)
      let liveAt = -1;
      const setLive = (k: number) => {
        if (k === liveAt) return;
        liveAt = k;
        items.forEach((li, i) => li.toggleAttribute("data-live", i === k));
      };
      const update = () => {
        raf = 0;
        const r = root.getBoundingClientRect();
        const h = window.innerHeight;
        const run = Math.max(1, r.height - h);
        // 0..1 through the pinned stretch; the first and last 8% are the curtain
        const q = Math.min(1, Math.max(0, -r.top / run));
        const IN = 0.08;
        const inner = Math.min(1, Math.max(0, (q - IN) / (1 - 2 * IN)));
        // the ink rises as the stage arrives (its edge moving twice as fast as the page), and falls away at the end
        const arrive = Math.min(1, Math.max(0, (h - r.top) / h));
        const close = q > 1 - IN ? (q - (1 - IN)) / IN : 0;
        if (curtain) curtain.style.clipPath = `inset(${((1 - Math.min(1, arrive * 1.15)) * 100).toFixed(2)}% 0 ${(close * 100).toFixed(2)}% 0)`;
        root.style.setProperty("--open", (Math.min(1, arrive * 1.15) * (1 - close)).toFixed(3));
        // the ink under the nav: the nav turns to ink with it, so no paper band sits over the chapter
        const inkTop = r.top + (1 - Math.min(1, arrive * 1.15)) * h;
        const inkBottom = Math.min(r.bottom, h * (1 - close));
        document.documentElement.toggleAttribute("data-ink", inkTop <= 28 && inkBottom >= 28);
        const step = Math.min(STEPS - 0.001, inner * STEPS);
        const project = Math.floor(step / BEATS.length);
        const beat = Math.floor(step) % BEATS.length;
        const within = step - Math.floor(step);
        items.forEach((li, i) => {
          // the last stretch of a result hands over to the next project (the last project stays until the curtain)
          const handover = beat === BEATS.length - 1 && project < N - 1 ? Math.max(0, within - 0.6) / 0.4 : 0;
          const d = i - (project + handover);
          li.style.setProperty("--d", d.toFixed(3));
          li.style.opacity = Math.max(0, 1 - Math.abs(d) * 1.6).toFixed(3);
          li.toggleAttribute("data-on", i === project);
          // the projects not on show are invisible: out of the tab order and the accessibility tree too
          li.toggleAttribute("inert", i !== project);
          if (i === project) li.dataset.beat = String(beat);
        });
        if (rail) rail.style.transform = `scaleX(${inner.toFixed(4)})`;
        // the dots form during "What I built" and hold through the result
        drawGlyph(project, beat === 0 ? 0 : beat === 1 ? Math.min(1, within * 1.6) : 1);
        // the project on show runs its live site while the chapter holds the screen (loading from the problem beat,
        // so it is ready when the card grows in "What I built")
        setLive(on && !document.hidden && q > 0 && q < 1 ? project : -1);
      };
      const onScroll = () => {
        if (on && !raf) raf = requestAnimationFrame(update);
      };
      const io = new IntersectionObserver(([e]) => {
        on = e.isIntersecting;
        if (on) onScroll();
        else {
          setLive(-1);
          document.documentElement.removeAttribute("data-ink");
        }
      });
      const ro = new ResizeObserver(() => {
        sample();
        onScroll();
      });
      let alive = true;
      (document.fonts?.ready ?? Promise.resolve()).then(() => {
        if (!alive) return;
        sample();
        update();
      });
      io.observe(root);
      // the glyph re-samples when it changes size; the section and the window decide the curtain, the beat and the nav
      if (glyph) ro.observe(glyph);
      ro.observe(root);
      window.addEventListener("resize", onScroll);
      // a hidden tab plays nothing; back in view, the beat decides again
      const onVis = () => {
        if (document.hidden) setLive(-1);
        else onScroll();
      };
      document.addEventListener("visibilitychange", onVis);
      // the theme switched while the page rests: the dots take the new paper colour
      const theme = new MutationObserver(() => onScroll());
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      const scheme = window.matchMedia("(prefers-color-scheme: dark)");
      scheme.addEventListener("change", onScroll);
      window.addEventListener("scroll", onScroll, { passive: true });
      update();
      return () => {
        alive = false;
        io.disconnect();
        ro.disconnect();
        theme.disconnect();
        scheme.removeEventListener("change", onScroll);
        document.removeEventListener("visibilitychange", onVis);
        cancelAnimationFrame(raf);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
        setLive(-1);
        root.classList.remove("bs-pin");
        root.style.removeProperty("--open");
        items.forEach((li) => {
          li.style.removeProperty("--d");
          li.style.removeProperty("opacity");
          li.removeAttribute("data-on");
          li.removeAttribute("inert");
          delete li.dataset.beat;
        });
        if (curtain) curtain.style.clipPath = "";
        document.documentElement.removeAttribute("data-ink");
      };
    };

    const apply = () => {
      stop();
      // html.js: set before the first paint for visitors (not crawlers), and the pinned CSS keys on it too
      stop = !reduce.matches && document.documentElement.classList.contains("js") ? run() : () => {};
    };
    apply();
    reduce.addEventListener("change", apply);
    return () => {
      reduce.removeEventListener("change", apply);
      stop();
    };
  }, []);

  return (
    <section ref={ref} className="bs" aria-label="How the headline projects were built" style={{ "--steps": shown.length * BEATS.length } as React.CSSProperties}>
      <div className="bs-stage">
        <div className="bs-ink" aria-hidden="true" />
        <canvas className="bs-glyph" aria-hidden="true" />
        <ol className="bs-list" role="list">
          {shown.map((p, i) => {
            const b = NARRATIVE.build.beats[p.title];
            return (
              <li key={p.title} className="bs-p" data-title={p.title} data-beat="0" data-live-host="">
                <div className="bs-copy">
                  <p className="bs-n">
                    {String(i + 1).padStart(2, "0")} / {String(shown.length).padStart(2, "0")} · {p.kind}
                  </p>
                  <h3 className="cap bs-t">{p.title}</h3>
                  <dl className="bs-beats">
                    {[b.problem, b.built, b.result].map((text, k) => (
                      <div key={BEATS[k]} className={`bs-b bs-b${k}`}>
                        <dt>{BEATS[k]}</dt>
                        <dd>{text}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <figure className="bs-media">
                  <LiveFrame p={p} chrome />
                </figure>
                {/* phones: the site's link sits at the foot of the stage, by the chapter progress */}
                {p.liveUrl && (
                  <a className="bs-open" href={p.liveUrl} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true">
                    Open <span>↗</span>
                  </a>
                )}
              </li>
            );
          })}
        </ol>
        <p className="bs-rail" aria-hidden="true">
          <i />
        </p>
      </div>
    </section>
  );
}
