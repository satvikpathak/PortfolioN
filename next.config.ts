import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { BASE_HEADERS, PAGE_SOURCE, PUBLIC_MEDIA_CACHE, pageHeaders } from "./src/lib/security-headers";

/** Written by scripts/build.mjs after its first pass; used only by the second pass of the same build. */
const HASH_FILE = path.join(process.cwd(), "csp-hashes.json");

function scriptHashes(): string[] {
  const id = process.env.PF_BUILD_ID;
  if (!id || !fs.existsSync(HASH_FILE)) return [];
  const file = JSON.parse(fs.readFileSync(HASH_FILE, "utf8")) as { buildId: string; hashes: string[] };
  return file.buildId === id ? file.hashes : [];
}

export default function config(phase: string): NextConfig {
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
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
