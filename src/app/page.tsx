import IntroGate from "@/components/IntroGate";
import Cursor from "@/components/Cursor";
import PixelImage from "@/components/PixelImage";
import WorkList from "@/components/WorkList";
import { about, certificates, experience, headline, person, projects, socials, stack } from "@/data/site";

export default function HomePage() {
  return (
    <>
      <IntroGate />
      <Cursor />
      <div id="main">
        <nav className="nav" aria-label="Sections">
          <a href="#top" className="me">
            SP<span className="me-full"> / {person.name}</span>
          </a>
          <ul className="nav-l">
            <li>
              <a href="#work">
                <i>01</i>Work
              </a>
            </li>
            <li>
              <a href="#experience">
                <i>02</i>Experience
              </a>
            </li>
            <li>
              <a href="#contact">
                <i>03</i>Contact
              </a>
            </li>
          </ul>
          <a href={`mailto:${person.email}`} className="nav-r">
            Email me
          </a>
        </nav>

        <header className="hero" id="top">
          <h1 id="hero-h" className="cap" tabIndex={-1} aria-label={headline.join(" ")}>
            {headline.map((line) => (
              <span className="ln" key={line} aria-hidden="true">
                <span>{line}</span>
              </span>
            ))}
          </h1>
          <figure className="side">
            <PixelImage src="/projects/crimefloor-hero.jpg" alt="Crimefloor evidence floor: case files pinned inside crime-scene tape" />
            <figcaption>
              <span>Flagship</span>
              <span>Crimefloor</span>
            </figcaption>
          </figure>
        </header>

        <section className="about" aria-labelledby="about-h">
          <h2 id="about-h" className="label">
            About
          </h2>
          <p className="cap">{about}</p>
          <p className="stack">
            Day to day: {stack.slice(0, -1).join(", ")} and {stack[stack.length - 1]}.
          </p>
        </section>

        <section id="work" aria-labelledby="work-h">
          <div className="sec">
            <h2 id="work-h">Selected work</h2>
            <span>{projects.length} projects</span>
          </div>
          <WorkList />
        </section>

        <section id="experience" aria-labelledby="exp-h">
          <div className="sec">
            <h2 id="exp-h">Experience</h2>
            <span />
          </div>
          <ol className="list">
            {experience.map((x) => (
              <li key={x.title} className="row plain">
                <div className="row-main">
                  <h3 className="cap">{x.title}</h3>
                </div>
                <div className="row-side">
                  <span className="row-kind">
                    <span className="k1">{x.role}</span>
                  </span>
                  <span className="row-year">{x.period}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="cert-h">
          <div className="sec">
            <h2 id="cert-h">Certificates</h2>
            <span />
          </div>
          <ol className="list">
            {certificates.map((c) => (
              <li key={c.title} className="row" data-hot>
                <div className="row-main">
                  <h3 className="cap">
                    <a href={c.href} target="_blank" rel="noopener noreferrer" className="row-link">
                      {c.title}
                    </a>
                  </h3>
                </div>
                <div className="row-side">
                  <span className="row-kind">
                    <span className="k1">{c.issuer}</span>
                    <span className="k2">View PDF</span>
                  </span>
                  <span className="row-year">{c.year}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <footer id="contact" className="foot">
          <h2 className="cap">Write to me.</h2>
          <a className="mail" href={`mailto:${person.email}`}>
            {person.email}
          </a>
          <div className="foot-row">
            <span>{person.name}</span>
            <span className="links">
              {socials.map((s) => (
                <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer">
                  {s.label}
                </a>
              ))}
              <a href={person.resume} target="_blank" rel="noopener noreferrer">
                Resume
              </a>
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
