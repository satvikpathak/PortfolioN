import fs from "node:fs";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants";
import { BASE_HEADERS, PAGE_SOURCE, PUBLIC_MEDIA_CACHE, pageHeaders } from "./src/lib/security-headers";

/**
 * Script hashes for the CSP. scripts/build.mjs sets PF_CSP_HASHES (the file it wrote after pass 1) for pass 2 only,
 * and the file must name this build's id, so a stale file is never read back.
 */
function scriptHashes(): string[] {
  const file = process.env.PF_CSP_HASHES;
  const id = process.env.PF_BUILD_ID;
  if (!file || !id || !fs.existsSync(file)) return [];
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as { buildId: string; hashes: string[] };
  return data.buildId === id ? data.hashes : [];
}

export default function config(phase: string): NextConfig {
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
  // On Vercel only scripts/build.mjs may build: a bare `next build` would ship script-src 'unsafe-inline'.
  if (phase === PHASE_PRODUCTION_BUILD && process.env.VERCEL && !process.env.PF_BUILD_ID) {
    throw new Error("Build with `npm run build` (scripts/build.mjs) so the CSP gets its script hashes.");
  }
  return {
    poweredByHeader: false,
    // The page renders plain <img>; without next/image the optimizer endpoint is only an amplifier.
    images: { unoptimized: true },
    // The same id in both passes of scripts/build.mjs, so the prerendered HTML (and its script hashes) is identical.
    generateBuildId: async () => process.env.PF_BUILD_ID ?? null,
    async headers() {
      const media = [{ key: "Cache-Control", value: PUBLIC_MEDIA_CACHE }];
      return [
        { source: "/:path*", headers: BASE_HEADERS },
        {
          source: PAGE_SOURCE,
          headers: dev ? pageHeaders({ csp: false }) : pageHeaders({ csp: true, scriptHashes: scriptHashes() }),
        },
        { source: "/projects/:path*", headers: media },
        { source: "/:file(intro-still.*\\.webp)", headers: media },
        { source: "/:file(.*\\.pdf)", headers: media },
      ];
    },
  };
}
