"use client";

import { HiExternalLink, HiCode } from "react-icons/hi";
import Image from "next/image";
import { useEffect, useRef, useSyncExternalStore } from "react";

interface Project {
  title: string;
  description: string;
  tags: string[];
  liveUrl?: string;
  codeUrl?: string;
  image?: string;
  /** Short muted loop shown instead of the image (image is its poster). */
  video?: string;
}

const projects: Project[] = [
  {
    title: "Crimefloor",
    description:
      "Weekly murder mysteries you solve on a 3D evidence floor: explore suspects and locations as clusters of evidence cards, read statements, receipts and texts, pin what matters and make one accusation.",
    tags: ["Next.js 16", "three.js WebGPU", "PostgreSQL", "Drizzle", "Better Auth", "Stripe"],
    liveUrl: "https://crimefloor.com/",
    image: "/projects/crimefloor.png",
    video: "/projects/crimefloor.mp4",
  },
  {
    title: "Northstar",
    description:
      "Autonomous AI project mentor: five tool-using agents refine scope, find datasets and papers, plan milestones and review progress, backed by two neural classifiers I trained (1.1M arXiv papers, 108k dataset cards), RAG and a hybrid reranker.",
    tags: ["Next.js", "FastAPI", "Claude API", "PyTorch", "RAG", "Cloudflare Workers"],
    liveUrl: "https://northstar-edge.northstar-app.workers.dev/",
    codeUrl: "https://github.com/satvikpathak/Northstar",
    image: "/projects/northstar.png",
    video: "/projects/northstar.mp4",
  },
  {
    title: "Latent Immune System",
    description:
      "Representation engineering for safer code LLMs: finds an \"insecure code\" direction in Qwen2.5-Coder-1.5B's residual stream with multi-layer PCA and subtracts it while the model writes code. No fine-tuning, one dial across seven layers, and an interactive explainer with an in-browser detector.",
    tags: ["PyTorch", "TransformerLens", "Qwen2.5-Coder", "PCA", "Pyodide"],
    liveUrl: "https://satvikpathak.github.io/Latent-Immune-System/",
    codeUrl: "https://github.com/satvikpathak/Latent-Immune-System",
    image: "/projects/latent-immune-system.png",
    video: "/projects/latent-immune-system.mp4",
  },
  {
    title: "Cresco",
    description:
      "Full-stack GenAI career platform using AWS S3 for storage, built as a full-stack GenAI application.",
    tags: ["Next.js", "TypeScript", "AWS S3", "Full-stack"],
    liveUrl: "https://careeros-smoky.vercel.app/",
    image: "/projects/career.png",
  },
  {
    title: "Cryptex (Frontend)",
    description:
      "Frontend for Cryptex — a crypto dashboard and portfolio manager (frontend).",
    tags: ["Next.js", "TypeScript", "Tailwind CSS"],
    liveUrl: "https://cryptex-qcef09hxg-satvik-pathaks-projects.vercel.app/",
    image: "/projects/cryptex.png",
  },
  {
    title: "eCom dashboard (Full stack)",
    description:
      "AI-driven career guidance platform that analyzes skills, suggests learning paths, and provides personalized career recommendations.",
    tags: ["Next.js", "TypeScript", "Pusher", "SWR"],
    liveUrl: "https://dashboard-ecom-uhuu.vercel.app/login",
    image: "/projects/dashboard.png",
  },
  {
    title: "Hackathon Club Website",
    description:
      "A fully functioning talent sharing and hackathon locating website at your disposal.",
    tags: ["React", "Node.js", "MongoDB", "Tailwind CSS"],
    liveUrl: "https://hackathon-club-frontend.vercel.app/",
    image: "/projects/hack.png",
  },
  {
    title: "Email Assistant",
    description:
      "AI-powered Gmail helper that provides intelligent email management, smart replies, and inbox organization.",
    tags: ["Next.js", "TypeScript", "Gemini AI", "Gmail API", "Tailwind CSS"],
    liveUrl: "https://email-assistant-roan.vercel.app/",
    image: "/projects/email.png",
  },
];

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION).matches;
}

/** Plays a muted loop only while the card is on screen; shows the still image under reduced motion. */
function ProjectVideo({ src, poster, title }: { src: string; poster?: string; title: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduced = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
  useEffect(() => {
    const video = ref.current;
    if (!video || reduced) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.25 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [reduced]);
  if (reduced && poster) {
    return <Image src={poster} alt={`${title} screenshot`} fill className="object-cover object-top" />;
  }
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="none"
      aria-label={`${title} preview`}
      className="absolute inset-0 h-full w-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
    />
  );
}

export default function ProjectsSection() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {projects.map((project) => (
          <div
            key={project.title}
            className="glass rounded-2xl overflow-hidden group
                       hover:shadow-xl hover:shadow-[var(--primary)]/10
                       transition-all duration-500 flex flex-col"
          >
            <div
              className="h-1 w-full"
              style={{ background: "linear-gradient(90deg, var(--foreground), var(--accent))" }}
            />

            {/* Project screenshot or placeholder */}
            {project.video ? (
              <div className="relative w-full h-44 overflow-hidden">
                <ProjectVideo src={project.video} poster={project.image} title={project.title} />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: "linear-gradient(to bottom, transparent 60%, var(--card))" }}
                />
              </div>
            ) : project.image ? (
              <div className="relative w-full h-44 overflow-hidden">
                <Image
                  src={project.image}
                  alt={`${project.title} screenshot`}
                  fill
                  className="object-cover object-top group-hover:scale-105 transition-transform duration-700"
                />
                <div
                  className="absolute inset-0"
                  style={{ background: "linear-gradient(to bottom, transparent 60%, var(--card))" }}
                />
              </div>
            ) : (
              <div
                className="w-full h-44 flex items-center justify-center"
                style={{ background: "var(--card)", borderBottom: "1px solid var(--card-border)" }}
              >
                <span className="text-xs font-mono tracking-wider uppercase" style={{ color: "var(--foreground)", opacity: 0.4 }}>
                  Currently Under Development
                </span>
              </div>
            )}

            <div className="p-5 sm:p-6 flex flex-col flex-1">
              <h3 className="text-base sm:text-lg font-bold mb-2 group-hover:opacity-80 transition-opacity" style={{ color: "var(--foreground)" }}>
                {project.title}
              </h3>
              <p className="text-xs sm:text-sm leading-relaxed mb-4 flex-1" style={{ color: "var(--foreground)", opacity: 0.6 }}>
                {project.description}
              </p>

              <div className="flex flex-wrap gap-1.5 mb-4">
                {project.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[10px] sm:text-xs font-mono px-2 py-0.5 rounded-full"
                    style={{
                      background: "var(--card)",
                      border: "1px solid var(--card-border)",
                      color: "var(--foreground)",
                      opacity: 0.7,
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <div className="flex gap-3">
                {project.liveUrl && (
                  <a
                    href={project.liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg
                               transition-all duration-300 hover:scale-105"
                    style={{ background: "var(--foreground)", color: "var(--background)" }}
                  >
                    <HiExternalLink className="w-3.5 h-3.5" /> Live Demo
                  </a>
                )}
                {project.codeUrl && (
                  <a
                    href={project.codeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg
                               border transition-all duration-300 hover:scale-105"
                    style={{ borderColor: "var(--card-border)", color: "var(--foreground)" }}
                  >
                    <HiCode className="w-3.5 h-3.5" /> Source
                  </a>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
