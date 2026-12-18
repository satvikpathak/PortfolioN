import crypto from "node:crypto";

/** sha256 of each inline script body (no src attribute), as the browser hashes it: the raw text between the tags. */
export function inlineScriptHashes(html) {
  const out = new Set();
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/(?:^|\s)src\s*=/i.test(m[1])) continue;
    out.add("sha256-" + crypto.createHash("sha256").update(m[2], "utf8").digest("base64"));
  }
  return out;
}
