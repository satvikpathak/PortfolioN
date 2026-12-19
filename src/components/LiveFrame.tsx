"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { Project } from "@/data/site";
import { claimLive, releaseLive, useLiveOwner } from "@/components/live-slot";

/** The site is laid out at a desktop width and scaled down to fit, so it looks like the real landing page. */
const VIEW_W = 1440;
/** No load event by then: the frame is treated as failed and the recording plays instead. */
const FRAME_TIMEOUT = 8000;
/**
 * The framed site gets no camera, microphone, autoplay with sound or other powers: a site with an audio intro stays
 * silent until the visitor presses inside it.
 */
export const FRAME_ALLOW = "autoplay 'none'; camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; usb 'none'; display-capture 'none'";

type Mode = "still" | "live" | "video";

const noop = () => () => {};
/** What this visit can have (the server HTML is the still). Reduced motion, Save-Data and crawlers get the still. */
function visitMode(p: Project): Mode {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || conn?.saveData) return "still";
  if (document.documentElement.getAttribute("data-intro") === "skip") return "still";
  // frameable only where the site allows it: some allow just this site's production address (not previews)
  const frameable = !!p.liveUrl && p.frame !== false && (!p.frameFrom || window.location.origin === p.frameFrom);
  return frameable ? "live" : p.video ? "video" : "still";
}

/**
 * A project shown live: the real site in a sandboxed iframe, rendered at a desktop width and scaled into the box, over
 * its landing-page still until it has loaded (then a crossfade). Only one live site runs on the page at a time, and
 * only while its host says so: the nearest [data-live-host] element carries data-live while this project is the one on
 * show (on screen, its beat or row open). When the host lets go the iframe is removed, not hidden, which frees it.
 *
 * The recording is only a fallback: a site that cannot be framed from here, or one that fails to load in time. In a
 * framed card (chrome) the site takes no pointer input until "Click to try it live", so scrolling past it is never
 * trapped; "Done", Esc (while the page has focus), a press outside or scrolling the page hands the pointer back. A refused frame still fires load (the
 * browser shows its error page and the page cannot tell), so the card's bar always offers the recording and the site.
 */
export default function LiveFrame({ p, chrome = false, dwell = 0 }: { p: Project; chrome?: boolean; dwell?: number }) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const owner = useLiveOwner();
  const mode = useSyncExternalStore(noop, () => visitMode(p), () => "still" as Mode);
  const touch = useSyncExternalStore(noop, () => window.matchMedia("(hover: none), (pointer: coarse)").matches, () => false);
  const [want, setWant] = useState(false);
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });

  // the host decides when this project is on show (after a short dwell, so a quick pass never loads a site)
  useEffect(() => {
    const host = rootRef.current?.closest("[data-live-host]");
    if (!host) return;
    let t = 0;
    const update = () => {
      window.clearTimeout(t);
      const on = host.hasAttribute("data-live");
      t = window.setTimeout(() => setWant(on), on ? dwell : 0);
    };
    update();
    const mo = new MutationObserver(update);
    mo.observe(host, { attributes: true, attributeFilter: ["data-live"] });
    return () => {
      mo.disconnect();
      window.clearTimeout(t);
    };
  }, [dwell]);

  const live = mode === "live" && !failed;
  useEffect(() => {
    if (want && live) claimLive(id);
    else releaseLive(id);
  }, [want, live, id]);
  useEffect(() => () => releaseLive(id), [id]);
  const active = live && want && owner === id;

  // fit the desktop-width page into the box
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const ro = new ResizeObserver(() => setBox({ w: view.clientWidth, h: view.clientHeight }));
    ro.observe(view);
    return () => ro.disconnect();
  }, []);

  // the fallback recording plays only while the project is on show
  const showVideo = (mode === "video" || (mode === "live" && failed)) && !!p.video;
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (want && !document.hidden) {
      if (!v.getAttribute("src") && p.video) v.src = p.video;
      v.play().catch(() => {});
    } else v.pause();
  }, [want, showVideo, p.video]);

  const url = p.liveUrl ?? "";
  const host = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return (
    <div ref={rootRef} className={`lf${chrome ? " lf-chrome" : ""}`}>
      {chrome && (
        <div className="lf-bar">
          <span className="lf-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="lf-url">{host}</span>
          {active && p.video && (
            <button type="button" className="lf-rec" onClick={() => setFailed(true)}>
              Recording
            </button>
          )}
          {url && (
            <a className="lf-open" href={url} target="_blank" rel="noopener noreferrer">
              Open <span aria-hidden="true">↗</span>
              <span className="sr-only"> {p.title} (new tab)</span>
            </a>
          )}
        </div>
      )}
      <div ref={viewRef} className="lf-view">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="lf-poster" src={p.thumb} alt={chrome ? `${p.title}, its landing page` : ""} loading="lazy" decoding="async" />
        {showVideo && <video ref={videoRef} className="lf-video" poster={p.thumb} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1} />}
        {active && box.w > 0 && (
          <Live p={p} url={url} chrome={chrome} touch={touch} box={box} onFail={() => setFailed(true)} />
        )}
      </div>
    </div>
  );
}

/** The mounted site: fresh each time the frame is active (its load and try-it state start over with it). */
function Live({ p, url, chrome, touch, box, onFail }: { p: Project; url: string; chrome: boolean; touch: boolean; box: { w: number; h: number }; onFail: () => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const tryRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [play, setPlay] = useState(false);
  // focus follows the switch: into the live site's controls on "try it live", back to that button on Done or Esc (a
  // press elsewhere on the page keeps its own focus)
  const giveBack = useRef(false);
  const stopPlay = (returnFocus: boolean) => {
    giveBack.current = returnFocus;
    setPlay(false);
  };
  useEffect(() => {
    if (play) doneRef.current?.focus({ preventScroll: true });
    else if (giveBack.current) {
      giveBack.current = false;
      tryRef.current?.focus({ preventScroll: true });
    }
  }, [play]);

  // not loaded in time: the recording instead; a slow or refused frame offers the way out
  useEffect(() => {
    if (loaded) return;
    const t = window.setTimeout(onFail, FRAME_TIMEOUT);
    return () => window.clearTimeout(t);
  }, [loaded, onFail]);

  // trying it live: Esc, a press outside the frame, or scrolling the page hands the pointer back to the page
  useEffect(() => {
    if (!play) return;
    const wrap = wrapRef.current;
    const y0 = window.scrollY;
    const stop = () => stopPlay(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stopPlay(true);
    const onDown = (e: Event) => wrap && !wrap.contains(e.target as Node) && stop();
    const onScroll = () => Math.abs(window.scrollY - y0) > 60 && stop();
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("wheel", onDown, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("wheel", onDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, [play]);

  const scale = box.w / VIEW_W;
  return (
    <div ref={wrapRef} className={`lf-live${loaded ? " lf-loaded" : ""}${play ? " lf-play" : ""}`} data-lenis-prevent={play || undefined}>
      {play && (
        <button ref={doneRef} type="button" className="lf-done" onClick={() => stopPlay(true)}>
          Done
        </button>
      )}
      {/* until "try it live" the site is a picture: nothing in it can be reached by Tab or read out */}
      <iframe
        src={url}
        title={`${p.title}, live site`}
        tabIndex={play ? 0 : -1}
        inert={!play}
        aria-hidden={!play || undefined}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        allow={FRAME_ALLOW}
        referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => setLoaded(true)}
        style={{ width: VIEW_W, height: Math.max(1, Math.round(box.h / scale)), transform: `scale(${scale})` }}
      />
      {chrome && loaded && !play && (
        <button ref={tryRef} type="button" className="lf-try" onClick={() => setPlay(true)}>
          {touch ? "Tap" : "Click"} to try it live
        </button>
      )}
    </div>
  );
}
