import IntroGate from "@/components/IntroGate";
import Cursor from "@/components/Cursor";
import WorkList from "@/components/WorkList";
import Badge from "@/components/Badge";
import Swarm from "@/components/Swarm";
import DecryptedText from "@/components/rb/DecryptedText";
import Magnet from "@/components/rb/Magnet";
import Noise from "@/components/rb/Noise";
import ThemeToggle from "@/components/ThemeToggle";
import { LazyReveal, LazySplit } from "@/components/Lazy";
import TextPressure from "@/components/rb/TextPressure";
import BuildShowcase from "@/components/BuildShowcase";
import Chapters from "@/components/Chapters";
import SmoothScroll from "@/components/SmoothScroll";
import ShipLine from "@/components/ShipLine";
import SilverMark from "@/components/SilverMark";
import HeroFacts from "@/components/HeroFacts";
import { NARRATIVE, about, certificates, contactLine, headline, headlinePhone, heroMeta, person, socials, stack } from "@/data/site";

/** A chapter's number and name, over its title: "02 ── Build". */
function Kicker({ n }: { n: number }) {
  const c = NARRATIVE.chapters[n];
  return (
    <p className="chap">
      <span className="chap-n">{c.n}</span>
      <i aria-hidden="true" />
      <span>{c.name}</span>
    </p>
  );
}

/** Section opener: the chapter, the title rising in letter by letter, and a note on the right. */
function SectionHead({ title, note, build, chapter }: { title: string; note?: string; build?: string; chapter?: number }) {
  return (
    <div className="sec" data-build={build}>
      {chapter !== undefined && <Kicker n={chapter} />}
      <LazySplit
        tag="h2"
        text={title}
        className="sec-h cap"
        textAlign="left"
        splitType="chars"
        delay={22}
        duration={0.9}
        ease="expo.out"
        from={{ yPercent: 110 }}
        to={{ yPercent: 0 }}
        rootMargin="-60px"
      />
      {note ? (
        <DecryptedText text={note} parentClassName="sec-note" animateOn="view" sequential speed={36} />
      ) : (
        <span />
      )}
    </div>
  );
}

const navLinks = [
  { href: "#work", n: NARRATIVE.chapters[2].n, label: "Work" },
  { href: "#experience", n: NARRATIVE.chapters[3].n, label: "Experience" },
  { href: "#contact", n: NARRATIVE.chapters[4].n, label: "Contact" },
];

export default function HomePage() {
  return (
    <>
      <IntroGate />
      <Cursor />
      <Swarm />
      <Chapters />
      <SmoothScroll />
      <Noise fixed opacity={0.025} size={1} fps={0} dust={0} scratches={0} flicker={0} scanlines={0} zIndex={70} />
      <div id="main" suppressHydrationWarning>
        <nav className="nav" aria-label="Sections">
          <a href="#top" className="me">
            SP<span className="me-full"> / {person.name}</span>
          </a>
          <ul className="nav-l">
            {navLinks.map((l) => (
              <li key={l.href}>
                <a href={l.href}>
                  <i aria-hidden="true">{l.n}</i>
                  <DecryptedText text={l.label} animateOn="hover" sequential speed={28} />
                </a>
              </li>
            ))}
          </ul>
          <div className="nav-r">
            <ThemeToggle />
            <Magnet padding={40} magnetStrength={3} wrapperClassName="nav-mail">
              <a href={`mailto:${person.email}`} className="pill">
                Email me
              </a>
            </Magnet>
          </div>
        </nav>

        <header className="hero" id="top" data-build-section data-chapter="1">
          {/* one composed screen: the headline, sized to fit both the width and the height, then the numbers, the facts and a scroll cue */}
          <h1 id="hero-h" className="cap" tabIndex={-1} aria-label={headline.join(" ")}>
            {headline.map((line, i) => (
              <span className="ln ln-d" key={line} aria-hidden="true" data-build={`Line ${i + 1}`}>
                <span>{line}</span>
              </span>
            ))}
            {headlinePhone.map((line, i) => (
              <span className="ln ln-m" key={line} aria-hidden="true" data-build={`Line ${i + 1}`}>
                <span>{line}</span>
              </span>
            ))}
          </h1>
          {/* the ID card hangs from the top of the screen in the right column */}
          <div className="hero-badge" data-build="Badge" data-build-kind="media">
            <Badge />
          </div>
          <div className="hero-foot">
            <dl className="hero-meta">
              {heroMeta.map((m) => (
                <div key={m.k} data-build={m.k}>
                  <dt>{m.k}</dt>
                  <dd>{m.v}</dd>
                </div>
              ))}
            </dl>
            <a className="hero-cue" href="#work" data-build="Scroll cue">
              <span>Scroll to the work</span>
              <i aria-hidden="true" />
            </a>
          </div>
          {/* the real numbers, counted in when the hero is built (last in the source so the swarm builds it last) */}
          <HeroFacts />
        </header>

        <section className="about" aria-label="About" data-build-section>
          <div className="about-copy" data-build="About">
            <p className="label">About</p>
            <LazyReveal as="p" containerClassName="about-text" baseOpacity={0.12} enableBlur={false} baseRotation={0}>
              {about}
            </LazyReveal>
          </div>
          <p className="stack" data-build="Stack">
            Day to day: {stack.slice(0, -1).join(", ")} and {stack[stack.length - 1]}.
          </p>
        </section>

        <section id="work" aria-label="Selected work" data-build-section data-chapter="2">
          <SectionHead build="Work" title={NARRATIVE.build.title} note={NARRATIVE.build.note} chapter={2} />
          <BuildShowcase />
          <p className="bs-index">{NARRATIVE.build.index}</p>
          <WorkList />
        </section>

        <section id="experience" aria-label="Experience" data-build-section data-chapter="3">
          <SectionHead build="Experience" title={NARRATIVE.ship.title} note={NARRATIVE.ship.note} chapter={3} />
          <ShipLine />
        </section>

        <section aria-label="Certificates" data-build-section>
          <SectionHead build="Certificates" title="Certificates" />
          <ol className="list">
            {certificates.map((c) => (
              <li key={c.title} className="row plain" data-hot data-build={c.title}>
                <h3 className="cap">
                  <a href={c.href} target="_blank" rel="noopener noreferrer" className="row-link">
                    {c.title}
                  </a>
                </h3>
                <span className="row-kind">{c.issuer}</span>
                <span className="row-year">{c.year}</span>
              </li>
            ))}
          </ol>
        </section>

        <footer id="contact" className="foot" data-build-section data-chapter="4">
          <div className="foot-main">
            <Kicker n={4} />
            <div className="press" data-build="Write to me">
              <TextPressure text={NARRATIVE.next.title} fontFamily="var(--font-display)" fontUrl="" textColor="var(--ink)" minFontSize={44} flex={false} italic={false} minWeight={720} radius={0.35} />
            </div>
            <p className="foot-line" data-build="Contact line">{contactLine}</p>
            <div className="foot-acts" data-build="Email and resume">
              <Magnet padding={60} magnetStrength={4}>
                <a className="pill pill-big" href={`mailto:${person.email}`}>
                  {person.email}
                </a>
              </Magnet>
              <Magnet padding={50} magnetStrength={4}>
                <a className="pill" href={person.resume} target="_blank" rel="noopener noreferrer">
                  Resume
                </a>
              </Magnet>
            </div>
          </div>
          <div className="foot-mark" data-build="Wordmark">
            <SilverMark text={NARRATIVE.next.wordmark} />
          </div>
          <div className="foot-row" data-build="Links">
            <span>{person.name}</span>
            <span className="links">
              {socials.map((s) => (
                <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer">
                  {s.label}
                </a>
              ))}
            </span>
          </div>
        </footer>
      </div>
      {/* Before hydration: hide the page from screen readers while the intro covers it (JS only, so no-JS readers keep it). */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            'if(document.documentElement.getAttribute("data-intro")==="show"){var m=document.getElementById("main");m.setAttribute("aria-hidden","true");m.inert=true}',
        }}
      />
    </>
  );
}
