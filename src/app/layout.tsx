import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { Archivo, Inter } from "next/font/google";
import "./globals.css";

const display = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-display", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://portfolio-n-lilac.vercel.app"),
  title: "Satvik Pathak — SDE/FDE",
  description:
    "Satvik Pathak, SDE/FDE. Full stack products and the ML underneath them: Crimefloor, Northstar, Latent Immune System and more.",
  alternates: { canonical: "/" },
  openGraph: {
    url: "/",
    siteName: "Satvik Pathak",
    title: "Satvik Pathak — SDE/FDE",
    description: "Full stack products and the ML underneath them.",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: "Satvik Pathak — SDE/FDE" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f2ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0d0d" },
  ],
};

/**
 * Runs before first paint: puts the saved theme (or the system's) on <html>, so the page never flashes the other one.
 * Not rendered by React, so it cannot disagree with the server's markup.
 */
const themeScript = `(function(){var d=document.documentElement,t;try{t=localStorage.getItem("theme")}catch(e){}if(t!=="dark"&&t!=="light")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.setAttribute("data-theme",t);var c=t==="dark"?"#0d0d0d":"#f3f2ef";var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++)m[i].setAttribute("content",c)})();`;

/**
 * Runs before first paint: every visit shows the intro, except crawlers and link-preview bots. Without JS the attribute is never set,
 * so the intro stays hidden and the page is fully readable (crawlers, no-JS). If the app's script never starts
 * (js-on is set by IntroGate), the intro removes itself after 6 s so it can never trap a visitor. Enter works from first
 * paint: a press on the gate (or the Enter or Space key) before the app has started opens the page at once (the intro
 * is marked done; the app then starts straight into the page, as for a returning crawler); once IntroGate runs (js-on)
 * it owns the gate and these listeners stand down. Crawlers and link
 * preview bots skip it, so they see the page as rendered.
 */
const introScript = `(function(){var d=document.documentElement;var seen=/bot([^a-z0-9_]|$)|crawl|spider|slurp|lighthouse|google-inspectiontool|googleother|facebookexternalhit|embedly|bingpreview/i.test(navigator.userAgent.replace(/cubot/ig,""));d.setAttribute("data-intro",seen?"skip":"show");if(!seen)d.classList.add("js");if(seen){setTimeout(function(){d.classList.add("ready")},60)}else{var off=function(){document.removeEventListener("click",q,true);document.removeEventListener("keydown",q,true)},q=function(e){if(d.classList.contains("js-on")||d.getAttribute("data-intro")!=="show")return off();var k=e.type==="keydown";if(k?e.key!=="Enter"&&e.key!==" ":!(e.target&&e.target.closest&&e.target.closest("#intro")))return;if(k)e.preventDefault();off();d.setAttribute("data-intro","done");var m=document.getElementById("main");if(m){m.removeAttribute("aria-hidden");m.inert=false}d.classList.add("ready");var i=location.hash.slice(1);try{i=decodeURIComponent(i)}catch(x){}var g=i?document.getElementById(i):null;if(g){g.scrollIntoView();if(!g.hasAttribute("tabindex"))g.setAttribute("tabindex","-1")}var h=g||document.getElementById("hero-h");if(h)h.focus({preventScroll:true})};document.addEventListener("click",q,true);document.addEventListener("keydown",q,true);setTimeout(function(){if(!d.classList.contains("js-on")){var c=[].slice.call(document.querySelectorAll("#main > *")).filter(function(e){var q=getComputedStyle(e).position;return q!=="sticky"&&q!=="fixed"&&e.getBoundingClientRect().bottom>0}),k=c.filter(function(e){var r=e.getBoundingClientRect().top;return r>=0&&r<innerHeight})[0]||c[0],t=k?k.getBoundingClientRect().top:0;d.classList.remove("js");if(k)window.scrollBy({top:k.getBoundingClientRect().top-t,behavior:"instant"});d.setAttribute("data-intro","done");var m=document.getElementById("main");if(m){m.removeAttribute("aria-hidden");m.inert=false}d.classList.add("ready")}},6000)}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: introScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
