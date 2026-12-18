"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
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

/** Draws the card face from the badge image: a circle crop, the name and role, in the page's own fonts. */
async function drawFace(ring: "orange" | "silver") {
  const img = await loadImage(badge.image);
  await document.fonts.ready;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  if (!x) return null;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#1b1b1b");
  g.addColorStop(1, "#0a0a0a");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  // the picture, cropped to its circle (the source has white corners)
  const r = 190;
  const cx = W / 2;
  const cy = 380;
  const tmp = document.createElement("canvas");
  tmp.width = tmp.height = r * 2;
  const t = tmp.getContext("2d");
  if (!t) return null;
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  const inset = s * 0.055;
  t.drawImage(img, (img.naturalWidth - s) / 2 + inset, (img.naturalHeight - s) / 2 + inset, s - inset * 2, s - inset * 2, 0, 0, r * 2, r * 2);
  if (ring === "silver") {
    // desaturate by hand: canvas filters are missing in Safari
    const d = t.getImageData(0, 0, r * 2, r * 2);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11;
      const lift = Math.min(255, v * 1.08);
      d.data[i] = d.data[i + 1] = d.data[i + 2] = lift;
    }
    t.putImageData(d, 0, 0);
  }
  x.save();
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.clip();
  x.drawImage(tmp, cx - r, cy - r);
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
  x.fillText("Products people play", W - 48, 836);
  return c.toDataURL("image/png");
}

/**
 * The badge, hanging in the hero. Everyone gets the card as plain HTML at first paint (no JavaScript, reduced motion,
 * Save-Data or a 3D failure keep it). three.js and the strap physics start loading once the page is idle during the
 * intro, and the card you can grab, swing and flip takes the card's place only after its first frame has drawn.
 * Phones get a smaller card that hangs still until touched.
 */
export default function Badge() {
  const ref = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const [face, setFace] = useState<string | null>(null);
  const [Lanyard, setLanyard] = useState<ComponentType<LanyardProps> | null>(null);
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState(false);
  // the 3D card starts only once the intro has gone: its loop must not take frames from the intro
  const [after, setAfter] = useState(false);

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
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    let alive = true;
    const load = () => {
      setPhone(window.matchMedia("(max-width: 760px)").matches);
      Promise.all([drawFace(badge.ring), import("./rb/Lanyard")])
        .then(([url, mod]) => {
          if (!alive || !url) return;
          setFace(url);
          setLanyard(() => mod.default);
        })
        .catch(() => {});
    };
    // after first paint, when the main thread is free (the intro is still up, so it is ready by Enter)
    const idle = "requestIdleCallback" in window;
    const id = idle ? window.requestIdleCallback(load, { timeout: 2500 }) : window.setTimeout(load, 900);
    return () => {
      alive = false;
      if (idle) window.cancelIdleCallback(id);
      else clearTimeout(id);
    };
  }, []);

  return (
    <div ref={ref} className={`badge badge-${badge.ring}${ready ? " badge-3d" : ""}`} aria-hidden="true">
      <div className="badge-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={badge.image} alt="" width={182} height={182} loading="lazy" decoding="async" />
        <b>{person.name}</b>
        <i>{person.role.replace("/", " / ")}</i>
        <small>
          <span>SP</span>
          <span>Products people play</span>
        </small>
      </div>
      {face && Lanyard && after && (
        <Lanyard
          frontImage={face}
          backImage={face}
          cardColor="#0d0d0d"
          finish="glossy"
          metal="silver"
          strapColor={theme === "dark" ? "#3a3a3a" : "#161616"}
          size={phone ? 0.62 : 0.6}
          strapLength={phone ? 0.5 : 0.62}
          breeze={phone ? 0 : 0.35}
          anchor={phone ? "right" : "center"}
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
