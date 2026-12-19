"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import LiveWindow from "@/components/LiveWindow";
import LiveFrame from "@/components/LiveFrame";
import FlowingMenu, { type FlowingMenuItem } from "@/components/rb/FlowingMenu";
import { crimefloorStat, projects, type Project } from "@/data/site";

/**
 * Full walkthrough in a native modal dialog: the page behind is inert, focus stays inside, Esc or a backdrop click
 * closes it and focus returns to the button that opened it. The video loads only when the dialog opens.
 */
function WalkthroughDialog({
  project,
  onClose,
}: {
  project: Project | null;
  onClose: () => void;
}) {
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
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close walkthrough"
            >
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

/** Phone only: the project's still under the row (tapping it opens the row's live window like the rest of the row). */
function PhoneMedia({ p }: { p: Project }) {
  return (
    <div className="row-media">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.thumb} alt="" loading="lazy" width={960} height={600} />
    </div>
  );
}

export default function WorkList() {
  const [watching, setWatching] = useState<Project | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [live, setLive] = useState<string | null>(null);
  const liveOpener = useRef<HTMLButtonElement | null>(null);
  const closeLive = useCallback(() => {
    setLive(null);
  }, []);

  const items: FlowingMenuItem[] = projects.map((p) => ({
    text: p.title,
    build: p.title,
    onOpen: () => {
      if (p.liveUrl) {
        liveOpener.current =
          [...document.querySelectorAll<HTMLButtonElement>(".work-menu .flowing-menu__hit")].find((b) => b.textContent === p.title) ?? null;
        setLive(p.title);
      } else if (p.walkthrough) {
        opener.current = null;
        setWatching(p);
      }
    },
    openLabel: p.liveUrl ? `Open ${p.title} live preview` : `Watch the ${p.title} walkthrough`,
    cursor: "Open",
    image: p.thumb,
    // the live site while the band covers the row (the recording only if it cannot be framed or fails)
    media: <LiveFrame p={p} dwell={300} />,
    marquee: `${p.title} · ${p.kind}`,
    meta: `${p.kind} · ${p.year}`,
    extra: (
      <div className="row-extra">
        <p className="row-sum">
          {p.flagship && (
            <strong>
              Flagship{crimefloorStat ? ` · ${crimefloorStat}` : ""}.{" "}
            </strong>
          )}
          {p.summary}
        </p>
        <div className="row-acts">
          {p.liveUrl && (
            <button
              type="button"
              className="row-try"
              aria-expanded={live === p.title}
              onClick={(e) => {
                liveOpener.current = e.currentTarget;
                setLive((v) => (v === p.title ? null : p.title));
              }}
            >
              Try it live
            </button>
          )}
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
        </div>
        <PhoneMedia p={p} />
        {live === p.title && <LiveWindow p={p} onClose={closeLive} back={liveOpener} />}
      </div>
    ),
  }));

  return (
    <>
      <FlowingMenu
        items={items}
        align="left"
        showIndex
        showArrow
        intro={false}
        centreLive
        imageShape="rounded"
        speed={70}
        followCursor={0.35}
        textColor="var(--ink)"
        bgColor="transparent"
        marqueeBgColor="var(--ink)"
        marqueeTextColor="var(--paper)"
        borderColor="var(--ink)"
        ariaLabel="Projects"
        labelTag="h3"
        className="work-menu"
      />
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
