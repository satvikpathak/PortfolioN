"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Project } from "@/data/site";
import { claimLive, releaseLive } from "@/components/live-slot";
import { FRAME_ALLOW } from "@/components/LiveFrame";

/** The site is laid out at this width and scaled down to fit the window, so it looks like a desktop browser. */
const VIEW_W = 1280;
/** No load event by then: treat the site as unavailable in a frame and show the recording instead. */
const FRAME_TIMEOUT = 8000;
/**
 * A frame the site refuses still fires load (the browser's error page), and from here that page cannot be told apart
 * from the real one. So after this long a slim bar offers the way out: open it live, or watch the recording.
 */
const HELP_AFTER = 3000;

const PHONE = "(max-width: 760px)";

/**
 * A browser-framed window that opens in place under a project row: fake chrome with the real address, reload and
 * "Open in new tab", and the live site in a sandboxed iframe that loads only once the window is opened. Sites that
 * refuse to be framed (or never finish loading) show their recording instead. On phones the window fills the screen.
 * Esc or Close shuts it and focus goes back to the button that opened it.
 */
export default function LiveWindow({
  p,
  onClose,
  back,
}: {
  p: Project;
  onClose: () => void;
  /** Gets focus back when the window goes away (after the page behind is reachable again). */
  back?: RefObject<HTMLElement | null>;
}) {
  // fixed for the life of the window: switching between in place and full screen would reload the site
  const [phone] = useState(() => window.matchMedia(PHONE).matches);
  const [still] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  // frameable only where the site allows it: some allow just this site's production address (not previews)
  const [failed, setFailed] = useState(() => !p.frame || (!!p.frameFrom && window.location.origin !== p.frameFrom));
  const [help, setHelp] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [round, setRound] = useState(0);
  const [scale, setScale] = useState(1);
  const viewRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // fit the desktop-width page into the window
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const fit = () =>
      setScale(phone ? 1 : Math.min(1, view.clientWidth / VIEW_W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(view);
    return () => ro.disconnect();
  }, [phone, failed]);

  // the one live site on the page while this window shows it (every other frame drops back to its poster)
  useEffect(() => {
    if (failed) return;
    claimLive("live-window", true);
    return () => releaseLive("live-window");
  }, [failed]);

  // a frame that never loads falls back to the recording
  useEffect(() => {
    if (failed || loaded) return;
    const t = setTimeout(() => setFailed(true), FRAME_TIMEOUT);
    return () => clearTimeout(t);
  }, [failed, loaded, round]);

  // not loading, or showing the browser's refusal page: offer the way out (it stays once shown)
  useEffect(() => {
    if (failed || help) return;
    const t = setTimeout(() => setHelp(true), HELP_AFTER);
    return () => clearTimeout(t);
  }, [failed, help, round]);

  // Esc closes; focus starts on the window and the page behind does not scroll on phones
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a modal dialog on top (the walkthrough) handles its own Esc
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", onKey);
    const opener = back?.current;
    closeRef.current?.focus({ preventScroll: true });
    if (!phone)
      rootRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    document.documentElement.classList.toggle("live-full", phone);
    // full screen on phones: the page behind is out of reach until the window closes
    const behind = phone
      ? [...document.body.children].filter(
          (el) => el !== rootRef.current && !el.hasAttribute("inert"),
        )
      : [];
    behind.forEach((el) => el.setAttribute("inert", ""));
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("live-full");
      behind.forEach((el) => el.removeAttribute("inert"));
      opener?.focus({ preventScroll: true });
    };
  }, [onClose, phone, back]);

  const url = p.liveUrl ?? "";
  const host = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const clip = p.walkthrough || p.video;
  const win = (
    <div
      ref={rootRef}
      className={`live${phone ? " live-phone" : ""}`}
      role={phone ? "dialog" : "region"}
      aria-modal={phone || undefined}
      aria-label={`${p.title}: live preview`}
    >
      <div className="live-bar">
        <span className="live-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <button
          type="button"
          className="live-btn"
          aria-label="Reload"
          title="Reload"
          disabled={failed}
          onClick={() => {
            setLoaded(false);
            setRound((r) => r + 1);
          }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
          </svg>
        </button>
        <span className="live-url" title={url}>
          <svg
            width="11"
            height="11"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          {host}
        </span>
        <a
          className="live-btn live-open"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {failed ? "Open live" : "Open in new tab"}{" "}
          <span aria-hidden="true">↗</span>
        </a>
        <button
          ref={closeRef}
          type="button"
          className="live-btn"
          onClick={onClose}
          aria-label={`Close the ${p.title} preview`}
        >
          Close
        </button>
      </div>
      {p.signIn && !failed && (
        <p className="live-signin">
          Sign-in works best in a new tab.
          <a href={url} target="_blank" rel="noopener noreferrer">
            Open live <span aria-hidden="true">↗</span>
          </a>
        </p>
      )}
      <div ref={viewRef} className="live-view">
        {failed ? (
          clip ? (
            <video
              key={clip}
              src={clip}
              poster={p.thumb}
              controls
              autoPlay={!still && !phone}
              muted
              playsInline
              preload={phone ? "none" : "metadata"}
              aria-label={`${p.title} walkthrough video`}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.image} alt={`${p.title}, screenshot`} />
          )
        ) : (
          <>
            {!loaded && (
              <p className="live-wait" aria-live="polite">
                Loading {host}…
              </p>
            )}
            {help && (
              <p className="live-help">
                Not loading?{" "}
                <a href={url} target="_blank" rel="noopener noreferrer">
                  Open live <span aria-hidden="true">↗</span>
                </a>
                <span aria-hidden="true"> · </span>
                <button type="button" onClick={() => setFailed(true)}>
                  {clip ? "Watch walkthrough" : "Show screenshot"}
                </button>
              </p>
            )}
            <iframe
              key={round}
              src={url}
              title={`${p.title}, live site`}
              loading="lazy"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
              allow={FRAME_ALLOW}
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setLoaded(true)}
              style={
                scale < 1
                  ? {
                      width: `${100 / scale}%`,
                      height: `${100 / scale}%`,
                      transform: `scale(${scale})`,
                      transformOrigin: "0 0",
                    }
                  : undefined
              }
            />
          </>
        )}
      </div>
      {failed && (
        <p className="live-note">
          {p.frame === false
            ? "This site does not allow being shown inside other pages, so here is its walkthrough. Open it live with the link above."
            : "The live site did not load in this window. Open it live with the link above."}
        </p>
      )}
    </div>
  );
  return phone ? createPortal(win, document.body) : win;
}
