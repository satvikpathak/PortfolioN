"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import LiveWindow from "@/components/LiveWindow";
import FlowingMenu, { type FlowingMenuItem } from "@/components/rb/FlowingMenu";
import PixelTransition from "@/components/rb/PixelTransition";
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

/** Phone only: the still breaks into pixels and resolves into the project's short loop when tapped. */
function PhoneMedia({ p }: { p: Project }) {
  const [live, setLive] = useState(false);
  const still = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.thumb} alt="" loading="lazy" width={960} height={600} />
  );
  if (!p.video) return <div className="row-media">{still}</div>;
  return (
    <div className="row-media">
      <PixelTransition
        firstContent={still}
        secondContent={
          live ? (
            <video
              src={p.video}
              poster={p.thumb}
              muted
              loop
              playsInline
              autoPlay
              preload="none"
            />
          ) : (
            still
          )
        }
        gridSize={14}
        pixelColor="#0b0b0b"
        animationStepDuration={0.35}
        trigger="click"
        aspectRatio="62.5%"
        className="row-pixel"
        ariaLabel={`${p.title}: play a short clip`}
        onActiveChange={(on) => setLive(on)}
      />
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
    // after the window has unmounted and the page behind is no longer inert
    requestAnimationFrame(() => liveOpener.current?.focus({ preventScroll: true }));
  }, []);

  const items: FlowingMenuItem[] = projects.map((p) => ({
    text: p.title,
    link: p.liveUrl,
    external: true,
    image: p.thumb,
    video: p.video,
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
        {live === p.title && <LiveWindow p={p} onClose={closeLive} />}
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
        imageShape="rounded"
        speed={70}
        followCursor={0.35}
        textColor="#0b0b0b"
        bgColor="transparent"
        marqueeBgColor="#0b0b0b"
        marqueeTextColor="#f3f2ef"
        borderColor="#0b0b0b"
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
