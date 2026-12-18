/**
 * Response headers for every path, read by next.config.ts and checked by scripts/check-headers.mjs.
 *
 * The page is prerendered (static), so a per-request nonce is not possible without making it dynamic. Instead the CSP
 * allows each inline script by its SHA-256 hash: `npm run build` (scripts/build.mjs) builds once, hashes every inline
 * script in the prerendered HTML, then builds again with the same build id, so the HTML and the hashes match exactly.
 * A build that was not made that way (a bare `next build`) gets `'unsafe-inline'` for scripts instead, so it still
 * works; check-headers fails on that.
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

const HASH = /^sha256-[A-Za-z0-9+/]{43}=$/;

/** The page CSP. `scriptHashes` are `sha256-…` values; with none, inline scripts are allowed by `'unsafe-inline'`. */
export function pageCsp(scriptHashes: string[]): string {
  const bad = scriptHashes.filter((h) => !HASH.test(h));
  if (bad.length) throw new Error(`Bad CSP hash: ${bad[0]}`);
  const inline = scriptHashes.length ? [...new Set(scriptHashes)].sort().map((h) => `'${h}'`) : ["'unsafe-inline'"];
  return [
    "default-src 'self'",
    `script-src 'self' ${inline.join(" ")}`,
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
];

/**
 * Headers that only mean something on an HTML page. The CSP alone is about 2 KB, so files (JS, CSS, images, video)
 * don't carry it: it would add that much to every one of the ~20 responses of a first visit.
 * `csp: false` leaves the CSP out (next dev, which needs eval and a websocket).
 */
export function pageHeaders(opts: { csp: false } | { csp: true; scriptHashes: string[] }): Header[] {
  const out: Header[] = [
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ];
  if (opts.csp) out.unshift({ key: "Content-Security-Policy", value: pageCsp(opts.scriptHashes) });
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
