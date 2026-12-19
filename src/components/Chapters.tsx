"use client";

import { useEffect, useRef, useState } from "react";
import { NARRATIVE } from "@/data/site";

/**
 * The story's thread. When the intro hands over, its silver ring condenses into a small silver mark (chapter 00,
 * Spark) that settles in the corner and then travels with the page: a hairline shows how far through the story the
 * visitor is, the mark rides along it, and the label names the chapter on screen (elements marked data-chapter="NN").
 *
 * Only transform and opacity animate; one passive scroll listener, rAF-throttled, and nothing runs while idle. With
 * reduced motion the mark is simply there; crawlers and no-JS readers never see it (it is decoration, aria-hidden).
 */
export default function Chapters() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const html = document.documentElement;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fill = root.querySelector<HTMLElement>(".story-fill");
    const mark = root.querySelector<HTMLElement>(".story-mark");
    const track = root.querySelector<HTMLElement>(".story-track");

    // progress through the page, and the chapter whose section holds the reading line (40% down the screen); the
    // chapter tops and the page height are measured on resize (no layout reads in the scroll frame)
    let tops: [number, number][] = [];
    let max = 1;
    let tw = 0;
    const measure = () => {
      tops = [...document.querySelectorAll<HTMLElement>("[data-chapter]")].map((el) => [el.getBoundingClientRect().top + window.scrollY, Number(el.dataset.chapter)]);
      max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      tw = track?.clientWidth ?? 0;
    };
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      const p = Math.min(1, Math.max(0, y / max));
      const w = tw;
      if (fill) fill.style.transform = `scaleX(${p.toFixed(4)})`;
      if (mark) mark.style.setProperty("--x", `${(p * w).toFixed(1)}px`);
      const line = y + window.innerHeight * 0.4;
      let at = 1;
      for (const [top, n] of tops) if (top <= line) at = n;
      setCurrent(at);
    };
    measure();
    const sized = new ResizeObserver(() => {
      measure();
      if (!raf) raf = requestAnimationFrame(update);
    });
    sized.observe(document.body);
    // the rail shows while the page moves and fades once it rests, so it never sits over what is being read
    let idle = 0;
    const rest = (ms: number) => {
      window.clearTimeout(idle);
      delete root.dataset.idle;
      idle = window.setTimeout(() => (root.dataset.idle = ""), ms);
    };
    const onScroll = () => {
      rest(1500);
      if (!raf) raf = requestAnimationFrame(update);
    };

    // the spark: a ring the size of the intro's, at the centre, condensing into the mark in the corner
    const spark = () => {
      setShown(true);
      update();
      if (reduce.matches || !mark) return rest(2200);
      // drawn at the large size and scaled down, so it stays crisp the whole way
      const r = mark.getBoundingClientRect();
      const size = Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.5);
      const ghost = document.createElement("div");
      ghost.className = "story-spark";
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.width = ghost.style.height = `${size}px`;
      ghost.style.left = `${window.innerWidth / 2 - size / 2}px`;
      ghost.style.top = `${window.innerHeight / 2 - size / 2}px`;
      document.body.appendChild(ghost);
      const dx = r.left + r.width / 2 - window.innerWidth / 2;
      const dy = r.top + r.height / 2 - window.innerHeight / 2;
      const k = r.width / size;
      mark.style.opacity = "0";
      const a = ghost.animate(
        [
          { transform: "none", opacity: 0 },
          { transform: "scale(0.92)", opacity: 1, offset: 0.2 },
          { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 1 },
        ],
        { duration: 1150, easing: "cubic-bezier(0.7, 0, 0.2, 1)", fill: "forwards" },
      );
      const done = () => {
        ghost.remove();
        mark.style.opacity = "";
        rest(2200);
      };
      a.onfinish = done;
      a.oncancel = done;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    // a viewport resize changes the scroll range even when the page itself keeps its size
    const onResize = () => {
      measure();
      onScroll();
    };
    window.addEventListener("resize", onResize);
    if (html.getAttribute("data-intro") === "show" && !html.classList.contains("ready")) {
      window.addEventListener("site:ready", spark, { once: true });
    } else {
      raf = requestAnimationFrame(() => {
        raf = 0;
        setShown(true);
        update();
        rest(2200);
      });
    }
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(idle);
      sized.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("site:ready", spark);
      document.querySelectorAll(".story-spark").forEach((g) => g.remove());
    };
  }, []);

  const ch = NARRATIVE.chapters[Math.min(current, NARRATIVE.chapters.length - 1)];
  return (
    <div ref={rootRef} className={`story${shown ? " on" : ""}`} aria-hidden="true">
      <span className="story-n">{ch.n}</span>
      <span className="story-track">
        <i className="story-fill" />
        <i className="story-mark" />
      </span>
      <span className="story-name" key={ch.key}>
        {ch.name}
      </span>
    </div>
  );
}
