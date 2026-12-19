"use client";

import { useEffect, useRef } from "react";
import { NARRATIVE } from "@/data/site";

const fmt = (n: number, suffix: string) => `${n.toLocaleString("en-US")}${suffix}`;
/** How long the count takes, and its easing (fast start, slow settle on the real number). */
const COUNT_MS = 1400;
const ease = (k: number) => 1 - Math.pow(1 - k, 4);
/** If the swarm is still building other hero blocks this long after the intro has gone, count once the numbers are built. */
const FAILSAFE_MS = 9000;

/**
 * The hero's real numbers, grouped by project. The server HTML carries the final values, so crawlers, no-JS and
 * reduced motion read the finished numbers. With the intro on a first visit, each number counts up from 0 once, as soon
 * as the swarm has built every block of the hero. The final value always sits underneath (hidden) to hold the width,
 * so the count never moves the layout; screen readers get the final value only.
 */
export default function HeroFacts() {
  const ref = useRef<HTMLDListElement>(null);

  useEffect(() => {
    const root = ref.current;
    const hero = root?.closest<HTMLElement>(".hero");
    if (!root || !hero) return;
    const html = document.documentElement;
    // the same rule as the swarm: only a first visit that shows the intro, and never with reduced motion
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches || html.getAttribute("data-intro") !== "show") return;
    const items = [...root.querySelectorAll<HTMLElement>(".hf")].map((el) => ({
      run: el.querySelector<HTMLElement>(".hf-run")!,
      to: Number(el.dataset.to),
      suffix: el.dataset.suffix ?? "",
    }));
    if (items.some((i) => !i.run || !Number.isFinite(i.to))) return;
    const paint = (k: number) => items.forEach((i) => (i.run.textContent = fmt(Math.round(i.to * k), i.suffix)));
    paint(0);
    root.classList.add("hf-arm");

    let started = false;
    let late = false;
    let raf = 0;
    let failsafe = 0;
    const finish = () => {
      cancelAnimationFrame(raf);
      reduce.removeEventListener("change", onReduce);
      paint(1);
      root.classList.remove("hf-arm");
    };
    const start = () => {
      if (started) return;
      started = true;
      stop();
      const r = hero.getBoundingClientRect();
      // nobody is looking (scrolled away, or the tab is hidden): just show the numbers
      if (document.hidden || r.bottom <= 0 || r.top >= window.innerHeight) return finish();
      const t0 = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / COUNT_MS);
        paint(ease(k));
        if (k < 1) raf = requestAnimationFrame(tick);
        else finish();
      };
      raf = requestAnimationFrame(tick);
    };
    // built = the intro is gone and no block of the hero is still waiting for the swarm (or the swarm never started);
    // past the failsafe, the numbers' own block being built is enough (never count behind a block that is still hidden)
    const check = () => {
      if (!html.classList.contains("ready")) return;
      if (!html.classList.contains("bp") || !hero.querySelector("[data-build].bp-wait") || (late && !root.classList.contains("bp-wait"))) start();
    };
    const onReady = () => {
      clearTimeout(failsafe);
      failsafe = window.setTimeout(() => {
        late = true;
        check();
      }, FAILSAFE_MS);
      check();
    };
    // reduced motion switched on mid-visit (before or during the count): the final numbers at once
    function onReduce() {
      if (!reduce.matches) return;
      started = true;
      stop();
      finish();
    }
    reduce.addEventListener("change", onReduce);
    const watch = new MutationObserver(check);
    watch.observe(hero, { subtree: true, attributes: true, attributeFilter: ["class"] });
    // the waiting ends (the count itself keeps listening for reduced motion until finish)
    function stop() {
      watch.disconnect();
      clearTimeout(failsafe);
      window.removeEventListener("site:ready", onReady);
    }
    if (html.classList.contains("ready")) onReady();
    else window.addEventListener("site:ready", onReady);
    return () => {
      stop();
      reduce.removeEventListener("change", onReduce);
      cancelAnimationFrame(raf);
      root.classList.remove("hf-arm");
      paint(1);
    };
  }, []);

  return (
    <dl className="hero-facts" ref={ref} data-build="Numbers" aria-label={NARRATIVE.idea.label}>
      {NARRATIVE.idea.facts.map((g) => (
        <div className="hf-g" key={g.project}>
          <dt>{g.project}</dt>
          {g.items.map((f) => {
            const final = fmt(f.to, f.suffix);
            return (
              <dd className="hf" key={f.label} data-to={f.to} data-suffix={f.suffix}>
                <span className="hf-n" aria-hidden="true">
                  <span className="hf-fin">{final}</span>
                  <span className="hf-run">{final}</span>
                </span>
                <span className="hf-sr">{final} </span>
                <span className="hf-l">{f.label}</span>
              </dd>
            );
          })}
        </div>
      ))}
    </dl>
  );
}
