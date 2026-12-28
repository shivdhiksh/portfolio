"use client";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight, MapPin } from "lucide-react";
import { experiences, hackathons } from "@/data/experience";
import { certifications } from "@/data/certifications";
import { MaskLines, Rv, SecHead } from "@/components/ui/Reveal";

export default function JourneyChapter() {
  const lineRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: lineRef, offset: ["start 75%", "end 55%"] });
  const grow = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <section className="chapter" id="journey">
      <div className="ghost-num" aria-hidden>04</div>
      <div className="chapter-inner">
        <SecHead num="04" label="Experience" right="Work, certifications & hackathons" />
        <MaskLines className="h-sec" lines={["Where I've", <>worked &amp; <em>learned.</em></>]} />

        <div className="journey-grid" style={{ marginTop: "2.4rem" }}>
          <div>
            <Rv>
              <span className="eyebrow">
                <span className="dot" /> Work experience
              </span>
            </Rv>
            <div className="timeline" ref={lineRef}>
              <div className="timeline-line">
                <motion.i style={{ scaleY: grow }} />
              </div>
              {experiences.map((e) => (
                <div data-assemble="" key={e.id} className="tl-item">
                  <span className="when">{e.period}</span>
                  <h4>{e.title}</h4>
                  <p className="org">
                    {e.organization} · {e.location}
                  </p>
                  <ul className="tl-bullets">
                    {e.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div>
            <Rv>
              <span className="eyebrow">
                <span className="dot" /> Certifications
              </span>
            </Rv>
            <div style={{ marginTop: "1rem" }}>
              {certifications.map((c, i) => (
                <div className="ach cert" key={c.id} data-assemble={i * 40}>
                  <span className="yr">{c.date}</span>
                  <div>
                    <h5>{c.title}</h5>
                    <p>{c.issuer}</p>
                  </div>
                </div>
              ))}
            </div>

            <div data-assemble={80}>
              <div className="panel" style={{ padding: "1.2rem 1.4rem", marginTop: "1.4rem" }}>
                <p className="lead" style={{ fontSize: "1rem" }}>
                  Want the whole story on one page?
                </p>
                <div style={{ display: "flex", gap: "0.7rem", flexWrap: "wrap", marginTop: "0.9rem" }}>
                  <a className="btn-line solid" href="/resume" target="_blank" rel="noopener noreferrer">
                    Open résumé <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section id="hackathons" aria-labelledby="hackathon-title">
          <div className="hackathon-heading">
            <h3 className="eyebrow" id="hackathon-title"><span className="dot" /> Hackathons</h3>
            <a href="https://www.linkedin.com/in/shivdhiksh/recent-activity/all/"
              target="_blank" rel="noopener noreferrer" className="btn-line">
              LinkedIn posts <ArrowUpRight size={14} />
            </a>
          </div>
          <div className="hackathon-grid">
            {hackathons.map((event, i) => (
              <article className="panel hackathon" key={event.name} data-assemble={i * 50}>
                <p className="mono">{event.organizer}</p>
                <h4>{event.name}</h4>
                <p className="hackathon-location"><MapPin size={15} aria-hidden /> {event.venue}, Hyderabad</p>
                <p className="body-copy">{event.description}</p>
                <ul className="project-tech" aria-label="Technologies">
                  {event.tech.map((tech) => <li key={tech} className="chip">{tech}</li>)}
                </ul>
              </article>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}
