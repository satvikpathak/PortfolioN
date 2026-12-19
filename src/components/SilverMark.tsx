"use client";

import { useEffect, useRef } from "react";

/**
 * Chapter 04's sign-off: the name as a liquid-silver wordmark across the footer. The text is in the HTML (a silver
 * gradient in CSS, so no-JS, reduced motion and crawlers get a finished wordmark); with motion allowed a 2D canvas
 * takes over and draws it as molten metal: rows of the letters ripple away from the pointer (or a finger, or the
 * moment it scrolls into view on a phone), and a soft highlight follows across the metal. The canvas runs only while
 * the ripple is alive and the wordmark is on screen; idle, it draws nothing.
 */
export default function SilverMark({ text }: { text: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // the letters must match the CSS ones glyph for glyph: without canvas font-stretch (older Safari) the CSS silver
    // wordmark stays, which is the same design without the ripple
    if (!("fontStretch" in ctx)) return;
    const word = wrap.querySelector<HTMLElement>(".silver-text");
    const mask = document.createElement("canvas");
    const mctx = mask.getContext("2d");
    if (!mctx || !word) return;

    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;
    let visible = false;
    let energy = 0;
    let px = -1;
    let py = -1;
    let hx = 0.5;
    let t = 0;
    let last = 0;
    let dark = false;

    // the letters as a white mask, drawn with the page's own display font at the size the CSS gives the text
    const layout = () => {
      const r = wrap.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(r.width * dpr));
      H = Math.max(1, Math.round(r.height * dpr));
      canvas.width = W;
      canvas.height = H;
      mask.width = W;
      mask.height = H;
      const cs = getComputedStyle(word);
      const raw = word.textContent || "";
      const text = cs.textTransform === "uppercase" ? raw.toUpperCase() : raw;
      // the canvas font shorthand takes no percentage width, so the letters are drawn condensed and then scaled to
      // the exact width the CSS gives the text (measured from the text itself), which keeps the two in register
      const c2 = mctx as CanvasRenderingContext2D & { fontStretch?: string; letterSpacing?: string };
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.clearRect(0, 0, W, H);
      mctx.fillStyle = "#fff";
      mctx.textBaseline = "alphabetic";
      mctx.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * dpr}px ${cs.fontFamily}`;
      if ("fontStretch" in c2) c2.fontStretch = "condensed";
      const ls = parseFloat(cs.letterSpacing) || 0;
      if (ls && "letterSpacing" in c2) c2.letterSpacing = `${ls * dpr}px`;
      const range = document.createRange();
      range.selectNodeContents(word);
      const tr = range.getBoundingClientRect();
      const m = mctx.measureText(text);
      const sx = m.width > 0 ? (tr.width * dpr) / m.width : 1;
      const x0 = (tr.left - r.left) * dpr;
      const y = (tr.top - r.top) * dpr + (m.fontBoundingBoxAscent || m.actualBoundingBoxAscent) + ((tr.height * dpr) - ((m.fontBoundingBoxAscent || 0) + (m.fontBoundingBoxDescent || 0))) / 2;
      mctx.setTransform(sx, 0, 0, 1, x0, 0);
      mctx.fillText(text, 0, y);
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      dark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
    };

    const draw = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      t += dt;
      energy *= Math.pow(0.18, dt); // about 1.6 s to settle
      ctx.clearRect(0, 0, W, H);
      // the molten rows: each 2-device-pixel band of the letters shifts sideways, most near the pointer
      const band = 2 * dpr;
      const cy = py < 0 ? H / 2 : py * dpr;
      const cx = px < 0 ? W * hx : px * dpr;
      for (let y = 0; y < H; y += band) {
        const near = Math.exp(-Math.pow((y - cy) / (H * 0.55), 2));
        const dx = energy * (H * 0.05) * near * Math.sin(y / (H * 0.09) - t * 7 + cx / (W * 0.08));
        ctx.drawImage(mask, 0, y, W, band, dx, y, W, band);
      }
      // the metal: banded silver, then a soft highlight under the pointer
      ctx.globalCompositeOperation = "source-in";
      const g = ctx.createLinearGradient(0, 0, 0, H);
      const stops = dark
        ? ["#8a8a8a", "#f4f4f2", "#b8b8b6", "#6c6c6a", "#e2e2e0", "#9c9c9a"]
        : ["#1e1e1e", "#9a9a98", "#3c3c3a", "#0e0e0e", "#7c7c7a", "#2a2a2a"];
      stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-atop";
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, H * 1.1);
      glow.addColorStop(0, dark ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.42)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
      if (visible && energy > 0.004 && !reduce.matches) raf = requestAnimationFrame(draw);
      else last = 0;
    };
    const wake = () => {
      if (!raf && visible && !reduce.matches) raf = requestAnimationFrame(draw);
    };
    // a direct redraw (resize, theme) replaces any frame already queued, so there is only ever one loop
    const redraw = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      draw(performance.now());
    };

    const onMove = (e: PointerEvent) => {
      if (!visible) return;
      const r = wrap.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      // within reach of the wordmark (a band above and below it)
      if (x < -40 || x > r.width + 40 || y < -r.height * 0.6 || y > r.height * 1.6) return;
      const moved = px < 0 ? 1 : Math.min(1, Math.hypot(x - px, y - py) / 40);
      px = x;
      py = Math.min(r.height, Math.max(0, y));
      energy = Math.min(1, energy + 0.25 * moved + 0.05);
      wake();
    };
    const onLeave = () => {
      px = -1;
      py = -1;
    };

    const io = new IntersectionObserver(([e]) => {
      const was = visible;
      visible = e.isIntersecting;
      // coming into view: one slow ripple, so phones (no hover) see it come alive too
      if (visible && !was) {
        energy = Math.max(energy, 0.7);
        hx = 0.15;
        wake();
      }
    });

    let ro: ResizeObserver | null = null;
    const start = () => {
      layout();
      wrap.classList.add("silver-live");
      redraw();
      ro = new ResizeObserver(() => {
        layout();
        redraw();
      });
      ro.observe(wrap);
      io.observe(wrap);
    };
    // the display font must be in before the letters are drawn
    let alive = true;
    (document.fonts?.ready ?? Promise.resolve()).then(() => alive && start());
    const theme = new MutationObserver(() => {
      if (!wrap.classList.contains("silver-live")) return;
      layout();
      redraw();
    });
    // reduced motion switched on mid-visit: settle the metal at once (a still frame, no ripple from then on)
    const onReduce = () => {
      if (!reduce.matches || !wrap.classList.contains("silver-live")) return;
      energy = 0;
      redraw();
    };
    reduce.addEventListener("change", onReduce);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // with no theme chosen the page follows the system: an OS switch to dark (or light) mid-visit repaints the metal
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    const onScheme = () => {
      if (!wrap.classList.contains("silver-live")) return;
      layout();
      redraw();
    };
    scheme.addEventListener("change", onScheme);
    window.addEventListener("pointermove", onMove, { passive: true });
    wrap.addEventListener("pointerleave", onLeave);
    return () => {
      alive = false;
      reduce.removeEventListener("change", onReduce);
      scheme.removeEventListener("change", onScheme);
      cancelAnimationFrame(raf);
      io.disconnect();
      ro?.disconnect();
      theme.disconnect();
      window.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerleave", onLeave);
      wrap.classList.remove("silver-live");
    };
  }, []);

  return (
    <div ref={wrapRef} className="silver" aria-hidden="true">
      <span className="silver-text cap">{text}</span>
      <canvas ref={canvasRef} className="silver-canvas" />
    </div>
  );
}
