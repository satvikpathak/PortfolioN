"use client";

import { useEffect } from "react";

/**
 * Lenis smooth scrolling for the story's feel, scoped so it never fights anything that scrolls or drags on its own:
 * only with a fine pointer (a mouse or trackpad; touch keeps the phone's native scrolling) and motion allowed, and
 * never inside the walkthrough dialog, a live window, an iframe, the lanyard, or anything marked data-lenis-prevent.
 * Loaded after the page is interactive; switched off again if reduced motion is turned on.
 */
export default function SmoothScroll() {
  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: { destroy: () => void } | null = null;
    let alive = true;
    const apply = async () => {
      const want = fine.matches && !reduce.matches;
      if (!want) {
        lenis?.destroy();
        lenis = null;
        return;
      }
      if (lenis) return;
      const { default: Lenis } = await import("lenis");
      if (!alive || lenis || !(fine.matches && !reduce.matches)) return;
      lenis = new Lenis({
        autoRaf: true,
        anchors: { offset: -56 },
        lerp: 0.12,
        prevent: (node: HTMLElement) =>
          !!node.closest?.("dialog, iframe, .live-view, .live-phone, .lanyard-layer, .lanyard-hit, [data-lenis-prevent]"),
      });
    };
    apply();
    fine.addEventListener("change", apply);
    reduce.addEventListener("change", apply);
    return () => {
      alive = false;
      fine.removeEventListener("change", apply);
      reduce.removeEventListener("change", apply);
      lenis?.destroy();
    };
  }, []);
  return null;
}
