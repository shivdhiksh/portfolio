"use client";
import { useEffect, useRef, type RefObject } from "react";

const ASSEMBLE_MS = 1650;
const BURST_MS = 1100;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

export default function IntroSphere({ anchor, burst }: {
  anchor: RefObject<HTMLDivElement | null>;
  burst: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const burstAt = useRef<number | null>(null);

  useEffect(() => {
    burstAt.current = burst ? performance.now() : null;
  }, [burst]);

  useEffect(() => {
    const canvas = ref.current;
    const target = anchor.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !target || !ctx) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const count = window.innerWidth < 600 ? 850 : 1400;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const shell = Array.from({ length: count }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / count;
      const r = Math.sqrt(1 - y * y);
      return {
        x: Math.cos(i * golden) * r,
        y,
        z: Math.sin(i * golden) * r,
        startX: Math.random(),
        startY: Math.random(),
        delay: Math.random() * 850,
        bend: (Math.random() - 0.5) * 0.56,
      };
    });
    const core = Array.from({ length: 150 }, () => {
      const a = Math.random() * Math.PI * 2;
      const z = Math.random() * 2 - 1;
      const plane = Math.sqrt(1 - z * z);
      const r = Math.cbrt(Math.random()) * 0.34;
      return { x: Math.cos(a) * plane * r, y: Math.sin(a) * plane * r, z: z * r };
    });

    let width = 0;
    let height = 0;
    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const start = performance.now();
    const cosTilt = Math.cos(0.38);
    const sinTilt = Math.sin(0.38);
    let raf = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!width || !height) return;
      const reduce = motion.matches;
      const elapsed = now - start;
      const bt = burstAt.current === null ? 0 : clamp((now - burstAt.current) / (reduce ? 200 : BURST_MS));
      const spread = reduce ? 1 : 1 + bt * bt * 1.8;
      const fade = 1 - bt;
      const bounds = canvas.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      const cx = box.left - bounds.left + box.width / 2;
      const cy = box.top - bounds.top + box.height / 2;
      const radius = box.width * 0.315;
      const pointScale = box.width / 400;
      ctx.clearRect(0, 0, width, height);
      if (radius <= 0 || fade <= 0) return;

      const project = (x: number, y: number, z: number, cos: number, sin: number) => {
        const rx = x * cos + z * sin;
        const rz = -x * sin + z * cos;
        const depth = y * sinTilt + rz * cosTilt;
        const scale = radius * spread * 3 / (3 - depth);
        return { x: cx + rx * scale, y: cy + (y * cosTilt - rz * sinTilt) * scale, depth };
      };

      const glowStrength = (reduce ? 1 : smooth(clamp((elapsed - 550) / 1800))) * fade;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.1);
      glow.addColorStop(0, `rgba(34,211,238,${0.42 * glowStrength})`);
      glow.addColorStop(0.5, `rgba(34,211,238,${0.12 * glowStrength})`);
      glow.addColorStop(1, "rgba(34,211,238,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(cx - radius * 1.1, cy - radius * 1.1, radius * 2.2, radius * 2.2);

      const spin = reduce ? 0.6 : elapsed * 0.00032;
      const cos = Math.cos(spin);
      const sin = Math.sin(spin);
      for (const p of shell) {
        const age = elapsed - p.delay;
        if (!reduce && age <= 0) continue;
        const k = reduce ? 1 : smooth(clamp(age / ASSEMBLE_MS));
        const visible = reduce ? 1 : smooth(clamp(age / 310));
        const dot = project(p.x, p.y, p.z, cos, sin);
        const x0 = p.startX * width;
        const y0 = p.startY * height;
        // Curve through the screen in projection, then attach to the rotating 3D surface.
        const arc = Math.sin(k * Math.PI) * p.bend;
        const x = x0 + (dot.x - x0) * k + (dot.y - y0) * arc;
        const y = y0 + (dot.y - y0) * k - (dot.x - x0) * arc;
        const depth = (dot.depth + 1) / 2;
        const size = pointScale * (0.9 + depth * 1.6) * (0.55 + 0.45 * k);
        ctx.fillStyle = `rgba(70,230,255,${(0.3 + depth * 0.7) * visible * fade})`;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }

      const swirl = reduce ? 0 : -elapsed * 0.0007;
      const coreCos = Math.cos(swirl);
      const coreSin = Math.sin(swirl);
      core.forEach((p, i) => {
        const jitter = reduce ? 0 : Math.sin(elapsed * 0.004 + i) * 0.015;
        const dot = project(p.x + jitter, p.y - jitter, p.z, coreCos, coreSin);
        const size = 1.4 * pointScale;
        ctx.fillStyle = `rgba(190,250,255,${(0.25 + ((dot.depth + 0.4) / 0.8) * 0.55) * glowStrength})`;
        ctx.fillRect(dot.x - size / 2, dot.y - size / 2, size, size);
      });
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [anchor]);

  return <canvas ref={ref} aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />;
}
