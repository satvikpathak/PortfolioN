"use client";

import { useSyncExternalStore, type MouseEvent } from "react";

export type Theme = "light" | "dark";

const KEY = "theme";
const read = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

// a choice made this visit, kept even when storage is unavailable
let chosen: Theme | null = null;
// a switch is under way: the view transition applies `target` a moment later
let busy = false;
let target: Theme = "light";
let running: VT | null = null;

function saved(): Theme | null {
  if (chosen) return chosen;
  try {
    const t = localStorage.getItem(KEY);
    return t === "dark" || t === "light" ? t : null;
  } catch {
    return null;
  }
}

/** Puts a theme on the page and points the browser's theme colour at the new background. */
function apply(t: Theme) {
  const d = document.documentElement;
  d.dataset.theme = t;
  const bg = getComputedStyle(d).getPropertyValue("--paper").trim();
  if (bg) document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", bg));
}

function subscribe(cb: () => void) {
  apply(read()); // the theme-color tags may have arrived after the head script ran
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  // with no choice saved, the page follows the system setting as it changes
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const follow = () => {
    if (!saved()) apply(mq.matches ? "dark" : "light");
  };
  mq.addEventListener("change", follow);
  return () => {
    mo.disconnect();
    mq.removeEventListener("change", follow);
  };
}

/** The active theme; the server (and the first client render) assume light, then it settles on the real one. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => "light");
}

type VT = { ready: Promise<void>; finished: Promise<void>; skipTransition?: () => void };
type DocVT = Document & { startViewTransition?: (cb: () => void) => VT };

export default function ThemeToggle() {
  const theme = useTheme();
  const next: Theme = theme === "dark" ? "light" : "dark";

  const toggle = (e: MouseEvent<HTMLButtonElement>) => {
    // from the page (or the switch under way), not the last render: two quick presses go there and back
    const next: Theme = (busy ? target : read()) === "dark" ? "light" : "dark";
    chosen = next;
    target = next;
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* private mode: the choice lasts for this page */
    }
    const d = document as DocVT;
    const html = document.documentElement;
    if (busy) {
      // a press during the wipe: end it now and switch straight away
      running?.skipTransition?.();
      return apply(next);
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return apply(next);
    // a live site on screen: a cross-fade, not the wipe (the wipe's snapshot cannot hold another site's frame, which
    // showed blank for its duration)
    const framed = [...document.querySelectorAll(".lf-loaded iframe")].some((f) => {
      const r = f.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight && r.width > 0;
    });
    if (d.startViewTransition && !framed) {
      // a circle of the new theme grows out of the toggle
      const r = e.currentTarget.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      // the circle is a CSS animation on the new snapshot (globals.css), so it starts at zero with the snapshot itself:
      // started from script a frame later, the whole new theme showed for a moment first and then the circle wiped
      // from the old one (a flash, then the wipe)
      html.style.setProperty("--tt-x", `${x}px`);
      html.style.setProperty("--tt-y", `${y}px`);
      html.style.setProperty("--tt-r", `${Math.ceil(R)}px`);
      html.classList.add("theme-vt");
      busy = true;
      const vt = d.startViewTransition(() => apply(target));
      running = vt;
      vt.finished
        .catch(() => {})
        .finally(() => {
          busy = false;
          running = null;
          html.classList.remove("theme-vt");
          ["--tt-x", "--tt-y", "--tt-r"].forEach((k) => html.style.removeProperty(k));
        });
      return;
    }
    // no view transitions: a quick cross-fade of the colours
    html.classList.add("theme-fade");
    apply(next);
    setTimeout(() => html.classList.remove("theme-fade"), 420);
  };

  return (
    <button type="button" className="tt" onClick={toggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      <svg className="tt-moon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
      </svg>
      <svg className="tt-sun" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
      </svg>
    </button>
  );
}
