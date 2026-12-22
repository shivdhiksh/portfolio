"use client";
import { ArrowUpRight } from "lucide-react";
import { projects, type Project } from "@/data/projects";
import { GithubIcon } from "@/components/ui/BrandIcons";
import { MaskLines, SecHead } from "@/components/ui/Reveal";

const ACCENTS = ["#22d3ee", "#ef233c", "#f5b83d", "#8b5cf6", "#22c55e", "#3b82f6", "#ff7a59"];
function Mission({ p, index, color }: { p: Project; index: number; color: string }) {
  return (
    <article className="mission panel" aria-label={p.title}>
      <div>
        <span className="eyebrow" style={{ color }}>
          {String(index + 1).padStart(2, "0")} · {p.category}
        </span>
        <h3>{p.title}</h3>
        <p className="body-copy">{p.description}</p>
        {p.features.length > 0 && (
          <ul>
            {p.features.slice(0, 3).map((feature) => <li key={feature}>{feature}</li>)}
          </ul>
        )}
        <div className="project-tech">
          {p.tech.slice(0, 5).map((t) => (
            <span className="chip" key={t}>
              {t}
            </span>
          ))}
        </div>
        <div style={{ display: "flex", gap: "0.7rem", marginTop: "1.5rem", flexWrap: "wrap" }}>
          {p.github && (
            <a className="btn-line" href={p.github} target="_blank" rel="noopener noreferrer">
              <GithubIcon size={14} /> Code
            </a>
          )}
          {p.live && (
            <a className="btn-line solid" href={p.live} target="_blank" rel="noopener noreferrer">
              {p.liveLabel ?? "Live"} <ArrowUpRight size={14} />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

export default function MissionsChapter() {
  return (
    <section className="chapter" id="projects">
      <div className="chapter-inner">
        <SecHead num="03" label="Projects" />
        <MaskLines className="h-sec" lines={[<>Things I&apos;ve <em>built.</em></>]} />
        <div className="projects-grid">
          {projects.map((project, i) => (
            <Mission key={project.id} p={project} index={i} color={ACCENTS[i % ACCENTS.length]} />
          ))}
        </div>
      </div>
    </section>
  );
}
