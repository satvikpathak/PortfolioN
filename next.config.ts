import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { BASE_HEADERS, PAGE_SOURCE, PUBLIC_MEDIA_CACHE, pageHeaders } from "./src/lib/security-headers";

export default function config(phase: string): NextConfig {
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    poweredByHeader: false,
    // The page renders plain <img>; without next/image the optimizer endpoint is only an amplifier.
    images: { unoptimized: true },
    async headers() {
      const media = [{ key: "Cache-Control", value: PUBLIC_MEDIA_CACHE }];
      return [
        { source: "/:path*", headers: BASE_HEADERS },
        { source: PAGE_SOURCE, headers: pageHeaders({ csp: !dev }) },
        { source: "/projects/:path*", headers: media },
        { source: "/:file(intro-still.*\\.webp)", headers: media },
        // the badge photo: on the first screen, fetched early, and the same day-long cache as the other public media
        { source: "/icon.jpg", headers: media },
        { source: "/:file(.*\\.pdf)", headers: media },
      ];
    },
  };
}
