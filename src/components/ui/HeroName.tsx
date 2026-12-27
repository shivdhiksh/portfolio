"use client";

import { useLayoutEffect, useRef } from "react";

// Original angular capitals on a 100-unit grid. Each contour doubles as the
// particle target, so the drawn letters and the final vector edges line up.
const glyphs: Record<string, [number, string]> = {
  S: [94, "M94 0H19L0 19V46L14 60H68V77H0V100H76L94 82V54L79 39H26V23H94Z"],
  H: [92, "M0 0H26V38H66V0H92V100H66V62H26V100H0Z"],
  I: [26, "M0 0H26V100H0Z"],
  V: [106, "M0 0H29L54 70L78 0H106L68 100H38Z"],
  A: [108, "M0 100L38 0H70L108 100H80L74 82H34L28 100ZM42 60H66L54 25Z"],
  D: [96, "M0 0H73L96 23V77L73 100H0ZM26 23V77H61L70 68V32L61 23Z"],
  K: [98, "M0 0H26V39H35L65 0H97L57 49L98 100H65L35 61H26V100H0Z"],
  T: [98, "M0 0H98V24H62V100H36V24H0Z"],
  O: [98, "M18 0H80L98 18V82L80 100H18L0 82V18ZM26 23V77H72V23Z"],
  P: [93, "M0 0H76L93 17V55L76 72H26V100H0ZM26 22V50H67V22Z"],
  U: [96, "M0 0H26V76H70V0H96V81L77 100H19L0 81Z"],
  ".": [26, "M0 76H26V100H0Z"],
};

function Word({ word, accent = false }: { word: string; accent?: boolean }) {
  let width = 0;
  const letters = [];
  for (const char of word) {
    const [advance, d] = glyphs[char];
    const x = width;
    width += advance + 8;
    letters.push({ d, x, advance });
  }
  width += 13; // Allow for the forward lean.
  return (
    <svg viewBox={`0 0 ${width} 100`} aria-hidden="true" data-accent={accent}>
      <defs>
        <linearGradient id={`ink-${word}`} x2="18%" y2="100%">
          <stop stopColor={accent ? "#fff0ed" : "#ffffff"} />
          <stop offset="0.52" stopColor={accent ? "#ff8497" : "#bef7ff"} />
          <stop offset="1" stopColor={accent ? "#ff2049" : "#34dcff"} />
        </linearGradient>
        <clipPath id={`cut-${word}`}>
          <rect width={width} height="24" />
          <rect y="28" width={width} height="72" />
        </clipPath>
      </defs>
      <g clipPath={`url(#cut-${word})`} fill={`url(#ink-${word})`} fillRule="evenodd">
        {letters.map(({ d, x, advance }) => (
          <path key={x} data-width={advance} transform={`translate(${x + 21} 0) skewX(-11.8)`} d={d} />
        ))}
      </g>
    </svg>
  );
}

function sample(path: SVGPathElement, ctx: CanvasRenderingContext2D) {
  const matrix = path.getScreenCTM();
  if (!matrix) return [];
  const shape = new Path2D(path.getAttribute("d")!);
  const points = [];
  const spacing = Math.max(3, 1.95 / matrix.a);
  for (let y = spacing / 2; y < 100; y += spacing) {
    if (y >= 24 && y < 28) continue;
    for (let x = spacing / 2; x < Number(path.dataset.width); x += spacing) {
      if (!ctx.isPointInPath(shape, x, y, "evenodd")) continue;
      const px = matrix.a * x + matrix.c * y + matrix.e;
      const py = matrix.b * x + matrix.d * y + matrix.f;
      points.push({
        x: px, y: py,
        dx: Math.random() * innerWidth - px,
        dy: Math.random() * innerHeight - py,
        delay: Math.random() * 260,
        arc: Math.random() * 0.6 - 0.3,
        size: 1 + Math.random() * 1.35,
      });
    }
  }
  return points;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

export default function HeroName({ entered }: { entered: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const root = heading.current;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    if (!entered || !root || reduced.matches) return;
    const canvas = root.querySelector("canvas")!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const box = root.getBoundingClientRect();
    canvas.style.left = -box.left + "px";
    canvas.style.top = -box.top + "px";
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const letters = Array.from(root.querySelectorAll("path"), (path) => ({
      path, points: sample(path, ctx),
      accent: path.ownerSVGElement?.dataset.accent === "true",
    }));
    let frame = 0;
    const finish = () => {
      cancelAnimationFrame(frame);
      for (const { path } of letters) path.style.removeProperty("opacity");
      canvas.width = canvas.height = 0;
      window.removeEventListener("resize", finish);
      reduced.removeEventListener("change", finish);
    };

    const start = performance.now();
    const draw = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let pending = false;
      letters.forEach(({ path, points, accent }, i) => {
        const age = now - start - i * 185;
        const ink = clamp((age - 890) / 330);
        path.style.opacity = String(ink);
        if (ink === 1) return;
        pending = true;
        if (age <= 0) return;
        ctx.fillStyle = accent ? "#ff617e" : "#70efff";
        for (const p of points) {
          const t = clamp((age - p.delay) / 740);
          if (!t) continue;
          const drift = (1 - t) ** 3;
          const arc = Math.sin(Math.PI * t) * (1 - t) * p.arc;
          ctx.globalAlpha = clamp(t * 1.6) * (1 - ink);
          ctx.fillRect(p.x + drift * p.dx - arc * p.dy - p.size / 2,
            p.y + drift * p.dy + arc * p.dx - p.size / 2, p.size, p.size);
        }
      });
      if (pending) frame = requestAnimationFrame(draw);
      else finish();
    };
    window.addEventListener("resize", finish);
    reduced.addEventListener("change", finish);
    draw(start);
    return finish;
  }, [entered]);

  return (
    <h1 className="hero-name" ref={heading} style={{ opacity: entered ? 1 : 0 }}>
      <span className="sr-only">Shiva Dhikshith Koppu</span>
      <span className="hero-first"><Word word="SHIVA" /><Word word="DHIKSHITH" /></span>
      <Word word="KOPPU." accent />
      <canvas aria-hidden="true" width="0" height="0" />
    </h1>
  );
}
