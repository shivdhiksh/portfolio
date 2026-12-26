"use client";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { projects, type Project } from "@/data/projects";
import { GithubIcon } from "@/components/ui/BrandIcons";
import { MaskLines, SecHead } from "@/components/ui/Reveal";

const ACCENTS = ["#22d3ee", "#ef233c", "#f5b83d", "#8b5cf6", "#22c55e", "#3b82f6", "#ff7a59"];
const TURN_DEGREES = 64;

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
  const [active, setActive] = useState(0);
  const start = useRef<{ x: number; y: number; pointer: number } | null>(null);
  const count = projects.length;
  const move = (step: number) => setActive((index) => (index + step + count) % count);

  function resetDrag(stage: HTMLDivElement) {
    start.current = null;
    delete stage.dataset.dragging;
    stage.style.removeProperty("--drag-angle");
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (origin?.pointer !== event.pointerId) return;
    const x = event.clientX - origin.x;
    const y = event.clientY - origin.y;
    if (Math.abs(x) < 8 || Math.abs(x) < Math.abs(y) * 1.3) return;
    const stage = event.currentTarget;
    const angle = Math.max(-TURN_DEGREES, Math.min(TURN_DEGREES, x / stage.clientWidth * 150));
    stage.dataset.dragging = "true";
    stage.style.setProperty("--drag-angle", `${angle}deg`);
  }

  function finishSwipe(event: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (origin?.pointer !== event.pointerId) return;
    resetDrag(event.currentTarget);
    const x = event.clientX - origin.x;
    const y = event.clientY - origin.y;
    if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.3) move(x < 0 ? 1 : -1);
  }

  return (
    <section className="chapter" id="projects">
      <div className="chapter-inner">
        <SecHead num="03" label="Projects" />
        <MaskLines className="h-sec" lines={[<>Things I&apos;ve <em>built.</em></>]} />
        <div
          className="project-carousel"
          role="region"
          aria-label="Project carousel"
          aria-roledescription="carousel"
          tabIndex={0}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            if ((event.target as HTMLElement).closest(".project-slide")) event.currentTarget.focus();
            move(event.key === "ArrowLeft" ? -1 : 1);
          }}
        >
          <div
            className="project-stage"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0 || (event.target as HTMLElement).closest("a, button")) return;
              start.current = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={drag}
            onPointerUp={finishSwipe}
            onLostPointerCapture={(event) => {
              if (start.current?.pointer === event.pointerId) resetDrag(event.currentTarget);
            }}
          >
            {projects.map((project, i) => {
              const middle = Math.floor(count / 2);
              const offset = (i - active + count + middle) % count - middle;
              return (
                <div
                  className="project-slide"
                  key={project.id}
                  data-position={offset === 0 ? "active" : Math.abs(offset) === 1 ? "near" : "far"}
                  style={{ "--turn": `${offset * TURN_DEGREES}deg` } as CSSProperties}
                  inert={offset !== 0}
                >
                  <Mission p={project} index={i} color={ACCENTS[i % ACCENTS.length]} />
                </div>
              );
            })}
          </div>
          <div className="project-controls">
            <button type="button" className="btn-line" aria-label="Previous project" onClick={() => move(-1)}>
              <ChevronLeft size={20} />
            </button>
            <span className="mono" role="status">
              {active + 1} / {count}
              <span className="sr-only"> {projects[active].title}</span>
            </span>
            <button type="button" className="btn-line" aria-label="Next project" onClick={() => move(1)}>
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
