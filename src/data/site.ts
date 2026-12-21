/** Everything the page says lives here, so copy changes never touch layout code. */

export const person = {
  name: "Satvik Pathak",
  role: "SDE/FDE",
  email: "satvikpathak007@gmail.com",
  resume: "/resume.pdf",
};


/** Three short facts above the headline. */
export const heroMeta = [
  { k: "Now", v: "SDE/FDE at a stealth startup, since Sep 2026" },
  { k: "Flagship", v: "Crimefloor, a live detective game" },
  { k: "Focus", v: "Agents, games and the products around them" },
];

/** Under the contact heading. */
export const contactLine = "New product, an agent that has to work in production, or a game idea: send it over.";

/**
 * The lanyard badge. `image` is any square picture (swap it for a photo later); the card face is drawn from it.
 * `ring`: "orange" keeps the picture's colours, "silver" desaturates it to match the page.
 */
export const badge: { image: string; ring: "orange" | "silver"; tagline: string; back: string; backCaption: string; backAlt: string } = {
  image: "/icon.jpg",
  ring: "silver",
  /** The small line at the bottom right of the front. */
  tagline: "Full-stack AI engineer",
  /** The back of the card: a photo (712 x 800, drawn at its own size under a plain band that holds the clip). */
  back: "/badge-back.webp",
  backCaption: "Satvik Pathak · SDE/FDE",
  backAlt: "The back of the badge: a photo of Satvik Pathak",
};


export const about =
  "I build full products end to end, from the interface people touch to the models and agents running underneath.";

export const stack = ["Next.js", "FastAPI", "PyTorch", "three.js", "Postgres", "Claude API"];

export const socials = [
  { label: "GitHub", href: "https://github.com/satvikpathak" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/satvik-pathak-601833331/" },
  { label: "X", href: "https://x.com/satvikpathak007" },
  { label: "LeetCode", href: "https://leetcode.com/u/satvikpathak007/" },
];

/**
 * Crimefloor's real reach, shown after "Flagship" exactly as written. Set to null to hide it.
 * Source: Satvik's launch numbers (launch posts on LinkedIn, X, Instagram, Reddit, Product Hunt).
 */
export const crimefloorStat: string | null = "~10K impressions · 3,500+ page views";

export interface Project {
  title: string;
  kind: string;
  summary: string;
  tags: string[];
  liveUrl?: string;
  codeUrl?: string;
  image: string;
  /** Small WebP of the image for phone rows and the hover preview. */
  thumb: string;
  /** Short muted loop shown in the floating preview. */
  video?: string;
  /** Full walkthrough with controls, opened in a dialog. */
  walkthrough?: string;
  /** The live site can be shown in a frame (false: it refuses to be framed here, so the preview plays the walkthrough). */
  frame?: boolean;
  /** Frameable only when this site is served from this origin (the live site lists just that as a frame ancestor). */
  frameFrom?: string;
  /** The live site starts at a sign-in, which works best in its own tab. */
  signIn?: boolean;
  flagship?: boolean;
  year: string;
}

export const projects: Project[] = [
  {
    title: "Crimefloor",
    kind: "Live game",
    summary:
      "Murder mysteries, heists and cons solved on a noir 3D evidence floor: read statements, receipts and texts, pin what matters, name the culprit.",
    tags: ["Next.js 16", "three.js WebGPU", "PostgreSQL", "Drizzle", "Better Auth", "Stripe"],
    liveUrl: "https://crimefloor.com/",
    image: "/projects/crimefloor-landing.jpg",
    thumb: "/projects/thumbs/crimefloor-landing.webp",
    video: "/projects/crimefloor-entry.mp4",
    walkthrough: "/projects/crimefloor-entry-walkthrough.mp4",
    // Crimefloor allows only this site's production address as a frame ancestor (its landing page; the account and
    // checkout pages are never framed): previews show the walkthrough
    frame: true,
    frameFrom: "https://portfolio-n-lilac.vercel.app",
    flagship: true,
    year: "2026",
  },
  {
    title: "Northstar",
    kind: "AI agents",
    summary:
      "Five tool-using agents scope, research, plan and review a project, backed by two classifiers I trained on 1.1M arXiv papers and 108k dataset cards.",
    tags: ["Next.js", "FastAPI", "Claude API", "PyTorch", "RAG", "Cloudflare Workers"],
    liveUrl: "https://northstar-edge.northstar-app.workers.dev/",
    codeUrl: "https://github.com/satvikpathak/Northstar",
    image: "/projects/northstar-landing.jpg",
    thumb: "/projects/thumbs/northstar-landing.webp",
    video: "/projects/northstar-entry.mp4",
    walkthrough: "/projects/northstar-entry-walkthrough.mp4",
    // Northstar allows only this site's production address as a frame ancestor: previews show the walkthrough
    frame: true,
    frameFrom: "https://portfolio-n-lilac.vercel.app",
    year: "2026",
  },
  {
    title: "Cresco",
    kind: "AI career engine",
    summary: "GenAI career platform: readiness audits, weekly execution sprints and portfolio blueprints.",
    tags: ["Next.js", "TypeScript", "AWS S3"],
    liveUrl: "https://careeros-smoky.vercel.app/",
    image: "/projects/career-landing.jpg",
    thumb: "/projects/thumbs/career-landing.webp",
    frame: true,
    year: "2026",
  },
  {
    title: "Latent Immune System",
    kind: "ML research",
    summary:
      "Finds an insecure-code direction inside Qwen2.5-Coder with multi-layer PCA and subtracts it while the model writes. One dial, seven layers, no fine-tuning.",
    tags: ["PyTorch", "TransformerLens", "Qwen2.5-Coder", "PCA", "Pyodide"],
    liveUrl: "https://satvikpathak.github.io/Latent-Immune-System/",
    codeUrl: "https://github.com/satvikpathak/Latent-Immune-System",
    image: "/projects/latent-immune-system-landing.jpg",
    thumb: "/projects/thumbs/latent-immune-system-landing.webp",
    video: "/projects/latent-immune-system-entry.mp4",
    walkthrough: "/projects/latent-immune-system-entry-walkthrough.mp4",
    frame: true,
    year: "2026",
  },
  {
    title: "Cryptex",
    kind: "Frontend",
    summary: "Crypto dashboard and portfolio manager.",
    tags: ["Next.js", "TypeScript", "Tailwind CSS"],
    // the project's stable production alias (a deployment-hash URL never picks up a redeploy, such as the frame guard)
    liveUrl: "https://cryptex-satvik-pathaks-projects.vercel.app/",
    image: "/projects/cryptex-landing.jpg",
    thumb: "/projects/thumbs/cryptex-landing.webp",
    frame: true,
    year: "2025",
  },
  {
    title: "eCom dashboard",
    kind: "Full stack",
    summary: "E-commerce admin dashboard with realtime updates over Pusher and SWR data fetching.",
    tags: ["Next.js", "TypeScript", "Pusher", "SWR"],
    liveUrl: "https://dashboard-ecom-uhuu.vercel.app/login",
    image: "/projects/dashboard-landing.jpg",
    thumb: "/projects/thumbs/dashboard-landing.webp",
    frame: true,
    signIn: true,
    year: "2025",
  },
  {
    title: "Hackathon Club",
    kind: "Full stack",
    summary: "Talent sharing and hackathon finder for a student club.",
    tags: ["React", "Node.js", "MongoDB", "Tailwind CSS"],
    liveUrl: "https://hackathon-club-frontend.vercel.app/",
    image: "/projects/hack-landing.jpg",
    thumb: "/projects/thumbs/hack-landing.webp",
    frame: true,
    year: "2024",
  },
  {
    title: "Email Assistant",
    kind: "AI tool",
    summary: "Gmail helper with smart replies and inbox organisation.",
    tags: ["Next.js", "TypeScript", "Gemini AI", "Gmail API"],
    liveUrl: "https://email-assistant-roan.vercel.app/",
    image: "/projects/email-landing.jpg",
    thumb: "/projects/thumbs/email-landing.webp",
    frame: true,
    signIn: true,
    year: "2025",
  },
];

/** `detail`: an optional second line under the role (the stealth role stays as it is, unnamed and undescribed). */
export const experience: { title: string; role: string; period: string; detail?: string }[] = [
  { title: "Stealth startup", role: "SDE/FDE (full-time)", period: "Sep 2026 – present" },
  { title: "DRDO", role: "Full-stack intern", period: "2025", detail: "Built an internal compliance app used by a team of 75." },
];

export const certificates = [
  { title: "DRDO internship", issuer: "Defence Research & Development Organisation", href: "/drdo.pdf", year: "2025" },
  { title: "Full stack web development", issuer: "Udemy", href: "/udemy.pdf", year: "2024" },
];

/**
 * The page as one story, in five chapters. Every line here is a fact already stated elsewhere on the page (the
 * project summaries, the roles, Crimefloor's launch numbers); nothing is estimated or invented. Copy changes go here,
 * never in the layout code.
 */
export const NARRATIVE = {
  /** The hero headline, one entry per line (each line is built and revealed on its own); the same four lines on phones. */
  hero: {
    headline: ["Satvik Pathak,", "full-stack AI", "engineer.", "SDE/FDE."],
    headlinePhone: ["Satvik Pathak,", "full-stack AI", "engineer.", "SDE/FDE."],
  },
  /** The thin row of words across the middle of the intro, the name in the middle. */
  intro: { words: ["Full-stack", "AI engineer", "Satvik Pathak", "GenAI", "Agents"] },
  chapters: [
    { n: "00", key: "spark", name: "Spark" },
    { n: "01", key: "idea", name: "Idea" },
    { n: "02", key: "build", name: "Build" },
    { n: "03", key: "ship", name: "Ship" },
    { n: "04", key: "next", name: "Next" },
  ],
  /**
   * Chapter 01, in the hero: the real numbers, counted in once the hero is built. Crimefloor's come from its launch
   * logs (the same figures as crimefloorStat); Northstar's are its five agents and the two networks its README
   * describes as trained from scratch.
   */
  idea: {
    label: "In numbers",
    facts: [
      {
        project: "Crimefloor",
        items: [
          { to: 10, suffix: "K+", label: "impressions" },
          { to: 3500, suffix: "+", label: "page views" },
        ],
      },
      {
        project: "Northstar",
        items: [
          { to: 5, suffix: "", label: "AI agents" },
          { to: 2, suffix: "", label: "neural networks trained from scratch" },
        ],
      },
    ],
  },
  /** Chapter 02: the title, the note, and three beats per headline project (a real number where one exists). */
  build: {
    title: "Selected work",
    note: `${projects.length} projects, flagship first`,
    index: `Every project (${projects.length})`,
    beats: {
      Crimefloor: {
        problem: "Murder mysteries, heists and cons, solved from the evidence itself.",
        built: "A noir 3D evidence floor: read statements, receipts and texts, pin what matters, name the culprit.",
        result: crimefloorStat ?? "A live detective game",
      },
      Northstar: {
        problem: "Scoping, researching, planning and reviewing a project.",
        built: "Five tool-using agents that do it together, backed by two classifiers I trained.",
        result: "Trained on 1.1M arXiv papers and 108k dataset cards",
      },
      Cresco: {
        problem: "Getting career-ready, week by week.",
        built: "A GenAI career platform: readiness audits, weekly execution sprints and portfolio blueprints.",
        result: "Live on the web",
      },
      "Latent Immune System": {
        problem: "A code model that writes insecure code.",
        built: "Finds an insecure-code direction inside Qwen2.5-Coder with multi-layer PCA and subtracts it while the model writes.",
        result: "One dial, seven layers, no fine-tuning",
      },
    } as Record<string, { problem: string; built: string; result: string }>,
  },
  /** Chapter 03: a line drawn from the first role to the current one (oldest first). */
  ship: {
    title: "Where it shipped",
    note: "From an internship to full time",
    roles: [...experience].reverse(),
  },
  /** Chapter 04. */
  next: { title: "Write to me.", wordmark: person.name },
};

/** The hero headline and the intro words, as the components read them (the copy lives in NARRATIVE). */
export const headline = NARRATIVE.hero.headline;
export const headlinePhone = NARRATIVE.hero.headlinePhone;
export const introWords = NARRATIVE.intro.words;
