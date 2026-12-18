"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { badge, person } from "@/data/site";
import type { LanyardProps } from "./rb/Lanyard";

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
 * The badge. Everyone gets the card as plain HTML first (no JavaScript, phones, reduced motion, or a 3D failure all
 * keep it). On a desktop with a mouse, three.js and the strap physics load once the contact section is close, and the
 * card you can grab and throw takes the card's place only after its first frame has drawn.
 */
export default function Badge() {
  const ref = useRef<HTMLDivElement>(null);
  const [face, setFace] = useState<string | null>(null);
  const [Lanyard, setLanyard] = useState<ComponentType<LanyardProps> | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches ||
      window.innerWidth < 900;
    if (still) return;
    let alive = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        Promise.all([drawFace(badge.ring), import("./rb/Lanyard")])
          .then(([url, mod]) => {
            if (!alive || !url) return;
            setFace(url);
            setLanyard(() => mod.default);
          })
          .catch(() => {});
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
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
      {face && Lanyard && (
        <Lanyard
          frontImage={face}
          backImage={face}
          cardColor="#0d0d0d"
          finish="glossy"
          metal="silver"
          strapColor="#161616"
          size={0.52}
          strapLength={0.55}
          breeze={0.35}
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
