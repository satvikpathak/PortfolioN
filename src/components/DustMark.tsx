"use client";

import { useEffect, useRef } from "react";
import type { DustEngine, DustStyle } from "@/lib/dust/engine";

/** The silver, per theme: the same stops as the CSS gradient on .dust-text (globals.css), top to bottom. */
const SILVER: Record<"light" | "dark", DustStyle> = {
  light: {
    stops: [[0, "#1e1e1e"], [0.22, "#9a9a98"], [0.46, "#3c3c3a"], [0.6, "#0e0e0e"], [0.8, "#7c7c7a"], [1, "#2a2a2a"]],
    grain: [0.24, 0.24, 0.23],
  },
  dark: {
    stops: [[0, "#8a8a8a"], [0.22, "#f4f4f2"], [0.46, "#b8b8b6"], [0.6, "#6c6c6a"], [0.8, "#e2e2e0"], [1, "#9c9c9a"]],
    grain: [0.86, 0.86, 0.85],
  },
};

/**
 * Chapter 04's sign-off: the name across the footer in liquid silver, there from the start. The text is real HTML with
 * a silver gradient (no-JS, reduced motion, crawlers and any WebGL failure keep it; print gets solid ink). With motion
 * allowed, Northstar's particle engine (src/lib/dust, ported) draws the same letters in a canvas over the footer, and
 * only where the pointer or a finger passes do they turn to dust: grains shed from the letters around it, swirl and
 * flow back, and the silver closes again. The canvas takes no input; it runs only while the footer is on screen and
 * something moves, and sleeps otherwise. A theme switch repaints it in the same frame.
 */
export default function DustMark({ text }: { text: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const word = wordRef.current;
    const canvas = canvasRef.current;
    const footer = wrap?.closest("footer");
    if (!wrap || !word || !canvas || !footer) return;
    const html = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches || html.getAttribute("data-intro") === "skip") return;

    let alive = true;
    let refused = false; // reduced motion was switched on: the plain wordmark for the rest of the visit
    let engine: DustEngine | null = null;
    const cleanups: (() => void)[] = [];

    // the canvas covers the footer (room for the grains), placed from the wordmark's own box (it sits inside it)
    const place = () => {
      const f = footer.getBoundingClientRect();
      const w = wrap.getBoundingClientRect();
      canvas.style.left = `${f.left - w.left}px`;
      canvas.style.top = `${f.top - w.top}px`;
      canvas.style.width = `${f.width}px`;
      canvas.style.height = `${f.height}px`;
    };
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    const look = (): DustStyle => {
      const t = html.dataset.theme;
      return SILVER[t === "dark" || (t !== "light" && scheme.matches) ? "dark" : "light"];
    };
    // WebGL failed or its context was lost: the plain wordmark for the rest of the visit (no retry on the next event)
    let gaveUp = false;
    const off = () => {
      gaveUp = true;
      engine?.destroy();
      engine = null;
      wrap.classList.remove("dust-live");
    };

    const boot = async () => {
      await (document.fonts?.ready ?? Promise.resolve());
      const { createDustEngine } = await import("@/lib/dust/engine");
      // (reduced motion may have been switched on while the fonts or the engine loaded)
      if (!alive || refused || reduce.matches) return;

      // the canvas takes over once the agents have built the wordmark (it must not draw over their wireframe)
      const block = wrap.closest("[data-build]");
      const onScreen = new IntersectionObserver(([e]) => engine?.setVisible(e.isIntersecting));
      const start = () => {
        // (reduced motion switched on mid-visit: the observers below may still call this; the plain wordmark stays)
        if (engine || !alive || refused || gaveUp || reduce.matches || !html.classList.contains("ready") || block?.classList.contains("bp-wait")) return;
        // the canvas is shown before the engine is made: the engine sizes itself from the canvas's box, which is 0 x 0
        // while hidden (it then drew into a 1 x 1 canvas and the wordmark vanished); off() hides it again on failure
        wrap.classList.add("dust-live");
        place();
        try {
          engine = createDustEngine({ canvas, wordmark: word, intro: false, style: look(), onLost: off });
        } catch {
          return off(); // no WebGL2: the HTML wordmark stays
        }
        onScreen.observe(footer);
      };
      const built = new MutationObserver(start);
      if (block) built.observe(block, { attributes: true, attributeFilter: ["class"] });
      window.addEventListener("site:ready", start);
      start();

      const ro = new ResizeObserver(() => {
        if (!engine) return;
        place();
        engine.relayout();
      });
      ro.observe(footer);
      ro.observe(wrap);
      // the theme: repainted inside the same update (the switch's snapshot already has the new silver)
      const restyle = () => engine?.setStyle(look());
      const theme = new MutationObserver(restyle);
      theme.observe(html, { attributes: true, attributeFilter: ["data-theme"] });
      scheme.addEventListener("change", restyle);
      cleanups.push(() => {
        built.disconnect();
        onScreen.disconnect();
        ro.disconnect();
        theme.disconnect();
        scheme.removeEventListener("change", restyle);
        window.removeEventListener("site:ready", start);
      });
    };
    boot().catch(off);

    // reduced motion switched on mid-visit: the plain wordmark from then on
    const onReduce = () => {
      if (!reduce.matches) return;
      refused = true;
      off();
    };
    reduce.addEventListener("change", onReduce);
    return () => {
      alive = false;
      reduce.removeEventListener("change", onReduce);
      cleanups.forEach((f) => f());
      off();
    };
  }, []);

  return (
    <div ref={wrapRef} className="dust" aria-hidden="true">
      <span ref={wordRef} className="dust-text cap">
        <span>{text}</span>
      </span>
      <canvas ref={canvasRef} className="dust-canvas" />
    </div>
  );
}
