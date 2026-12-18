"use client";

import { useCallback, useEffect, useRef } from "react";
import { intro } from "@/data/site";
import { startLiquid, type Liquid } from "./liquid";

const KEY = "sp-intro";

/** Marks the page as ready: the hero lines reveal and the pixel image sharpens. */
export function markReady() {
  document.documentElement.classList.add("ready");
  window.dispatchEvent(new Event("site:ready"));
}

/**
 * Black intro screen with the liquid-silver mark. Shown once per browser session; the layout's head script decides
 * before paint, so returning visitors and no-JS readers go straight to the page.
 */
export default function IntroGate() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const liquidRef = useRef<Liquid | null>(null);
  const leaving = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  /** Static silver mark instead of the shader (reduced motion is handled in CSS; this covers missing WebGL). */
  const showStill = () => rootRef.current?.classList.add("still");

  const enter = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {}
    const finish = () => {
      const html = document.documentElement;
      html.setAttribute("data-intro", "leaving");
      document.getElementById("main")?.removeAttribute("aria-hidden");
      markReady();
      // hand keyboard and screen-reader focus to the page itself
      document.getElementById("hero-h")?.focus({ preventScroll: true });
      window.setTimeout(() => {
        html.setAttribute("data-intro", "done");
        liquidRef.current?.destroy();
        liquidRef.current = null;
      }, 700);
    };
    if (liquidRef.current) liquidRef.current.flood().then(finish);
    else finish();
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("js-on");
    if (html.getAttribute("data-intro") !== "show") {
      markReady();
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;
    if (!reduced && canvasRef.current) {
      const canvas = canvasRef.current;
      const font = getComputedStyle(html).getPropertyValue("--font-display").trim() || "sans-serif";
      document.fonts
        .load(`italic 900 100px ${font}`)
        .catch(() => [])
        .then(() => {
        // the visitor may already have entered while the font loaded
        if (cancelled || leaving.current) return;
        const liquid = startLiquid(canvas, "SP", font, () => {
          // release its listeners too, then show the still mark
          liquidRef.current?.destroy();
          liquidRef.current = null;
          showStill();
        });
        if (liquid) liquidRef.current = liquid;
        else showStill();
      });
    }
    // Hidden from screen readers while the intro is up; still in the DOM for crawlers and no-JS readers.
    document.getElementById("main")?.setAttribute("aria-hidden", "true");
    buttonRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (html.getAttribute("data-intro") !== "show") return;
      // the page stays in the DOM underneath (crawlers read it); keep Tab on the one control while the intro is up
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
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKey);
      liquidRef.current?.destroy();
      liquidRef.current = null;
    };
  }, [enter]);

  return (
    <div id="intro" ref={rootRef} role="dialog" aria-modal="true" aria-label="Welcome" onClick={enter}>
      <canvas ref={canvasRef} className="intro-gl" aria-hidden="true" />
      <div className="intro-still" aria-hidden="true">
        SP
      </div>
      <p className="intro-c intro-tl" aria-hidden="true">
        {intro.name}
      </p>
      <p className="intro-c intro-tr" aria-hidden="true">
        {intro.index}
      </p>
      <p className="intro-c intro-bl" aria-hidden="true">
        {intro.tagline}
      </p>
      <button ref={buttonRef} type="button" className="intro-enter" onClick={(e) => (e.stopPropagation(), enter())}>
        <span className="intro-go">Enter</span>
        <small>or press Enter</small>
      </button>
    </div>
  );
}
