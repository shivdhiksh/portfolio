"use client";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { projects, type Project } from "@/data/projects";
import { GithubIcon } from "@/components/ui/BrandIcons";
import { MaskLines, SecHead } from "@/components/ui/Reveal";

const ACCENTS = ["#22d3ee", "#ef233c", "#f5b83d", "#8b5cf6", "#22c55e", "#3b82f6", "#ff7a59"];
const TURN_DEGREES = 64;

function Mission({ p, index, color }: { p: Project; index: number; color: string }) {
  return (
    <article data-assemble={index * 28} className="mission panel" aria-label={p.title}>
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
  const stageRef = useRef<HTMLDivElement>(null);
  const start = useRef<{
    x: number; y: number; pointer: number;
    width: number; height: number;
    vertical?: boolean;
  } | null>(null);
  const count = projects.length;
  const move = (step: number) => setActive((index) => (index + step + count) % count);

  function sizeCube(stage: HTMLDivElement) {
    const face = stage.querySelector<HTMLElement>('[data-position="active"]')!;
    const width = face.offsetWidth;
    const height = face.offsetHeight;
    // The shared pivot is the apothem of the polygon of project faces.
    const factor = 0.5 / Math.tan(TURN_DEGREES * Math.PI / 360);
    stage.style.setProperty("--depth-x", `${width * factor}px`);
    stage.style.setProperty("--depth-y", `${height * factor}px`);
    return { width, height };
  }

  useEffect(() => {
    const stage = stageRef.current!;
    const observer = new ResizeObserver(() => sizeCube(stage));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  function navigate(step: number, vertical = false) {
    const stage = stageRef.current;
    if (!stage || start.current) return;
    stage.dataset.dragging = "true";
    sizeCube(stage);
    stage.toggleAttribute("data-vertical", vertical);
    void stage.offsetWidth;
    delete stage.dataset.dragging;
    move(step);
  }

  function resetDrag(stage: HTMLDivElement) {
    start.current = null;
    delete stage.dataset.dragging;
    stage.style.removeProperty("--pitch");
    stage.style.removeProperty("--yaw");
    stage.style.removeProperty("--pullback");
    stage.style.removeProperty("--zoom");
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (origin?.pointer !== event.pointerId) return;
    const x = event.clientX - origin.x;
    const y = event.clientY - origin.y;
    if (origin.vertical === undefined && Math.hypot(x, y) < 3) return;
    const stage = event.currentTarget;
    stage.dataset.dragging = "true";

    // Only the adjoining edge changes. Both rotations stay live throughout
    // the grab, including reversals. A small dead band avoids edge chatter.
    if (origin.vertical === undefined || Math.abs(y) > Math.abs(x) * 1.2 || Math.abs(x) > Math.abs(y) * 1.2) {
      origin.vertical = Math.abs(y) > Math.abs(x);
    }
    stage.toggleAttribute("data-vertical", origin.vertical);
    const angle = (fraction: number) => Math.max(-TURN_DEGREES, Math.min(TURN_DEGREES, fraction * 76));
    const pitch = angle(-y / origin.height);
    const yaw = angle(x / origin.width);
    const lift = Math.min(1, Math.hypot(pitch, yaw) / 30);
    stage.style.setProperty("--zoom", String(1 - 0.12 * lift));
    stage.style.setProperty("--pitch", `${pitch}deg`);
    stage.style.setProperty("--yaw", `${yaw}deg`);
    stage.style.setProperty("--pullback", `${-lift * 72}px`);
  }

  function finishSwipe(event: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (origin?.pointer !== event.pointerId) return;
    const x = event.clientX - origin.x;
    const y = event.clientY - origin.y;
    resetDrag(event.currentTarget);
    if (origin.vertical !== undefined && Math.hypot(x, y) > 45) {
      move((origin.vertical ? y : x) < 0 ? 1 : -1);
    }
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
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
            event.preventDefault();
            if ((event.target as HTMLElement).closest(".project-slide")) event.currentTarget.focus();
            navigate(event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1,
              event.key === "ArrowUp" || event.key === "ArrowDown");
          }}
        >
          <div
            className="project-stage"
            ref={stageRef}
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0 || (event.target as HTMLElement).closest("a, button")) return;
              start.current = {
                x: event.clientX, y: event.clientY, pointer: event.pointerId,
                ...sizeCube(event.currentTarget),
              };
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
            <button type="button" className="btn-line" aria-label="Previous project" onClick={() => navigate(-1)}>
              <ChevronLeft size={20} />
            </button>
            <span className="mono" role="status">
              {active + 1} / {count}
              <span className="sr-only"> {projects[active].title}</span>
            </span>
            <button type="button" className="btn-line" aria-label="Next project" onClick={() => navigate(1)}>
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
