"use client";

import { useEffect, useRef } from "react";
import { NARRATIVE } from "@/data/site";

/**
 * Chapter 03: a line drawn from the first role to the current one as the section scrolls through the screen. The
 * roles are a plain ordered list in the HTML (no-JS, crawlers and reduced motion get the finished line); the script
 * only sets --draw from 0 to 1, and the CSS turns that into the line's scale and the far node lighting up.
 */
export default function ShipLine() {
  const ref = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop = () => {};
    const run = () => {
      let raf = 0;
      let on = false;
      const update = () => {
        raf = 0;
        const r = el.getBoundingClientRect();
        const h = window.innerHeight;
        // starts as the list's top passes 85% of the screen, complete when its bottom reaches 55%
        const p = Math.min(1, Math.max(0, (h * 0.85 - r.top) / Math.max(1, r.height + h * 0.3)));
        el.style.setProperty("--draw", p.toFixed(3));
        el.classList.toggle("ship-done", p >= 0.999);
      };
      const onScroll = () => {
        if (on && !raf) raf = requestAnimationFrame(update);
      };
      const io = new IntersectionObserver(([e]) => {
        on = e.isIntersecting;
        if (on) onScroll();
      });
      el.classList.add("ship-live");
      update();
      io.observe(el);
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll);
      return () => {
        io.disconnect();
        cancelAnimationFrame(raf);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
        el.classList.remove("ship-live", "ship-done");
        el.style.removeProperty("--draw");
      };
    };
    // reduced motion (now or switched on mid-visit): the finished line, nothing tracking the scroll
    const apply = () => {
      stop();
      stop = reduce.matches ? () => {} : run();
    };
    apply();
    reduce.addEventListener("change", apply);
    return () => {
      reduce.removeEventListener("change", apply);
      stop();
    };
  }, []);

  const roles = NARRATIVE.ship.roles;
  return (
    <ol ref={ref} className="ship" role="list" aria-label="Roles, oldest first">
      {roles.map((r, i) => (
        <li key={r.title} className={`ship-node${i === roles.length - 1 ? " ship-now" : ""}`}>
          {/* the agents build the role's text; its dot and stretch of line belong to the line and draw with it */}
          <div className="ship-body" data-build={r.title}>
            <span className="ship-when">{r.period}</span>
            <h3 className="cap">{r.title}</h3>
            <span className="ship-role">{r.role}</span>
            {r.detail && <span className="ship-detail">{r.detail}</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}
