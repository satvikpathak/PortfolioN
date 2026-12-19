"use client";

import { useCallback, useEffect, useRef } from "react";
import { introWords } from "@/data/site";
import { startLiquid, type Liquid } from "./liquid";

/** Marks the page as ready: the hero lines reveal and the pixel image sharpens. */
export function markReady() {
  document.documentElement.classList.add("ready");
  window.dispatchEvent(new Event("site:ready"));
}

/**
 * Real loading progress for the page behind the intro: its eager images and the web fonts. Purely a readout: Enter
 * works at any moment and nothing waits for it. It only appears if something is still loading a quarter second in,
 * so a cached visit never sees it.
 */
function trackLoading(el: HTMLElement | null) {
  if (!el) return () => {};
  const imgs = Array.from(document.images).filter((i) => i.loading !== "lazy" && !i.closest("#intro"));
  const tasks: Promise<unknown>[] = [];
  const unhook: (() => void)[] = [];
  imgs
    .filter((i) => !i.complete)
    .forEach((i) =>
      tasks.push(
        new Promise((res) => {
          const settle = () => {
            i.removeEventListener("load", settle);
            i.removeEventListener("error", settle);
            res(null);
          };
          i.addEventListener("load", settle);
          i.addEventListener("error", settle);
          unhook.push(settle);
        }),
      ),
    );
  if (document.fonts && document.fonts.status !== "loaded") tasks.push(document.fonts.ready);
  if (!tasks.length) return () => {};
  let alive = true;
  let done = 0;
  const show = () => {
    if (!alive) return;
    const pct = Math.round((done / tasks.length) * 100);
    el.textContent = `Loading ${pct}%`;
    el.classList.toggle("done", pct >= 100);
  };
  const appear = window.setTimeout(() => {
    if (done < tasks.length) {
      el.classList.add("on");
      show();
    }
  }, 250);
  tasks.forEach((t) =>
    t
      .catch(() => {})
      .then(() => {
        done += 1;
        show();
      }),
  );
  return () => {
    alive = false;
    window.clearTimeout(appear);
    unhook.forEach((settle) => settle());
  };
}

/**
 * Charcoal intro with the out-of-focus silver band that the pointer brings into focus, shown on every visit. The layout's head script turns it on before paint;
 * crawlers and no-JS readers never see it, and the whole page sits in the HTML underneath.
 */
export default function IntroGate() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liquidRef = useRef<Liquid | null>(null);
  const leaving = useRef(false);
  const timer = useRef(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const loadRef = useRef<HTMLParagraphElement>(null);
  const showStill = () => rootRef.current?.classList.add("still");

  const enter = useCallback((x?: number, y?: number) => {
    // already open (the head script took an early press): a replayed click must not run the wipe and refocus later
    if (leaving.current || document.documentElement.getAttribute("data-intro") !== "show") return;
    leaving.current = true;
    const root = rootRef.current;
    const html = document.documentElement;
    // the page colour opens out from where the visitor clicked (centre for the keyboard)
    root?.style.setProperty("--x", `${x ?? window.innerWidth / 2}px`);
    root?.style.setProperty("--y", `${y ?? window.innerHeight / 2}px`);
    root?.classList.add("in");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = window.setTimeout(
      () => {
        html.setAttribute("data-intro", "done");
        const main = document.getElementById("main");
        main?.removeAttribute("aria-hidden");
        if (main) main.inert = false;
        liquidRef.current?.destroy();
        liquidRef.current = null;
        markReady();
        // deep links (/#work) land where they point once the intro is gone
        let id = window.location.hash.slice(1);
        try {
          id = decodeURIComponent(id);
        } catch {
          // a malformed fragment: look it up as written
        }
        const target = id ? document.getElementById(id) : null;
        if (target) {
          target.scrollIntoView();
          if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        }
        // hand keyboard and screen-reader focus to the page itself
        (target ?? document.getElementById("hero-h"))?.focus({ preventScroll: true });
      },
      reduced ? 0 : 1050,
    );
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (html.getAttribute("data-intro") !== "show") {
      html.classList.add("js-on");
      markReady();
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) showStill();
    else if (canvasRef.current) {
      let liquid: Liquid | null = null;
      try {
        liquid = startLiquid(canvasRef.current, () => {
          liquidRef.current = null;
          showStill();
        });
      } catch {
        liquid = null;
      }
      if (liquid) liquidRef.current = liquid;
      else showStill();
    }
    // Hidden from screen readers while the intro is up; still in the DOM for crawlers and no-JS readers.
    const main = document.getElementById("main");
    main?.setAttribute("aria-hidden", "true");
    if (main) main.inert = true;
    buttonRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (html.getAttribute("data-intro") !== "show") return;
      // keep Tab on the one control while the intro is up
      if (e.key === "Tab") {
        e.preventDefault();
        buttonRef.current?.focus();
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        enter();
      }
    };
    window.addEventListener("keydown", onKey);
    const stopLoad = trackLoading(loadRef.current);
    // the gate works from here on, so the head script's 6 s safety removal can stand down
    html.classList.add("js-on");
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener("keydown", onKey);
      stopLoad();
      // unmounted mid-wipe: never leave the page hidden behind a gate that is gone
      if (leaving.current && html.getAttribute("data-intro") === "show") {
        html.setAttribute("data-intro", "done");
        const m = document.getElementById("main");
        m?.removeAttribute("aria-hidden");
        if (m) m.inert = false;
        markReady();
      }
      liquidRef.current?.destroy();
      liquidRef.current = null;
    };
  }, [enter]);

  return (
    <div
      id="intro"
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome"
      onClick={(e) => enter(e.clientX, e.clientY)}
    >
      <canvas ref={canvasRef} className="intro-gl" aria-hidden="true" />
      <div className="intro-still" aria-hidden="true" />
      <p className="intro-strip" aria-hidden="true">
        {introWords.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </p>
      <button
        ref={buttonRef}
        type="button"
        className="intro-enter"
        onClick={(e) => {
          e.stopPropagation();
          // a keyboard "click" reports 0,0: open from the centre instead
          enter(e.detail ? e.clientX : undefined, e.detail ? e.clientY : undefined);
        }}
      >
        Enter
        <small>or press Enter</small>
      </button>
      <p ref={loadRef} className="intro-load" aria-hidden="true" />
      <div className="intro-fade" aria-hidden="true" />
      <div className="intro-wipe" aria-hidden="true" />
    </div>
  );
}
