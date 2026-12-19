// Fails if the security or cache headers regress. Checks a running site, or starts `next start` on the current build.
//   npm run build && npm run test:headers               (local production build)
//   npm run test:headers -- https://portfolio-n-lilac.vercel.app   (live, a few GETs)
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const QA = { "x-pf-qa": "1" };
const failures = [];
const passes = [];
const warnings = [];
const warn = (ok, what, detail = "") => (ok ? passes : warnings).push(detail ? `${what}: ${detail}` : what);
const check = (ok, what, detail = "") => (ok ? passes : failures).push(detail ? `${what}: ${detail}` : what);

/**
 * Every project's live site origin (src/data/site.ts) plus FRAME_REDIRECT_ORIGINS (src/lib/security-headers.ts):
 * the same lists the CSP's frame-src is built from. Each must be an exact https origin.
 */
function expectedFrameOrigins() {
  const site = fs.readFileSync(path.join(root, "src/data/site.ts"), "utf8");
  const sec = fs.readFileSync(path.join(root, "src/lib/security-headers.ts"), "utf8");
  const hops = /FRAME_REDIRECT_ORIGINS\s*=\s*\[([^\]]*)\]/.exec(sec)?.[1] ?? "";
  const urls = [...site.matchAll(/liveUrl:\s*"([^"]+)"/g), ...hops.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const origins = [...new Set(urls.map((u) => new URL(u).origin))].sort();
  for (const o of origins) check(/^https:\/\/[a-z0-9.-]+$/.test(o), `frame origin ${o} is an exact https origin`);
  return origins;
}

function parseCsp(value) {
  const d = new Map();
  for (const part of value.split(";")) {
    const [name, ...vals] = part.trim().split(/\s+/);
    if (name) d.set(name.toLowerCase(), vals);
  }
  return d;
}

async function get(base, p) {
  const r = await fetch(new URL(p, base), { headers: QA, redirect: "manual" });
  return { status: r.status, headers: r.headers, body: await r.text() };
}

function checkPage(label, res, frameOrigins) {
  const h = res.headers;
  const csp = h.get("content-security-policy");
  check(!!csp, `${label} has a CSP`);
  const d = parseCsp(csp || "");
  const script = d.get("script-src") || [];
  check(script.includes("'self'") && !(d.get("script-src-elem") || d.get("script-src-attr")), `${label} script-src 'self' (no -elem/-attr overrides)`);
  for (const bad of ["'unsafe-eval'", "'wasm-unsafe-eval'", "*", "data:", "blob:", "http:", "https:"])
    check(!script.includes(bad), `${label} script-src has no ${bad}`, script.includes(bad) ? script.join(" ").slice(0, 120) : "");
  // exactly 'self' 'unsafe-inline' (see src/lib/security-headers.ts): no other script origin can sneak in
  check(script.join(" ") === "'self' 'unsafe-inline'", `${label} script-src is exactly 'self' 'unsafe-inline'`, script.join(" "));
  const eq = (k, want) => {
    const got = (d.get(k) || []).join(" ");
    check(got === want, `${label} ${k} ${want}`, got === want ? "" : `got "${got}"`);
  };
  eq("default-src", "'self'");
  eq("frame-ancestors", "'none'");
  eq("object-src", "'none'");
  eq("base-uri", "'self'");
  eq("form-action", "'self'");
  eq("connect-src", "'self'");
  eq("frame-src", frameOrigins.join(" "));
  check(d.has("upgrade-insecure-requests"), `${label} upgrade-insecure-requests`);
  const hv = (k) => h.get(k) || "";
  check(hv("x-frame-options").toUpperCase() === "DENY", `${label} X-Frame-Options DENY`, hv("x-frame-options"));
  check(hv("x-content-type-options").toLowerCase() === "nosniff", `${label} nosniff`);
  check(hv("referrer-policy") === "strict-origin-when-cross-origin", `${label} Referrer-Policy`, hv("referrer-policy"));
  check(hv("cross-origin-resource-policy") === "same-origin", `${label} CORP same-origin`, hv("cross-origin-resource-policy"));
  for (const f of ["camera", "microphone", "geolocation", "payment", "usb"])
    check(new RegExp(`(^|,\\s*)${f}=\\(\\)`).test(hv("permissions-policy")), `${label} Permissions-Policy ${f}=()`);
  check(hv("cross-origin-opener-policy") === "same-origin", `${label} COOP same-origin`, hv("cross-origin-opener-policy"));
  const age = Number(/max-age=(\d+)/.exec(hv("strict-transport-security"))?.[1] || 0);
  check(age >= 31536000, `${label} HSTS max-age >= 1 year`, String(age));
  check(!h.has("x-powered-by"), `${label} no X-Powered-By`, hv("x-powered-by"));
}

async function run(base) {
  const frameOrigins = expectedFrameOrigins();
  const home = await get(base, "/");
  check(home.status === 200, "/ answers 200", String(home.status));
  checkPage("/", home, frameOrigins);
  for (const p of ["/no-such-page-pf-qa", "/a/b/c", "/missing-pf-qa.html", "/.env"]) {
    const r = await get(base, p);
    check(r.status === 404, `${p} answers 404`, String(r.status));
    checkPage(`404 page ${p}`, r, frameOrigins);
  }

  const chunk = /<script[^>]+src="(\/_next\/static\/[^"?]+\.js)(?:\?[^"]*)?"/.exec(home.body)?.[1];
  check(!!chunk, "home references a /_next/static script");
  const fileHeaders = (label, r) => {
    check((r.headers.get("x-content-type-options") || "") === "nosniff", `${label} nosniff`);
    check((r.headers.get("x-frame-options") || "").toUpperCase() === "DENY", `${label} X-Frame-Options DENY`);
    check((r.headers.get("cross-origin-resource-policy") || "") === "same-origin", `${label} CORP same-origin`);
    check(!r.headers.has("content-security-policy"), `${label} carries no page CSP (keeps file responses small)`);
    check(!r.headers.has("x-powered-by"), `${label} no X-Powered-By`);
  };
  if (chunk) {
    const r = await get(base, chunk);
    check(/immutable/.test(r.headers.get("cache-control") || ""), "hashed JS is immutable", r.headers.get("cache-control") || "");
    fileHeaders("hashed JS", r);
  }
  const media = /"(\/projects\/[^"]+\.(?:webp|jpg|png|mp4))"/.exec(home.body)?.[1];
  check(!!media, "home references a /projects/ file");
  if (media) {
    const r = await get(base, media);
    const cc = r.headers.get("cache-control") || "";
    const age = Number(/max-age=(\d+)/.exec(cc)?.[1] || 0);
    check(r.status === 200 && age >= 86400, `${media} cached for at least a day`, `${r.status} ${cc}`);
    fileHeaders(media, r);
  }
  {
    const r = await get(base, "/icon.jpg");
    const cc = r.headers.get("cache-control") || "";
    const age = Number(/max-age=(\d+)/.exec(cc)?.[1] || 0);
    check(r.status === 200 && age >= 86400, "/icon.jpg cached for at least a day", `${r.status} ${cc}`);
    fileHeaders("/icon.jpg", r);
  }
  // a real image (a video URL gives 400 whatever the setting). next start answers 400 on its own, a hard check.
  // On Vercel the platform's image optimizer answers /_next/image before vercel.json and ignores images.unoptimized:
  // that is a Vercel project setting, not something this repo controls, so on a deployed site these only WARN.
  const remote = !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/.test(base);
  const imagePaths = ["/icon.jpg", "/projects/thumbs/crimefloor-landing.webp"].map((src) => `/_next/image?url=${encodeURIComponent(src)}&w=640&q=75`);
  for (const p of [...imagePaths, "/_next/image/x"]) {
    const img = await get(base, p);
    const transformed = img.status === 200 && /^image\//.test(img.headers.get("content-type") || "");
    (remote ? warn : check)(!transformed, `${p} does not transform`, `${img.status} ${img.headers.get("content-type")}`);
    if (remote) warn(img.status === 404, `${p} answers 404 on the deployed site (Vercel image optimizer setting)`, String(img.status));
  }
  for (const p of ["/robots.txt", "/sitemap.xml"]) {
    const r = await get(base, p);
    check(r.status === 200, `${p} answers 200`, String(r.status));
  }
  for (const p of ["/.git/config"]) {
    const r = await get(base, p);
    check(r.status === 404, `${p} is 404`, String(r.status));
  }
}

async function startLocal() {
  if (!fs.existsSync(path.join(root, ".next", "BUILD_ID"))) throw new Error("No build: run `npm run build` first");
  const port = 30000 + Math.floor(Math.random() * 20000);
  const bin = path.join(root, "node_modules", ".bin", "next");
  const child = spawn(bin, ["start", "-p", String(port), "-H", "127.0.0.1"], { stdio: "ignore" });
  const base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(base, { headers: QA });
      return { base, child };
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  child.kill();
  throw new Error("next start did not answer");
}

const arg = process.argv[2];
let server;
try {
  const base = arg || (server = await startLocal()).base;
  console.log(`Checking ${base}`);
  await run(base);
} finally {
  server?.child.kill();
}
for (const p of passes) console.log(`  ok   ${p}`);
for (const w of warnings) console.log(`  WARN ${w}`);
for (const f of failures) console.log(`  FAIL ${f}`);
console.log(`${passes.length} passed, ${warnings.length} warnings, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
