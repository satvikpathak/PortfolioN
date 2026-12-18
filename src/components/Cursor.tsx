"use client";

import { useEffect, useRef } from "react";
import { swarmBus } from "@/lib/swarmBus";

/** Agents closer than this (px) count as near: the "you" tag shows. */
const NEAR = 260;

/**
 * The visitor is the lead agent: an arrow drawn like the swarm's (ink with a paper outline, so it reads on any
 * background), on the pointer with no lag, and a small tag that says what a click does: "Open" over a project row,
 * "Drag" over the ID card, "Play" over a video, and "you" while agents are building nearby. Links and buttons tilt
 * it; a press pushes it down. Text fields, the framed live sites and modal dialogs get the native cursor. Fine
 * pointers only, never with reduced motion; touch and keyboard are untouched.
 */
export default function Cursor() {
  const root = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const html = document.documentElement;
    const el = root.current;
    const label = tag.current;
    if (!el || !label) return;
    let x = -100;
    let y = -100;
    let raf = 0;
    let word = "";
    let near = false;
    let timer = 0;

    const on = () => fine.matches && !calm.matches;
    // gone (into a frame, out of the window, tab hidden): the native cursor comes back until the mouse moves here again
    const hide = () => html.classList.remove("cur-live", "has-cursor");
    const place = () => {
      raf = 0;
      el.style.transform = `translate3d(${x}px,${y}px,0)`;
    };
    const say = (w: string) => {
      if (w === word) return;
      word = w;
      if (w) label.textContent = w;
      el.classList.toggle("cur-said", !!w);
    };
    const state = (t: Element | null) => {
      // places that keep the native cursor: we cannot draw inside a frame, and a modal dialog sits above everything
      const native = t?.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], .live-view iframe, dialog[open]");
      el.classList.toggle("cur-off", !!native);
      const video = t?.closest("video");
      const badge = t?.closest(".badge-3d canvas, .lanyard");
      const own = t?.closest("a, button, iframe, .live");
      const row = t?.closest<HTMLElement>("[data-cursor]");
      const rowWord = row && (!own || own.classList.contains("flowing-menu__hit")) ? row.dataset.cursor ?? "" : "";
      const w = video ? "Play" : badge ? "Drag" : rowWord ? `${rowWord} ↗` : near ? "you" : "";
      el.classList.toggle("cur-hot", !w && !!t?.closest("a, button, [role=button], label, summary"));
      el.classList.toggle("cur-near", w === "you");
      say(w);
    };
    // the "you" tag: checked a few times a second while the swarm is out, never per frame
    const watch = () => {
      const was = near;
      near = swarmBus.active && swarmBus.agents.some((a) => !a.off && Math.abs(a.x - x) < NEAR && Math.abs(a.y - y) < NEAR);
      if (near !== was && (word === "" || word === "you")) say(near ? "you" : "");
      el.classList.toggle("cur-near", word === "you");
    };

    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !on()) return;
      x = e.clientX;
      y = e.clientY;
      html.classList.add("has-cursor");
      if (!html.classList.contains("cur-live")) {
        html.classList.add("cur-live");
        place();
      } else if (!raf) raf = requestAnimationFrame(place);
      state(e.target instanceof Element ? e.target : null);
    };
    const down = (e: PointerEvent) => e.pointerType === "mouse" && el.classList.add("cur-down");
    const up = () => el.classList.remove("cur-down");
    // into a frame, out of the window, or the tab loses focus: our cursor goes, the native one takes over
    const out = (e: PointerEvent) => {
      const to = e.relatedTarget as Element | null;
      if (!to || to.tagName === "IFRAME") hide();
    };
    const vis = () => document.hidden && hide();
    const mode = () => {
      // the native cursor is only hidden once ours is drawn (the first mouse move); turning off brings it back
      if (!on()) hide();
    };
    mode();
    timer = window.setInterval(watch, 180);
    fine.addEventListener("change", mode);
    calm.addEventListener("change", mode);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down, { passive: true });
    window.addEventListener("pointerup", up, { passive: true });
    document.addEventListener("pointerout", out, { passive: true });
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(timer);
      fine.removeEventListener("change", mode);
      calm.removeEventListener("change", mode);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      document.removeEventListener("pointerout", out);
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", vis);
      html.classList.remove("has-cursor", "cur-live");
    };
  }, []);
  return (
    <div ref={root} className="cur" aria-hidden="true">
      <svg className="cur-arrow" width="22" height="26" viewBox="-1 -1 15 21">
        <path d="M0 0V15L3.8 11.6L6.6 17.6L9 16.5L6.3 10.7H11.2Z" />
      </svg>
      <span ref={tag} className="cur-tag" />
    </div>
  );
}
