"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

// GSAP and its plugins load after the intro, when a section that animates with them comes near
const SplitText = dynamic(() => import("./rb/SplitText"), { ssr: false });
const ScrollReveal = dynamic(() => import("./rb/ScrollReveal"), { ssr: false });

function useNear() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setNear(true);
      },
      { rootMargin: "800px 0px" },
    );
    // wait until the visitor is through the intro, so none of this competes with the first load
    const start = () => io.observe(el);
    if (document.documentElement.classList.contains("ready")) start();
    else window.addEventListener("site:ready", start, { once: true });
    return () => {
      window.removeEventListener("site:ready", start);
      io.disconnect();
    };
  }, []);
  return [ref, near] as const;
}

/** A plain heading in the HTML; swapped for the letter-by-letter SplitText once the section is close. */
export function LazySplit(props: ComponentProps<typeof SplitText> & { text: string }) {
  const [ref, near] = useNear();
  return (
    <div ref={ref}>
      {near ? (
        <SplitText {...props} />
      ) : (
        <h2 className={`split-parent ${props.className ?? ""}`} style={{ textAlign: props.textAlign, display: "inline-block" }}>
          {props.text}
        </h2>
      )}
    </div>
  );
}

/** A plain paragraph in the HTML; swapped for the scroll-scrubbed ScrollReveal once it is close. */
export function LazyReveal({ children, ...props }: ComponentProps<typeof ScrollReveal> & { children: ReactNode }) {
  const [ref, near] = useNear();
  return (
    <div ref={ref} className="lazy-reveal">
      {near ? (
        <ScrollReveal {...props}>{children}</ScrollReveal>
      ) : (
        <p className={`scroll-reveal ${props.containerClassName ?? ""}`}>{children}</p>
      )}
    </div>
  );
}
