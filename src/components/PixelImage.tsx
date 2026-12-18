"use client";

import { useEffect, useRef } from "react";

/**
 * A plain <img> (what crawlers and no-JS readers get) with a canvas on top that starts as big grey pixels and
 * sharpens into the image once the page is ready, then fades away.
 */
export default function PixelImage({ src, alt }: { src: string; alt: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      canvas.style.display = "none";
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const tmp = document.createElement("canvas");
    const tc = tmp.getContext("2d")!;
    let raf = 0;
    const draw = (cell: number, grey: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const sw = Math.max(1, Math.round(w / cell));
      const sh = Math.max(1, Math.round(h / cell));
      tmp.width = sw;
      tmp.height = sh;
      const ir = img.naturalWidth / img.naturalHeight;
      const cr = w / h;
      let iw = img.naturalWidth;
      let ih = img.naturalHeight;
      let ix = 0;
      if (ir > cr) {
        iw = ih * cr;
        ix = (img.naturalWidth - iw) * 0.5;
      } else {
        ih = iw / cr;
      }
      tc.drawImage(img, ix, 0, iw, ih, 0, 0, sw, sh);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, w, h);
      canvas.style.filter = grey > 0.01 ? `grayscale(${grey.toFixed(2)})` : "";
    };
    const size = () => {
      const d = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * d));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * d));
    };
    const run = () => {
      size();
      const t1 = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - t1) / 1500);
        const e = 1 - Math.pow(1 - k, 3);
        draw(Math.max(1, Math.round(48 - 47 * e)), 1 - e);
        if (k < 1) raf = requestAnimationFrame(step);
        else canvas.classList.add("done");
      };
      raf = requestAnimationFrame(step);
    };
    const ready = () => document.documentElement.classList.contains("ready");
    const start = () => {
      if (img.complete && img.naturalWidth) run();
      else img.addEventListener("load", run, { once: true });
    };
    const holdPixels = () => {
      size();
      if (img.complete && img.naturalWidth) draw(48, 1);
      else img.addEventListener("load", () => !ready() && draw(48, 1), { once: true });
    };
    if (ready()) start();
    else {
      holdPixels();
      window.addEventListener("site:ready", start, { once: true });
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("site:ready", start);
    };
  }, []);
  return (
    <div className="pixel">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={imgRef} src={src} alt={alt} />
      <canvas ref={canvasRef} aria-hidden="true" />
    </div>
  );
}
