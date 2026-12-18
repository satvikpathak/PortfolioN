"use client";

import { useEffect, useRef, useState, type ComponentProps, type ComponentType, type ReactNode } from "react";
import type SplitTextType from "./rb/SplitText";
import type ScrollRevealType from "./rb/ScrollReveal";

type SplitProps = ComponentProps<typeof SplitTextType> & { text: string };
type RevealProps = ComponentProps<typeof ScrollRevealType> & { children: ReactNode };

/**
 * Loads a component once its block comes near after the intro (GSAP and its plugins stay off the first load).
 * Until the code has arrived, and for good if it never does, the plain server-rendered fallback stays in place.
 */
function useNearComponent<P>(load: () => Promise<{ default: ComponentType<P> }>) {
  const ref = useRef<HTMLDivElement>(null);
  const [Comp, setComp] = useState<ComponentType<P> | null>(null);
  const loadRef = useRef(load);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        loadRef.current()
          .then((m) => alive && setComp(() => m.default))
          .catch(() => {});
      },
      { rootMargin: "800px 0px" },
    );
    const start = () => io.observe(el);
    if (document.documentElement.classList.contains("ready")) start();
    else window.addEventListener("site:ready", start, { once: true });
    return () => {
      alive = false;
      window.removeEventListener("site:ready", start);
      io.disconnect();
    };
  }, []);
  return [ref, Comp] as const;
}

/** A plain heading in the HTML; becomes the letter-by-letter SplitText once its code has loaded. */
export function LazySplit(props: SplitProps) {
  const [ref, Comp] = useNearComponent<SplitProps>(() => import("./rb/SplitText"));
  return (
    <div ref={ref}>
      {Comp ? (
        <Comp {...props} />
      ) : (
        <h2 className={`split-parent ${props.className ?? ""}`} style={{ textAlign: props.textAlign, display: "inline-block" }}>
          {props.text}
        </h2>
      )}
    </div>
  );
}

/** A plain paragraph in the HTML; becomes the scroll-scrubbed ScrollReveal once its code has loaded. */
export function LazyReveal({ children, ...props }: RevealProps) {
  const [ref, Comp] = useNearComponent<RevealProps>(() => import("./rb/ScrollReveal"));
  return (
    <div ref={ref} className="lazy-reveal">
      {Comp ? (
        <Comp {...props}>{children}</Comp>
      ) : (
        <p className={`scroll-reveal ${props.containerClassName ?? ""}`}>{children}</p>
      )}
    </div>
  );
}
