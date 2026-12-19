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
    let lenis: {
      destroy: () => void;
      stop: () => void;
      start: () => void;
      scrollTo: (to: number, o?: { immediate?: boolean; force?: boolean }) => void;
    } | null = null;
    const html = document.documentElement;
    // the intro holds the page (overflow hidden under it): Lenis would still scroll it on a wheel or trackpad, so it
    // stays stopped until the intro hands over
    const inIntro = () => html.getAttribute("data-intro") === "show" && !html.classList.contains("ready");
    const wasIntro = inIntro();
    // a click or key press stops the glide where it is (as a click stops momentum natively), so a scroll the page then
    // runs itself (a live window scrolling into view, keyboard scrolling) is not overwritten by the glide
    const halt = () => lenis?.scrollTo(window.scrollY, { immediate: true, force: true });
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
        // the nav's 56 px comes from scroll-padding-top, which Lenis applies itself
        anchors: true,
        lerp: 0.12,
        prevent: (node: HTMLElement) =>
          !!node.closest?.("#intro, dialog, iframe, .live-view, .live-phone, .lanyard-layer, .lanyard-hit, [data-lenis-prevent]"),
      });
      if (inIntro()) lenis.stop();
    };
    // the intro has handed over: Lenis runs, and a fresh visit with no #section starts at the top
    const onReady = () => {
      // a fresh visit only: a reload or back/forward keeps the position the browser restored
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (wasIntro && !window.location.hash && (!nav || nav.type === "navigate")) {
        window.scrollTo({ top: 0, behavior: "instant" });
        lenis?.scrollTo(0, { immediate: true, force: true });
      }
      lenis?.start();
    };
    window.addEventListener("site:ready", onReady);
    apply();
    window.addEventListener("pointerdown", halt, { capture: true, passive: true });
    window.addEventListener("keydown", halt, { capture: true, passive: true });
    fine.addEventListener("change", apply);
    reduce.addEventListener("change", apply);
    return () => {
      alive = false;
      fine.removeEventListener("change", apply);
      reduce.removeEventListener("change", apply);
      window.removeEventListener("site:ready", onReady);
      window.removeEventListener("pointerdown", halt, { capture: true });
      window.removeEventListener("keydown", halt, { capture: true });
      lenis?.destroy();
    };
  }, []);
  return null;
}
