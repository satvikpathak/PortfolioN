"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { badge, person } from "@/data/site";
import type { LanyardProps } from "./rb/Lanyard";
import { useTheme } from "./ThemeToggle";

const W = 640;
const H = 900;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** The card face texture's height: the name and role stay crisp on a 2x screen at any size the card is shown. */
const FACE_H = 2048;
/** The back's height: the photo is 800 px tall, so 1024 holds all of it; more only upscales it and gives the GPU more to minify. */
const BACK_H = 1024;

/** Gives the main thread back between the steps of drawing the face, so none of them is a long task. */
const pause = () =>
  new Promise<void>((resolve) => {
    const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (s?.yield) s.yield().then(resolve, resolve);
    else setTimeout(resolve, 0);
  });

/**
 * Draws the card face from the badge image: a circle crop, the name and role, in the page's own fonts. It is drawn at
 * FACE_H pixels tall (the layout below is in 640 x 900 units, scaled up), so the text is drawn at full size, never
 * upscaled, and handed to the card as a canvas (no PNG encode).
 */
async function drawFace(ring: "orange" | "silver") {
  const img = await loadImage(badge.image);
  await img.decode?.().catch(() => {});
  await document.fonts.ready;
  await pause();

  // the picture, cropped square and (silver) desaturated at its own size, on a canvas that is cheap to read back
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  const inset = s * 0.055;
  const side = Math.max(1, Math.round(s - inset * 2));
  const tmp = document.createElement("canvas");
  tmp.width = tmp.height = side;
  const t = tmp.getContext("2d", { willReadFrequently: true });
  if (!t) return null;
  t.drawImage(img, (img.naturalWidth - s) / 2 + inset, (img.naturalHeight - s) / 2 + inset, side, side, 0, 0, side, side);
  if (ring === "silver") {
    // desaturate by hand: canvas filters are missing in Safari
    const d = t.getImageData(0, 0, side, side);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11;
      const lift = Math.min(255, v * 1.08);
      d.data[i] = d.data[i + 1] = d.data[i + 2] = lift;
    }
    t.putImageData(d, 0, 0);
  }
  await pause();

  const k = FACE_H / H;
  const c = document.createElement("canvas");
  c.width = Math.round(W * k);
  c.height = FACE_H;
  const x = c.getContext("2d");
  if (!x) return null;
  x.scale(k, k);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#1b1b1b");
  g.addColorStop(1, "#0a0a0a");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  const r = 190;
  const cx = W / 2;
  const cy = 380;
  x.save();
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.clip();
  x.imageSmoothingQuality = "high";
  x.drawImage(tmp, cx - r, cy - r, r * 2, r * 2);
  x.restore();

  const css = getComputedStyle(document.documentElement);
  const display = css.getPropertyValue("--font-display").trim() || "sans-serif";
  const body = css.getPropertyValue("--font-body").trim() || "sans-serif";
  x.fillStyle = "#f3f2ef";
  x.textAlign = "center";
  x.font = `800 64px ${display}`;
  x.fillText(person.name.toUpperCase(), cx, 668);
  x.fillStyle = "#b9b6b0";
  x.font = `500 26px ${body}`;
  x.fillText(person.role.replace("/", " / "), cx, 712);

  x.fillStyle = "#3a3a3a";
  x.fillRect(48, 790, W - 96, 1);
  x.fillStyle = "#8d8a84";
  x.font = `500 20px ${body}`;
  x.textAlign = "left";
  x.fillText("SP", 48, 836);
  x.textAlign = "right";
  x.fillText(badge.tagline, W - 48, 836);
  return c;
}

/**
 * Draws the back of the card: the photo (632 x 800, so barely scaled at 1024 tall) under a plain band that holds the
 * clip slot, in a canvas with the card's proportions (1.6 : 2.25), and a thin caption over a soft shade at the bottom.
 */
async function drawBack() {
  const img = await loadImage(badge.back);
  await img.decode?.().catch(() => {});
  await document.fonts.ready;
  await pause();
  // the photo is scaled once, here, smoothly, to a size the GPU mipmaps cleanly
  const k = BACK_H / H;
  const w = Math.round(W * k);
  const h = BACK_H;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  if (!x) return null;
  x.fillStyle = "#121212";
  x.fillRect(0, 0, w, h);
  // the photo fills the card from just under the clip slot to the bottom edge, cropped (cover) about its centre; the
  // file is already cut to that shape with the face centred
  const top = Math.round(h * 0.1);
  const ph = h - top;
  const s = Math.max(w / img.naturalWidth, ph / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = "high";
  x.drawImage(img, (w - dw) / 2, top + (ph - dh) / 2, dw, dh);
  // a hairline where the photo starts, like the rule on the front
  x.fillStyle = "rgba(255,255,255,0.08)";
  x.fillRect(0, top, w, Math.max(1, Math.round(k)));
  const fade = Math.round(h * 0.15);
  const shade = x.createLinearGradient(0, h - fade, 0, h);
  shade.addColorStop(0, "rgba(10,10,10,0)");
  shade.addColorStop(1, "rgba(10,10,10,0.78)");
  x.fillStyle = shade;
  x.fillRect(0, h - fade, w, fade);
  const body = getComputedStyle(document.documentElement).getPropertyValue("--font-body").trim() || "sans-serif";
  x.fillStyle = "#e9e7e2";
  x.font = `500 ${Math.round(w * 0.031)}px ${body}`;
  x.textAlign = "center";
  x.fillText(badge.backCaption.toUpperCase(), w / 2, h - Math.round(w * 0.06));
  return c;
}

/**
 * The badge, hanging in the hero. Everyone gets the card as plain HTML at first paint (no JavaScript, reduced motion,
 * Save-Data, crawlers or a 3D failure keep it). three.js and the strap physics start loading once the page is idle during the
 * intro, and the card you can grab, swing and flip takes the card's place only after its first frame has drawn. The 3D
 * card is drawn in a layer over the whole viewport, hanging from the top of this box, so it can be dragged anywhere
 * without being clipped; the HTML card stays in place (hidden) as its measure. Phones get a smaller card that hangs
 * still until touched.
 */
export default function Badge() {
  const ref = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const cardRef = useRef<HTMLDivElement>(null);
  const [face, setFace] = useState<HTMLCanvasElement | null>(null);
  const [back, setBack] = useState<HTMLCanvasElement | null>(null);
  const [Lanyard, setLanyard] = useState<ComponentType<LanyardProps> | null>(null);
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState(false);
  // the 3D card starts only once the intro has gone (its loop must not take frames from the intro) and once the agents
  // have built the first screen (it is drawn over the page, so it must not show over the wireframe)
  const [after, setAfter] = useState(false);
  const [built, setBuilt] = useState(false);

  useEffect(() => {
    const html = document.documentElement;
    const check = () => {
      if (html.getAttribute("data-intro") === "show") return false;
      setAfter(true);
      return true;
    };
    if (check()) return;
    const mo = new MutationObserver(() => check() && mo.disconnect());
    mo.observe(html, { attributes: true, attributeFilter: ["data-intro"] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    // wait for the whole first screen: starting WebGL mid-build would cost the last line its frames
    const screen = ref.current?.closest<HTMLElement>("header, section") ?? ref.current?.closest<HTMLElement>("[data-build]");
    // a replay puts the blocks back to wireframes: the card goes with them and comes back once they are built
    // and only once the last reveals have played (about 0.5 s): its WebGL start-up must not freeze them mid-wipe
    let later = 0;
    let was: boolean | null = null;
    const check = () => {
      const waiting = !!(screen?.matches(".bp-wait") || screen?.querySelector(".bp-wait"));
      if (waiting === was) return;
      was = waiting;
      window.clearTimeout(later);
      if (waiting) {
        // the HTML card is the one shown until a new scene is ready (and the new one fades in again)
        setBuilt(false);
        setReady(false);
      }
      else later = window.setTimeout(() => setBuilt(true), 650);
    };
    check();
    if (!screen) return () => window.clearTimeout(later);
    const mo = new MutationObserver(check);
    mo.observe(screen, { attributes: true, attributeFilter: ["class"], subtree: true });
    return () => {
      mo.disconnect();
      window.clearTimeout(later);
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // three.js only after Enter (the intro gets the main thread to itself) and only on a desktop with a fine pointer:
    // phones and touch screens keep the HTML card (one WebGL context fewer, and no three.js chunk: about 560 kB before compression)
    if (!after) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches || window.matchMedia("(max-width: 760px)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    // crawlers and link previews (the intro skipped for them) keep the HTML card: no three.js for a bot
    if (document.documentElement.getAttribute("data-intro") === "skip") return;
    let alive = true;
    const load = () => {
      setPhone(window.matchMedia("(max-width: 760px)").matches);
      Promise.all([drawFace(badge.ring), import("./rb/Lanyard"), drawBack().catch(() => null)])
        .then(([canvas, mod, backCanvas]) => {
          if (!alive || !canvas) return;
          setFace(canvas);
          // no photo (it failed to load): the front on both sides, as before
          setBack(backCanvas);
          setLanyard(() => mod.default);
        })
        .catch(() => {});
    };
    // when the main thread is free after Enter (the card waits for the first screen to be built anyway)
    const idle = "requestIdleCallback" in window;
    const id = idle ? window.requestIdleCallback(load, { timeout: 2500 }) : window.setTimeout(load, 900);
    return () => {
      alive = false;
      if (idle) window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, [after]);

  // where the 3D card hangs: from the top of this box, at the HTML card's place and width (read every frame it is shown)
  const place = useCallback(() => {
    const box = ref.current;
    const card = cardRef.current;
    if (!box || !card || !card.offsetWidth) return null;
    const b = box.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    // the sticky nav: it keeps the pointer over its band, and the card passes under it
    const nav = document.querySelector(".nav")?.getBoundingClientRect();
    return { x: c.left + c.width / 2, y: b.top, card: card.offsetWidth, hang: c.top - b.top, under: nav ? nav.bottom : 0 };
  }, []);
  const watch = useCallback(() => ref.current, []);

  return (
    <div
      ref={ref}
      className={`badge badge-${badge.ring}${ready ? " badge-3d" : ""}`}
      role="img"
      aria-label={`ID badge: ${person.name}, ${person.role}. ${badge.backAlt}.`}
    >
      <div ref={cardRef} className="badge-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={badge.image} alt="" width={182} height={182} loading="eager" fetchPriority="high" decoding="async" />
        <b>{person.name}</b>
        <i>{person.role.replace("/", " / ")}</i>
        <small>
          <span>SP</span>
          <span>{badge.tagline}</span>
        </small>
      </div>
      {face && Lanyard && after && built && (
        <Lanyard
          frontImage={face}
          backImage={back ?? face}
          cardColor="#0d0d0d"
          finish="glossy"
          metal="silver"
          strapColor={theme === "dark" ? "#3a3a3a" : "#161616"}
          breeze={phone ? 0 : 0.35}
          layer={{ place, watch }}
          className={ready ? undefined : "lanyard-wait"}
          onReady={() => setReady(true)}
          onFail={() => {
            // WebGL went away: back to the HTML card
            setReady(false);
            setLanyard(null);
          }}
        />
      )}
    </div>
  );
}
