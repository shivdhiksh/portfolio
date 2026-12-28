"use client";
import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { projects, type Project } from "@/data/projects";
import { GithubIcon } from "@/components/ui/BrandIcons";
import { MaskLines, SecHead } from "@/components/ui/Reveal";

const ACCENTS = ["#22d3ee", "#ef233c", "#f5b83d", "#8b5cf6", "#22c55e", "#3b82f6", "#ff7a59"];
const count = projects.length;
const wrap = (n: number) => ((n % count) + count) % count;
const clamp = (n: number, max = 1) => Math.min(max, Math.max(-max, n));
type Pose = { position: number; tilt: number };
type Grab = {
  pointer: number; x: number; y: number; time: number;
  initial: number; stride: number; vertical: boolean; moved: boolean;
  velocity: number; edge: number; slideAt: number; bounds: DOMRect;
};

// Position is measured in projects, without a start or end stop. Every
// card stays on the same orbit, including those crossing behind the stack.
function arrange(stage: HTMLDivElement, { position, tilt }: Pose) {
  const bend = Math.abs(tilt * Math.sin(Math.PI * position));
  for (const slide of stage.querySelectorAll<HTMLElement>(".project-slide")) {
    const slot = wrap(Number(slide.dataset.index) - position + count / 2) - count / 2;
    const angle = slot * 2 * Math.PI / count;
    const depth = Math.abs(Math.sin(angle / 2)) ** 1.15;
    const side = Math.sin(angle);
    const spread = .6 + .56 * Math.exp(-3.7 * (1 - Math.cos(angle)));
    const near = Math.max(0, 1 - Math.abs(slot) / 1.5);
    const lift = tilt * Math.sin(Math.PI * slot) * near;
    const x = side * spread * (1 - bend * near);
    const y = -.52 * depth + .42 * lift;
    // Let the outgoing and incoming edges clear one another at the crossover.
    const passing = Math.sin(Math.PI * Math.min(1, Math.abs(slot)));
    const scale = (1 - .52 * depth) * (1 - .11 * passing - .31 * bend * near);
    const style = slide.style;
    style.transform = `translate(${x * 100}%, ${y * 100}%) perspective(160cqw)
      rotateX(${-lift * 34}deg) rotateY(${side * (54 - 29 * depth)}deg) scale(${scale})`;
    style.filter = `brightness(${1 - .66 * depth})`;
    style.zIndex = String(Math.round(1000 * (1 - depth)));
  }
}

function Mission({ p, index }: { p: Project; index: number }) {
  return (
    <article data-assemble={index * 28} className="mission panel" aria-label={p.title}>
      <div>
        <span className="eyebrow" style={{ color: ACCENTS[index % ACCENTS.length] }}>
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
  const start = useRef<Grab | null>(null);
  const pose = useRef<Pose>({ position: 0, tilt: 0 });
  const destination = useRef(0);
  const animation = useRef(0);

  useLayoutEffect(() => {
    const stage = stageRef.current!;
    const card = stage.querySelector<HTMLElement>(".project-slide")!;
    const measure = () => stage.style.setProperty("--rise", Math.ceil(card.offsetHeight * .28) + "px");
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(card);
    arrange(stage, pose.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animation.current);
    };
  }, []);

  function show(position: number, tilt: number) {
    const index = wrap(Math.round(position));
    pose.current = { position, tilt };
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    arrange(stageRef.current!, reduced ? { position: index, tilt: 0 } : pose.current);
    setActive(index);
  }

  function settle(target: number, tilt: number, dragging = false) {
    cancelAnimationFrame(animation.current);
    const from = pose.current.position;
    const distance = target - from;
    destination.current = target;
    const duration = Math.min(1050, 220 + Math.abs(distance) * 280);
    const begin = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - begin) / duration));
      const progress = dragging ? 1 - (1 - t) ** 3 : t*t*(3 - 2*t);
      if (t < 1) {
        show(from + distance * progress, tilt);
        animation.current = requestAnimationFrame(tick);
      } else {
        show(target, 0);
        animation.current = 0;
      }
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) tick(begin + duration);
    else animation.current = requestAnimationFrame(tick);
  }

  function navigate(step: number, vertical = false) {
    if (!start.current) settle(destination.current + step, vertical ? 1 : 0);
  }

  // Holding the pointer at an edge continues the drag even on a small screen.
  function coast(now: number) {
    const grip = start.current;
    if (!grip?.edge) return;
    const dt = Math.min(180, now - grip.slideAt);
    if (dt > 0) {
      grip.slideAt = now;
      show(pose.current.position + grip.edge * dt * .00165, pose.current.tilt);
    }
    animation.current = requestAnimationFrame(coast);
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const grip = start.current;
    if (grip?.pointer !== event.pointerId) return;
    const dx = event.clientX - grip.x, dy = event.clientY - grip.y;
    if (!grip.moved && Math.hypot(dx, dy) < 4) return;
    if (!dx && !dy) return;
    grip.moved = true;
    event.currentTarget.dataset.dragging = "true";
    // Choose the dominant motion per sample, with a small dead band for
    // diagonals. Reversing or changing axes never resets the current slot.
    if (Math.abs(dx) > 1.15 * Math.abs(dy)) grip.vertical = false;
    else if (Math.abs(dy) > 1.15 * Math.abs(dx)) grip.vertical = true;
    const delta = -(grip.vertical ? dy : dx) / grip.stride;
    const dt = Math.max(8, event.timeStamp - grip.time);
    const velocity = delta / dt;
    grip.velocity = velocity * .65 + (dt < 90 ? grip.velocity * .35 : 0);
    grip.time = event.timeStamp;
    grip.x = event.clientX;
    grip.y = event.clientY;
    const tilt = grip.vertical ? 1 : clamp(dy / (dx || 1));
    const mix = Math.min(1, Math.hypot(dx, dy) / 40);
    show(pose.current.position + delta, pose.current.tilt + (tilt - pose.current.tilt) * mix);

    const { left, right, top, bottom } = grip.bounds;
    const edge = grip.vertical
      ? grip.y < Math.max(top, 0) + 24 ? 1 : grip.y > Math.min(bottom, innerHeight) - 24 ? -1 : 0
      : grip.x < left + 24 ? 1 : grip.x > right - 24 ? -1 : 0;
    cancelAnimationFrame(animation.current);
    animation.current = 0;
    if (edge !== grip.edge) grip.slideAt = performance.now() + 180;
    grip.edge = edge;
    if (edge && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animation.current = requestAnimationFrame(coast);
    }
  }

  function finishSwipe(event: PointerEvent<HTMLDivElement>) {
    const grip = start.current;
    if (grip?.pointer !== event.pointerId) return;
    start.current = null;
    delete event.currentTarget.dataset.dragging;
    const { position, tilt } = pose.current;
    const distance = position - grip.initial;
    const released = event.type === "pointerup";
    const fresh = event.timeStamp - grip.time < 90;
    const momentum = released && fresh && Math.abs(distance) > .15
      ? clamp(grip.velocity * 130, Math.min(2.5, Math.abs(distance) * 1.65))
      : 0;
    let target = Math.round(position + momentum);
    if (released && Math.abs(distance) < .5 && Math.abs(distance) * grip.stride > 45
        && target === Math.round(grip.initial)) {
      target += Math.sign(distance);
    }
    if (grip.moved || position !== target || animation.current) settle(target, tilt, true);
    else destination.current = target;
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
          aria-describedby="slide-help"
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
              if (start.current) return;
              cancelAnimationFrame(animation.current);
              animation.current = 0;
              const stride = Math.min(360, event.currentTarget.clientWidth * .48);
              start.current = {
                pointer: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
                initial: pose.current.position, stride, vertical: false, moved: false,
                velocity: 0, edge: 0, slideAt: 0, bounds: event.currentTarget.getBoundingClientRect(),
              };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={drag}
            onPointerUp={finishSwipe}
            onPointerCancel={finishSwipe}
            onLostPointerCapture={finishSwipe}
          >
            {projects.map((project, i) => {
              const middle = Math.floor(count / 2);
              const offset = (i - active + count + middle) % count - middle;
              const position = !offset ? "active" : Math.abs(offset) === 1 ? "near" : "far";
              return (
                <div className="project-slide" key={project.id} data-position={position}
                  data-index={i} inert={offset !== 0}>
                  <Mission p={project} index={i} />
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
          <p id="slide-help" className="project-hint">Drag and hold at an edge to keep sliding</p>
        </div>
      </div>
    </section>
  );
}
