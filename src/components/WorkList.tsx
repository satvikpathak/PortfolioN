"use client";

import { useEffect, useRef, useState } from "react";
import { crimefloorStat, projects, type Project } from "@/data/site";

/**
 * Full walkthrough in a native modal dialog: the page behind is inert, focus stays inside, Esc or a backdrop click
 * closes it and focus returns to the button that opened it. The video loads only when the dialog opens.
 */
function WalkthroughDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !project) return;
    const video = videoRef.current;
    if (!dialog.open) dialog.showModal();
    video?.focus();
    return () => {
      video?.pause();
      if (dialog.open) dialog.close();
    };
  }, [project]);
  return (
    <dialog
      ref={dialogRef}
      className="walk"
      aria-labelledby="walk-title"
      onClose={(e) => {
        if (!e.currentTarget.open) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      {project?.walkthrough && (
        <div>
          <div className="walk-bar">
            <h3 id="walk-title">{project.title}: walkthrough</h3>
            <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close walkthrough">
              Close
            </button>
          </div>
          <video
            ref={videoRef}
            key={project.walkthrough}
            src={project.walkthrough}
            poster={project.thumb}
            controls
            autoPlay
            muted
            playsInline
            preload="none"
            aria-label={`${project.title} walkthrough video`}
          />
        </div>
      )}
    </dialog>
  );
}

/**
 * Floating preview that trails the pointer over the list. One <video> element is reused, so at most one clip
 * decodes at a time, and nothing plays while a walkthrough is open.
 */
function FloatingPreview({ project, on, paused }: { project: Project | null; on: boolean; paused: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (on && !paused) v.play().catch(() => {});
    else v.pause();
  }, [on, project, paused]);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let mx = 0;
    let my = 0;
    let fx = 0;
    let fy = 0;
    let lastX = 0;
    let raf = 0;
    let seen = false;
    let running = false;
    const move = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
      if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
      if (!seen) {
        // start where the pointer is, not at the corner
        seen = true;
        fx = mx + 28;
        fy = my - 200;
        lastX = mx;
      }
    };
    const tick = () => {
      const el = box.current;
      if (el) {
        // above-right of the pointer; flip below when there is no room above, to the left near the right edge
        const bw = el.offsetWidth;
        const bh = el.offsetHeight;
        let tx = mx + 28;
        let ty = my - bh - 24;
        if (ty < 8) ty = my + 24;
        if (tx + bw > window.innerWidth - 8) tx = mx - 28 - bw;
        tx = Math.max(8, Math.min(tx, window.innerWidth - bw - 8));
        ty = Math.max(8, Math.min(ty, window.innerHeight - bh - 8));
        fx += (tx - fx) * 0.12;
        fy += (ty - fy) * 0.12;
        const rot = Math.max(-8, Math.min(8, (mx - lastX) * 0.4));
        lastX += (mx - lastX) * 0.2;
        el.style.transform = `translate3d(${fx}px,${fy}px,0) rotate(${rot}deg)`;
        // settled: sleep until the pointer moves again
        if (Math.abs(tx - fx) < 0.3 && Math.abs(ty - fy) < 0.3 && Math.abs(mx - lastX) < 0.3) {
          running = false;
          return;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
    };
  }, []);

  return (
    <div ref={box} className={`float${on ? " on" : ""}`} aria-hidden="true">
      <div className="float-in">
        {project?.video ? (
          <video
            ref={video}
            key={project.video}
            src={project.video}
            poster={project.thumb}
            muted
            loop
            playsInline
            preload="none"
          />
        ) : (
          project && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={project.thumb} alt="" />
          )
        )}
      </div>
    </div>
  );
}

export default function WorkList() {
  const [hover, setHover] = useState<Project | null>(null);
  const [last, setLast] = useState<Project | null>(null);
  const [watching, setWatching] = useState<Project | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const flagStat = crimefloorStat;
  const list = useRef<HTMLOListElement>(null);

  // Scrolling moves rows under a still pointer without a pointer event: re-check what is under it.
  useEffect(() => {
    let px = -1;
    let py = -1;
    const move = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
    };
    const scroll = () => {
      if (px < 0) return;
      const el = document.elementFromPoint(px, py);
      if (!el || !list.current?.contains(el)) setHover(null);
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll);
    };
  }, []);

  return (
    <>
      <ol ref={list} className="list" onPointerLeave={() => setHover(null)}>
        {projects.map((p) => (
          <li key={p.title} className="row" onPointerEnter={(e) => {
              // touch taps would otherwise start the hidden preview video
              if (e.pointerType !== "mouse") return;
              setHover(p);
              setLast(p);
            }} data-hot>
            <div className="row-main">
              <h3 className="cap">
                {p.liveUrl ? (
                  <a href={p.liveUrl} target="_blank" rel="noopener noreferrer" className="row-link">
                    {p.title}
                  </a>
                ) : (
                  p.title
                )}
              </h3>
              <p className="row-sum">
                {p.flagship && <strong>Flagship{flagStat ? ` · ${flagStat}` : ""}. </strong>}
                {p.summary}
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="row-thumb" src={p.thumb} alt="" loading="lazy" width={960} height={600} />
            </div>
            <div className="row-side">
              <span className="row-kind">
                <span className="k1">{p.kind}</span>
                <span className="k2">{p.liveUrl ? "Visit site" : p.kind}</span>
              </span>
              <span className="row-year">{p.year}</span>
              <span className="row-acts">
                {p.walkthrough && (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={(e) => {
                      opener.current = e.currentTarget;
                      setWatching(p);
                    }}
                  >
                    Watch walkthrough
                  </button>
                )}
                {p.codeUrl && (
                  <a href={p.codeUrl} target="_blank" rel="noopener noreferrer">
                    Source
                  </a>
                )}
              </span>
            </div>
          </li>
        ))}
      </ol>
      <FloatingPreview project={last} on={!!hover} paused={!!watching} />
      <WalkthroughDialog
        project={watching}
        onClose={() => {
          setWatching(null);
          opener.current?.focus();
        }}
      />
    </>
  );
}
