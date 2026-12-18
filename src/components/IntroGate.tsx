"use client";

import { useCallback, useEffect, useRef } from "react";
import { introStrip } from "@/data/site";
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
      const main = document.getElementById("main");
      if (main) main.inert = false;
      markReady();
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
        const liquid = startLiquid(canvas, "SP", font);
        if (liquid) liquidRef.current = liquid;
        else showStill();
      });
    }
    const main = document.getElementById("main");
    if (main) main.inert = true;
    buttonRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (html.getAttribute("data-intro") !== "show") return;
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
    <div id="intro" ref={rootRef} role="dialog" aria-label="Welcome" onClick={enter}>
      <canvas ref={canvasRef} className="intro-gl" aria-hidden="true" />
      <div className="intro-still" aria-hidden="true">
        SP
      </div>
      <div className="intro-strip" aria-hidden="true">
        {introStrip.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <button ref={buttonRef} type="button" className="intro-enter" onClick={(e) => (e.stopPropagation(), enter())}>
        <span>Click to enter</span>
      </button>
    </div>
  );
}
