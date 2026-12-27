"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import Image from "next/image";
import { createSpidyRig } from "./spidyRig";

const smooth = (n: number) => {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
};

// Sample the transparent portrait so each particle has its final color and destination.
function portraitDots(image: HTMLImageElement | HTMLCanvasElement, height: number) {
  const sample = document.createElement("canvas");
  sample.height = Math.round(height / 2.3);
  sample.width = Math.round(sample.height * 1114 / 1411);
  const ctx = sample.getContext("2d")!;
  ctx.drawImage(image, 0, 0, sample.width, sample.height);
  const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data;
  const dots = [];
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 120) continue;
    const x = ((i / 4) % sample.width + 0.5) / sample.width;
    const y = (Math.floor(i / 4 / sample.width) + 0.5) / sample.height;
    const angle = Math.random() * 2.4 - 0.38;
    const radius = 0.24 + Math.random() * 0.97;
    const color = Array.from(pixels.subarray(i, i + 3), (v) => Math.min(255, 40 + v * 1.52));
    dots.push({
      x, y, color: `rgb(${color.join(",")})`,
      dx: -Math.cos(angle) * radius, dy: -Math.sin(angle) * radius,
      delay: Math.random() * 0.26 + (1 - y) * 0.37,
      size: 1.2 + Math.random() * 1.55,
    });
  }
  return dots;
}

type Props = {
  launcher: RefObject<HTMLButtonElement | null>;
  onTransform: (visible: boolean) => void;
  muted: boolean;
};

export default function SpidyFinale({ launcher, onTransform, muted }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const portrait = useRef<HTMLImageElement>(null);
  const particles = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [visible, setVisible] = useState(false);
  const [greeting, setGreeting] = useState(false);
  const dismissed = useRef(false);
  const orbit = useRef(0);
  const grab = useRef<{ x: number; angle: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (!loaded) return;
    let timer = 0;
    const check = () => {
      const remaining = document.documentElement.scrollHeight - innerHeight - scrollY;
      clearTimeout(timer);
      if (remaining > 75) {
        dismissed.current = false;
        setVisible(false);
        onTransform(false);
      } else if (remaining <= 22 && !dismissed.current) {
        timer = window.setTimeout(() => setVisible(true), 180);
      }
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    const observer = new ResizeObserver(check);
    observer.observe(document.body);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [loaded, onTransform]);

  useEffect(() => {
    const host = root.current;
    const image = portrait.current;
    const canvas = particles.current;
    const orb = launcher.current;
    if (!visible || !host || !image || !canvas || !orb) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const box = image.getBoundingClientRect();
    const h = box.height;
    const ctx = canvas.getContext("2d");
    let rig: ReturnType<typeof createSpidyRig> = null;
    let frame = 0;
    let targetX = 0, targetY = 0, lookX = 0, lookY = 0;
    const track = (event: PointerEvent) => {
      targetX = Math.tanh((event.clientX - box.left - box.width / 2) / 320);
      targetY = Math.tanh((event.clientY - box.top - box.height / 4) / 320);
    };
    const release = () => {
      window.removeEventListener("pointermove", track);
      cancelAnimationFrame(frame);
      rig?.canvas.remove();
      rig?.dispose();
      rig = null;
      canvas.width = canvas.height = 0;
    };
    const finish = () => {
      release();
      host.dataset.phase = "rest";
      image.style.opacity = "1";
      setGreeting(true);
    };

    function play() {
      if (!host || !image || !canvas || !orb) return;
      if (ctx && !reduced.matches) {
        try {
          rig = createSpidyRig(image);
          if (rig) {
            rig.canvas.className = "spidy-avatar";
            rig.canvas.style.opacity = "0";
            rig.canvas.setAttribute("aria-hidden", "true");
            host.appendChild(rig.canvas);
            rig.render(0);
          }
        } catch {
          release();
        }
      }
      const button = orb.getBoundingClientRect();
      onTransform(true);
      if (!ctx || reduced.matches) {
        finish();
        return;
      }
      host.dataset.phase = "burst";
      const area = canvas.getBoundingClientRect();
      const scale = Math.min(devicePixelRatio, 2);
      canvas.width = Math.ceil(area.width * scale);
      canvas.height = Math.ceil(area.height * scale);
      ctx.scale(scale, scale);
      const fromX = button.left + button.width / 2 - area.left;
      const fromY = button.top + button.height / 2 - area.top;
      orbit.current = 0;
      grab.current = null;
      const dots = portraitDots(rig?.canvas ?? image, h);
      let angle = 0;
      let start: number | undefined;
      let lastRender = -1;
      const tick = (now: number) => {
        start ??= now;
        const t = (now - start) / 1000;
        if (t < 2.18) {
          ctx.clearRect(0, 0, area.width, area.height);
          ctx.globalAlpha = 1 - smooth((t - 1.66) / 0.48);
          const burst = 1 - (1 - Math.min(1, t / 0.58)) ** 3;
          for (const p of dots) {
            const gather = smooth((t - 0.32 - p.delay) / 0.98);
            const swirl = Math.sin(gather * Math.PI) * 0.26;
            const x = fromX + h * (burst * p.dx - swirl * p.dy);
            const y = fromY + h * (burst * p.dy + swirl * p.dx);
            ctx.fillStyle = p.color;
            ctx.fillRect(x + (box.left - area.left + box.width * p.x - x) * gather,
              y + (box.top - area.top + h * p.y - y) * gather, p.size, p.size);
          }
          if (t < 0.53) {
            ctx.globalAlpha = (1 - t / 0.53) ** 2;
            ctx.beginPath();
            ctx.arc(fromX, fromY, 22 + t * h, 0, Math.PI * 2);
            ctx.strokeStyle = "#7afaff";
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          (rig?.canvas ?? image).style.opacity = String(smooth((t - 1.68) / 0.43));
        } else if (rig) {
          if (host.dataset.phase === "burst") {
            rig.canvas.style.opacity = "1";
            host.dataset.phase = "wave";
            canvas.width = canvas.height = 0;
            window.addEventListener("pointermove", track, { passive: true });
          }
          const wave = t - 2.18;
          if (wave > 2.08 && host.dataset.phase === "wave") {
            host.dataset.phase = "greeting";
            setGreeting(true);
          }
          if (wave > 5 && host.dataset.phase === "greeting") host.dataset.phase = "rest";
          const dt = t - lastRender;
          if (dt > 1 / (wave < 5 || grab.current ? 55 : 24)) {
            const follow = 1 - Math.exp(-dt * 6);
            lookX += (targetX - lookX) * follow;
            lookY += (targetY - lookY) * follow;
            angle += (orbit.current - angle) * (1 - Math.exp(-dt * 21));
            rig.render(wave, lookX, lookY, angle);
            lastRender = t;
          }
        } else {
          finish();
          return;
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }

    const resized = () => {
      if (host.dataset.phase === "burst") finish();
    };
    const timer = window.setTimeout(play, 0);
    window.addEventListener("resize", resized);
    reduced.addEventListener("change", finish);
    return () => {
      clearTimeout(timer);
      release();
      delete host.dataset.phase;
      image.style.removeProperty("opacity");
      setGreeting(false);
      onTransform(false);
      window.removeEventListener("resize", resized);
      reduced.removeEventListener("change", finish);
    };
  }, [visible, launcher, onTransform]);

  return (
    <div ref={root} className="spidy-finale">
      <canvas className="spidy-burst" ref={particles} aria-hidden />
      <Image ref={portrait} unoptimized src="/spidy.png" width={1114} height={1411}
        className="spidy-avatar" alt="" onLoad={() => setLoaded(true)} />
      {greeting && (
        <>
          {!muted && <div className="spidy-goodbye" role="status">
            <strong>SPIDY</strong>
            You found my hideout! Got an idea for Shiva? Say hi.
          </div>}
          <button className="spidy-return" aria-label="Bring back the SPIDY assistant controls"
            title="Drag to turn SPIDY or tap for controls"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              grab.current = { x: event.clientX, angle: orbit.current, moved: false };
            }}
            onPointerMove={(event) => {
              const start = grab.current;
              if (!start || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const dx = event.clientX - start.x;
              if (Math.abs(dx) > 4) start.moved = true;
              if (start.moved) orbit.current = start.angle + dx * Math.PI / event.currentTarget.clientWidth;
            }}
            onPointerCancel={() => { grab.current = null; }}
            onClick={(event) => {
              const turned = grab.current?.moved;
              grab.current = null;
              if (turned && event.detail) return;
              dismissed.current = true;
              setVisible(false);
              onTransform(false);
              launcher.current?.focus({ preventScroll: true });
            }} />
        </>
      )}
    </div>
  );
}
