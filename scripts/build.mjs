// Production build with a hash-based CSP for the prerendered pages (see src/lib/security-headers.ts).
// Pass 1 builds and hashes every inline <script> in the prerendered HTML; pass 2 builds again with the same build id,
// so next.config.ts puts exactly those hashes in the CSP header. Fails if pass 2's HTML has a script the CSP misses.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { inlineScriptHashes } from "./csp-hashes.mjs";

const root = process.cwd();
const HASH_FILE = path.join(root, "csp-hashes.json");
const SERVER = path.join(root, ".next", "server");
const next = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "next.cmd" : "next");

function htmlFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? htmlFiles(p) : e.name.endsWith(".html") ? [p] : [];
  });
}

function collect() {
  const files = htmlFiles(path.join(SERVER, "app")).concat(htmlFiles(path.join(SERVER, "pages")));
  if (!files.length) throw new Error("No prerendered HTML found in .next/server");
  const all = new Set();
  for (const f of files) for (const h of inlineScriptHashes(fs.readFileSync(f, "utf8"))) all.add(h);
  return { files: files.length, hashes: [...all].sort() };
}

function build(env) {
  const r = spawnSync(next, ["build"], { stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const buildId = process.env.PF_BUILD_ID || crypto.randomBytes(12).toString("base64url");
// an empty list first, so pass 1 never reads a previous build's hashes
fs.writeFileSync(HASH_FILE, JSON.stringify({ buildId: "", hashes: [] }) + "\n");
console.log(`\n[csp] pass 1 (build id ${buildId})`);
build({ PF_BUILD_ID: buildId });
const first = collect();
fs.writeFileSync(HASH_FILE, JSON.stringify({ buildId, hashes: first.hashes }, null, 2) + "\n");
console.log(`[csp] ${first.hashes.length} inline script hashes from ${first.files} pages; pass 2`);
build({ PF_BUILD_ID: buildId });
const second = collect();
const missing = second.hashes.filter((h) => !first.hashes.includes(h));
if (missing.length) {
  console.error(`[csp] FAILED: ${missing.length} inline script(s) in the final HTML are not in the CSP (non-deterministic build?)`);
  process.exit(1);
}
console.log(`[csp] OK: all ${second.hashes.length} inline scripts are allowed by hash`);
