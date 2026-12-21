/**
 * Response headers, read by next.config.ts and checked by scripts/check-headers.mjs.
 *
 * Scripts: 'self' plus 'unsafe-inline'. The page is static, so a per-request nonce would make it dynamic, and
 * hashes do not hold on Vercel: the HTML it serves splits Next's inline RSC scripts differently from the build
 * output (PR #19 shipped hashes and 12 of 16 inline scripts were blocked; reverted in #20). The page takes no
 * user input, so the rest of the policy carries the weight: no eval, no other script origins, no plugins,
 * base-uri and form-action locked, connections and frames limited to exact origins, framing denied.
 */

import { projects } from "../data/site";

/**
 * Hosts a framed project passes through on its way in, so they must be allowed as frames too.
 * Cresco (careeros-smoky) is on Clerk's development instance, which bounces a new visitor's frame through this
 * handshake host and back; without it the Cresco window stays blank (seen in Playwright, Dec 2026).
 */
export const FRAME_REDIRECT_ORIGINS = ["https://guiding-humpback-42.clerk.accounts.dev"];

/** Origins the project live windows may show in their sandboxed iframe: the projects' live sites plus the hops above. */
export const FRAME_ORIGINS: string[] = [
  ...new Set([
    ...projects.flatMap((p) => (p.liveUrl ? [new URL(p.liveUrl).origin] : [])),
    ...FRAME_REDIRECT_ORIGINS,
  ]),
].sort();

/** Turned off: nothing on the page asks for these. Fullscreen and autoplay keep their defaults (video controls use them). */
export const PERMISSIONS_POLICY = [
  "accelerometer",
  "browsing-topics",
  "camera",
  "display-capture",
  "geolocation",
  "gyroscope",
  "hid",
  "idle-detection",
  "magnetometer",
  "microphone",
  "midi",
  "payment",
  "serial",
  "usb",
  "xr-spatial-tracking",
]
  .map((f) => `${f}=()`)
  .join(", ");

/** The page CSP. */
export function pageCsp(): string {
  return [
    "default-src 'self'",
    // Next's inline bootstrap and RSC payload scripts, the intro and theme scripts in layout.tsx (see the top comment)
    "script-src 'self' 'unsafe-inline'",
    // React writes style="" attributes into the server HTML; a style hash or nonce cannot cover attributes.
    "style-src 'self' 'unsafe-inline'",
    // blob: for the film grain tile (Noise), data: for small inline images
    "img-src 'self' data: blob:",
    "media-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    `frame-src ${FRAME_ORIGINS.join(" ")}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

export type Header = { key: string; value: string };

/** Small headers for every response, files included. */
export const BASE_HEADERS: Header[] = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // no other site may pull these files into its own page (images, video, scripts); top-level visits and link-preview
  // fetchers are not affected
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

/**
 * Headers that only mean something on an HTML page. The CSP alone is about 2 KB, so files (JS, CSS, images, video)
 * don't carry it: it would add that much to every one of the ~20 responses of a first visit.
 * `csp: false` leaves the CSP out (next dev, which needs eval and a websocket).
 */
export function pageHeaders(opts: { csp: boolean }): Header[] {
  const out: Header[] = [
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
  if (opts.csp) out.unshift({ key: "Content-Security-Policy", value: pageCsp() });
  return out;
}

/**
 * Page paths: everything except build output and files with a static-file extension. Unknown paths with a dot
 * (`/.env`, `/x.php`, `/missing.html`) answer with the HTML 404 page, so they keep the page headers too.
 */
export const PAGE_SOURCE =
  "/:path((?!_next/static/|_next/image)(?!.*\\.(?:js|mjs|css|map|jpe?g|png|webp|avif|gif|svg|ico|mp4|webm|woff2?|ttf|pdf|txt|xml|json)$).*)";

/**
 * Files in public/ have no content hash in their names, so they get a day of fresh cache and then a week of
 * serve-while-revalidating (a replaced video shows up within a day). Hashed build files keep Next's immutable year.
 */
export const PUBLIC_MEDIA_CACHE = "public, max-age=86400, stale-while-revalidate=604800";
