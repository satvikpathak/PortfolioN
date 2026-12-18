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

export const viewport: Viewport = { themeColor: "#0b0b0b" };

/**
 * Runs before first paint: every visit shows the intro, except crawlers and link-preview bots. Without JS the attribute is never set,
 * so the intro stays hidden and the page is fully readable (crawlers, no-JS). If the app's script never starts
 * (js-on is set by IntroGate), the intro removes itself after 6 s so it can never trap a visitor. Crawlers and link
 * preview bots skip it, so they see the page as rendered.
 */
const introScript = `(function(){var d=document.documentElement;var seen=/bot|crawl|spider|slurp|lighthouse|facebookexternalhit|embedly|bingpreview/i.test(navigator.userAgent);d.setAttribute("data-intro",seen?"skip":"show");if(seen){setTimeout(function(){d.classList.add("ready")},60)}else{setTimeout(function(){if(!d.classList.contains("js-on")){d.setAttribute("data-intro","done");var m=document.getElementById("main");if(m){m.removeAttribute("aria-hidden");m.inert=false}d.classList.add("ready")}},6000)}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: introScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
