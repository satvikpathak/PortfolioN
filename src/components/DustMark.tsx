"use client";

import { useEffect, useRef } from "react";

/**
 * Chapter 04's sign-off: the name across the footer, drawn in dust. The text is in the HTML in solid ink (no-JS,
 * reduced motion, crawlers, print and any WebGL failure get the finished wordmark, in the same place and size). With
 * motion allowed, Northstar's particle intro (src/lib/dust, ported) takes over once the footer comes into view: grains
 * pour in along streams from the footer's edges, settle into the letters and solidify into crisp type. The pointer (or
 * a finger) brushes the grains aside and they spring back. The canvas covers the footer (so the streams have room) and
 * takes no input; it runs only while the footer is on screen and something moves, and sleeps otherwise.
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
    let engine: import("@/lib/dust/engine").DustEngine | null = null;
    const cleanups: (() => void)[] = [];

    // the canvas covers the footer, placed from the wordmark's own box (it is positioned inside it)
    const place = () => {
      const f = footer.getBoundingClientRect();
      const w = wrap.getBoundingClientRect();
      canvas.style.left = `${f.left - w.left}px`;
      canvas.style.top = `${f.top - w.top}px`;
      canvas.style.width = `${f.width}px`;
      canvas.style.height = `${f.height}px`;
    };
    // the wordmark's ink colour (it follows the theme)
    // (read from the wrapper: the letters themselves are transparent while the dust draws them)
    const ink = (): [number, number, number] => {
      const m = getComputedStyle(wrap).color.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
      return [m[0] / 255, m[1] / 255, m[2] / 255];
    };
    const off = () => {
      engine?.destroy();
      engine = null;
      wrap.classList.remove("dust-live");
    };

    const boot = async () => {
      await (document.fonts?.ready ?? Promise.resolve());
      const { createDustEngine } = await import("@/lib/dust/engine");
      // (reduced motion may have been switched on while the fonts or the engine loaded)
      if (!alive || refused || reduce.matches) return;
      place();
      try {
        engine = createDustEngine({ canvas, wordmark: word, intro: true, onLost: off });
      } catch {
        return off(); // no WebGL2: the HTML wordmark stays
      }
      engine.setColor(ink());
      wrap.classList.add("dust-live");

      // the intro begins once the wordmark is well in view and built (the swarm may still be drawing it)
      const block = wrap.closest("[data-build]");
      let inView = false;
      const tryStart = () => {
        if (inView && html.classList.contains("ready") && !block?.classList.contains("bp-wait")) engine?.start();
      };
      const seen = new IntersectionObserver(([e]) => {
        inView = e.intersectionRatio >= 0.6 || (e.isIntersecting && e.intersectionRect.height >= window.innerHeight * 0.25);
        tryStart();
      }, { threshold: [0, 0.25, 0.6, 1] });
      seen.observe(wrap);
      const built = new MutationObserver(tryStart);
      if (block) built.observe(block, { attributes: true, attributeFilter: ["class"] });
      window.addEventListener("site:ready", tryStart);
      // on screen at all: run; off screen: nothing runs
      const onScreen = new IntersectionObserver(([e]) => engine?.setVisible(e.isIntersecting));
      onScreen.observe(footer);
      const ro = new ResizeObserver(() => {
        place();
        engine?.relayout();
      });
      ro.observe(footer);
      ro.observe(wrap);
      const recolor = () => engine?.setColor(ink());
      const theme = new MutationObserver(recolor);
      theme.observe(html, { attributes: true, attributeFilter: ["data-theme", "class"] });
      const scheme = window.matchMedia("(prefers-color-scheme: dark)");
      scheme.addEventListener("change", recolor);
      cleanups.push(() => {
        seen.disconnect();
        built.disconnect();
        onScreen.disconnect();
        ro.disconnect();
        theme.disconnect();
        scheme.removeEventListener("change", recolor);
        window.removeEventListener("site:ready", tryStart);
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
