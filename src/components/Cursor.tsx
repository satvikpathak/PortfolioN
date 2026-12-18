"use client";

import { useEffect, useRef } from "react";

/** Dot plus a trailing ring that inverts what is under it. Fine pointers only; touch keeps the native behaviour. */
export default function Cursor() {
  const dot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const html = document.documentElement;
    html.classList.add("has-cursor");
    let mx = -100;
    let my = -100;
    let rx = mx;
    let ry = my;
    let raf = 0;
    let running = false;
    const move = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
      if (!html.classList.contains("cur-live")) {
        // first move: start both at the pointer and show them, rather than at the corner
        rx = mx;
        ry = my;
        html.classList.add("cur-live");
      }
      if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
      const t = e.target instanceof Element ? e.target : null;
      const el = t?.closest("a,button,[data-hot],[data-cursor]");
      ring.current?.classList.toggle("big", !!el);
      // a row that opens something: the ring says so, unless the pointer is on one of the row's own links or buttons
      const own = t?.closest("a,button,video,iframe,.live");
      const word = t?.closest<HTMLElement>("[data-cursor]")?.dataset.cursor;
      const label = word && (!own || own.classList.contains("flowing-menu__hit")) ? word : "";
      if (ring.current && ring.current.dataset.label !== label) {
        if (label) ring.current.dataset.label = label;
        else delete ring.current.dataset.label;
      }
    };
    const tick = () => {
      rx += (mx - rx) * 0.16;
      ry += (my - ry) * 0.16;
      if (dot.current) dot.current.style.transform = `translate3d(${mx}px,${my}px,0)`;
      if (ring.current) ring.current.style.transform = `translate3d(${rx}px,${ry}px,0)`;
      // ring has caught up: sleep until the pointer moves again
      if (Math.abs(mx - rx) < 0.2 && Math.abs(my - ry) < 0.2) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      html.classList.remove("has-cursor", "cur-live");
    };
  }, []);
  return (
    <>
      <div ref={dot} className="cur-dot" aria-hidden="true" />
      <div ref={ring} className="cur-ring" aria-hidden="true" />
    </>
  );
}
