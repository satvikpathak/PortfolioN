"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { preconnect } from "react-dom";
import type { Project } from "@/data/site";
import { claimLive, forgetLive, releaseLive, useLiveOwner, useLiveWarm } from "@/components/live-slot";

/** The site is laid out at a desktop width and scaled down to fit, so it looks like the real landing page. */
const VIEW_W = 1440;
/** No load event by then: the frame is treated as failed and the recording plays instead. */
const FRAME_TIMEOUT = 8000;
/**
 * After the load event the site may still play its own intro (Crimefloor: a mascot, then the landing; about a second on a fast machine, more on a slow one).
 * The landing still stays on top until then, so a visitor never watches an intro or a half-drawn scene.
 */
const READY_AFTER_LOAD = 2200;
/**
 * The site is shrunk with CSS zoom where the browser has it (not a transform): the framed page then renders at the
 * reduced pixel ratio, so a WebGL scene laid out at 1440 px draws a quarter of the pixels on a phone, not 3x more.
 */
// Chromium only (navigator.userAgentData is Chromium's): there the framed page is measured to lay out at 1440 px at
// the reduced ratio; Firefox lays it out at 1440 px but at the full ratio (no gain), and WebKit (every iPhone) was not
// checked, so both keep the transform, which behaves the same everywhere.
const ZOOM = typeof CSS !== "undefined" && CSS.supports("zoom", "0.5") && typeof navigator !== "undefined" && "userAgentData" in navigator;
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
 * its landing-page still until it has loaded and its own intro has played (then a crossfade). Only one live site is on
 * show at a time, and only while its host says so: the nearest [data-live-host] element carries data-live while this
 * project is the one on show (on screen, its beat or row open). When the host lets go the frame is kept warm (hidden)
 * for a while, so returning never reloads the site; after that, or once another frame has been left since, it is removed.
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
  const warm = useLiveWarm();
  const mode = useSyncExternalStore(noop, () => visitMode(p), () => "still" as Mode);
  const touch = useSyncExternalStore(noop, () => window.matchMedia("(hover: none), (pointer: coarse)").matches, () => false);
  const [want, setWant] = useState(false);
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  // phones: a framed card plays its recording until the visitor taps "Tap to try it live" (a live site cost the page
  // about 12 fps there); the tap belongs to one showing, so leaving the project drops the site (no warm frame)
  const gate = touch && chrome;
  const [tapped, setTapped] = useState(false);
  const [wasWanted, setWasWanted] = useState(want);
  if (wasWanted !== want) {
    setWasWanted(want);
    if (!want) setTapped(false);
  }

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

  const live = mode === "live" && !failed && (!gate || tapped);
  useEffect(() => {
    if (want && live) claimLive(id);
    else releaseLive(id);
  }, [want, live, id]);
  useEffect(
    () => () => {
      releaseLive(id);
      forgetLive(id);
    },
    [id],
  );
  useEffect(() => {
    if (failed) forgetLive(id);
  }, [failed, id]);
  const active = live && want && owner === id;
  // kept loaded but hidden for a while after it was on show: coming back shows it at once (no reload, no intro)
  // (also while it still holds the slot: the host lets go a render before the slot hands it on, and dropping the frame
  // in between would reload it)
  const kept = live && (warm === id || owner === id);

  // the browser opens the connection to the site early, so its first load is quicker
  useEffect(() => {
    if (mode === "live" && p.liveUrl) preconnect(new URL(p.liveUrl).origin);
  }, [mode, p.liveUrl]);

  // fit the desktop-width page into the box
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    // (a card out of view may measure 0 for a moment: its frame keeps the last real size instead of being dropped)
    const ro = new ResizeObserver(() => {
      if (view.clientWidth > 0 && view.clientHeight > 0) setBox({ w: view.clientWidth, h: view.clientHeight });
    });
    ro.observe(view);
    return () => ro.disconnect();
  }, []);

  // the fallback recording plays only while the project is on show
  // (phones: also before the tap, and it stays underneath, paused, while the site loads over it)
  const showVideo = (mode === "video" || (mode === "live" && (failed || gate))) && !!p.video;
  const tappedLive = gate && tapped && !failed;
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (want && !document.hidden && !tappedLive) {
      if (!v.getAttribute("src") && p.video) v.src = p.video;
      v.play().catch(() => {});
    } else v.pause();
  }, [want, showVideo, p.video, tappedLive]);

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
        {gate && mode === "live" && !failed && !tapped && want && (
          <button type="button" className="lf-try" onClick={() => setTapped(true)}>
            Tap to try it live
          </button>
        )}
        {(active || kept) && box.w > 0 && (
          <Live p={p} url={url} chrome={chrome} touch={touch} box={box} shown={active} autoPlay={gate} onFail={() => setFailed(true)} />
        )}
      </div>
    </div>
  );
}

/**
 * The mounted site: loaded once, then shown or kept warm (hidden) by the slot. Its try-it state belongs to one showing:
 * scrolling away ends it before the frame is hidden.
 */
function Live({ p, url, chrome, touch, box, shown, autoPlay, onFail }: { p: Project; url: string; chrome: boolean; touch: boolean; box: { w: number; h: number }; shown: boolean; autoPlay: boolean; onFail: () => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const tryRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [ready, setReady] = useState(false);
  const [rawPlay, setPlay] = useState(false);
  // try-it-live belongs to one showing: once the frame is hidden (kept warm), coming back needs a new opt-in
  const [wasShown, setWasShown] = useState(shown);
  if (wasShown !== shown) {
    setWasShown(shown);
    if (!shown) setPlay(false);
  }
  // mounted by a tap (phones): it goes straight to trying it live once ready, without a second tap
  const [autoDone, setAutoDone] = useState(false);
  if (autoPlay && ready && shown && !autoDone) {
    setAutoDone(true);
    setPlay(true);
  }
  const play = rawPlay && shown;
  // loaded, then a moment for the site's own intro before the landing still gives way
  const readyTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(readyTimer.current), []);
  const onLoad = () => {
    setLoaded(true);
    window.clearTimeout(readyTimer.current);
    readyTimer.current = window.setTimeout(() => setReady(true), READY_AFTER_LOAD);
  };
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
  // (counted only while on show: a frame left mid-load and kept warm must not fail while nobody is watching it)
  useEffect(() => {
    if (loaded || !shown) return;
    const t = window.setTimeout(onFail, FRAME_TIMEOUT);
    return () => window.clearTimeout(t);
  }, [loaded, shown, onFail]);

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
    <div ref={wrapRef} className={`lf-live${ready && shown ? " lf-loaded" : ""}${shown ? "" : " lf-kept"}${play ? " lf-play" : ""}`} data-lenis-prevent={play || undefined}>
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
        onLoad={onLoad}
        style={{ width: VIEW_W, height: Math.max(1, Math.round(box.h / scale)), ...(ZOOM ? { zoom: scale } : { transform: `scale(${scale})` }) }}
      />
      {chrome && ready && shown && !play && (
        <button ref={tryRef} type="button" className="lf-try" onClick={() => setPlay(true)}>
          {touch ? "Tap" : "Click"} to try it live
        </button>
      )}
    </div>
  );
}
