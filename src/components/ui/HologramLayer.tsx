"use client";

import { useEffect, useRef } from "react";

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

type Point = {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  delay: number;
  bend: number;
  size: number;
};

function point(x: number, y: number, size: number): Point {
  return {
    x, y, size,
    fromX: Math.random(),
    fromY: Math.random(),
    delay: Math.random() * 0.18,
    bend: (Math.random() - 0.5) * 0.8,
  };
}

// Sample the browser's actual word positions so wrapped lines and mixed fonts
// resolve into the same letters the visitor sees when the animation ends.
function lettering(element: HTMLElement, box: DOMRect) {
  const dots: Point[] = [];
  const mask = document.createElement("canvas");
  mask.width = Math.ceil(box.width);
  mask.height = Math.ceil(box.height);
  const ink = mask.getContext("2d", { willReadFrequently: true });
  if (!ink || !mask.width || !mask.height) return dots;

  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  ink.textBaseline = "middle";
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    const text = node.textContent;
    if (!parent || !text?.trim() || parent.closest("svg, .sr-only")) continue;
    const style = getComputedStyle(parent);
    ink.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ink.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    for (const word of text.matchAll(/\S+/gu)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const rect = range.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const label = style.textTransform === "uppercase" ? word[0].toUpperCase() : word[0];
      ink.fillText(label, rect.left - box.left, rect.top - box.top + rect.height / 2, rect.width);
    }
  }

  // Outline the small controls inside a panel as well as its text.
  ink.lineWidth = 1.5;
  for (const control of element.querySelectorAll(".btn-line, .chip, input, textarea, .skill-chip")) {
    const rect = control.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(control).borderTopLeftRadius) || 0;
    ink.beginPath();
    ink.roundRect(rect.left - box.left, rect.top - box.top, rect.width, rect.height, radius);
    ink.stroke();
  }

  const pixels = ink.getImageData(0, 0, mask.width, mask.height).data;
  for (let y = 0; y < mask.height; y += 2) {
    for (let x = 0; x < mask.width; x += 2) {
      const coverage = pixels[(y * mask.width + x) * 4 + 3] / 255;
      if (coverage > 0.17) dots.push(point((x + 0.5) / box.width, (y + 0.5) / box.height, 0.85 + coverage * 0.75));
    }
  }
  return dots;
}

function makeDots(element: HTMLElement, box: DOMRect) {
  const { width, height } = box;
  const edge: Point[] = [];
  const face: Point[] = [];
  // The rear cards use the dot mask in their own 3D perspective. A flat canvas
  // outline would cut across the text of the card in front.
  if (element.closest('.project-slide:not([data-position="active"])')) return { edge, face, letters: [] };

  const columns = Math.ceil(width / 4);
  const rows = Math.ceil(height / 4);
  for (let i = 0; i < columns; i++) {
    edge.push(point(i / columns, 0, 1.6), point(1 - i / columns, 1, 1.6));
  }
  for (let i = 0; i < rows; i++) {
    edge.push(point(0, i / rows, 1.6), point(1, 1 - i / rows, 1.6));
  }
  const spacing = Math.max(8, Math.sqrt(width * height / 1600));
  for (let y = spacing; y < height - 3; y += spacing) {
    for (let x = spacing; x < width - 3; x += spacing) {
      face.push(point(x / width, y / height, 1.2));
    }
  }
  return { edge, face, letters: lettering(element, box) };
}

interface Formation {
  start: number;
  duration: number;
  progress: number;
  rewinding: boolean;
  dots: ReturnType<typeof makeDots>;
}

function draw(ctx: CanvasRenderingContext2D, box: DOMRect, dots: Formation["dots"], t: number) {
  const fade = 1 - smooth(clamp((t - 0.77) / 0.22));
  const screenWidth = window.innerWidth;
  const screenHeight = window.innerHeight;

  function gather(points: Point[], start: number, color: string, intensity: number) {
    ctx.fillStyle = color;
    for (const dot of points) {
      const progress = clamp((t - start - dot.delay) / 0.46);
      if (progress === 0) continue;
      const settled = smooth(progress);
      const fromX = dot.fromX * screenWidth;
      const fromY = dot.fromY * screenHeight;
      const dx = box.left + box.width * dot.x - fromX;
      const dy = box.top + box.height * dot.y - fromY;
      const curl = dot.bend * settled * (1 - settled);
      const x = fromX + dx * settled - dy * curl;
      const y = fromY + dy * settled + dx * curl;
      const size = dot.size * (0.93 + 0.07 * settled);
      ctx.globalAlpha = fade * intensity * Math.min(1, progress * 6) * (0.60 + 0.40 * settled);
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }

  gather(dots.face, 0.03, "#27dcff", 0.48);
  gather(dots.edge, 0, "#45e3ff", 0.87);
  gather(dots.letters, 0.11, "#b4faff", 1);
}

/** One transparent drawing surface for all the foreground panels currently forming. */
export default function HologramLayer() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const main = document.querySelector("main.site-main");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !main) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const active = new Map<HTMLElement, Formation>();
    const cache = new WeakMap<HTMLElement, Formation["dots"]>();
    let lastScroll = window.scrollY;
    let frame = 0;
    let entered = document.documentElement.dataset.spidyReady === "1";

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(window.innerWidth * ratio);
      canvas.height = Math.round(window.innerHeight * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const reveal = (element: HTMLElement) => {
      element.style.removeProperty("--formed");
      element.removeAttribute("data-forming");
    };

    const finish = (element: HTMLElement) => {
      active.delete(element);
      reveal(element);
    };

    const paint = (now: number) => {
      frame = 0;
      const scroll = window.scrollY;
      const height = window.innerHeight;
      const up = scroll < lastScroll;
      const down = scroll > lastScroll;
      lastScroll = scroll;
      ctx.clearRect(0, 0, window.innerWidth, height);
      const panels = Array.from(active, ([element, formation]) => ({
        element, formation, box: element.getBoundingClientRect(),
      }));
      let playing = false;
      for (const { element, formation, box } of panels) {
        if (!element.isConnected || element.matches(":focus-within")) {
          finish(element);
          continue;
        }
        // Scrub the same paths backwards in the bottom third of the viewport.
        // The hero is already at the top of the document and can never scroll past it.
        if (up && box.top > height * 0.64 && !element.closest("#home")) {
          formation.rewinding = true;
          formation.progress = Math.min(formation.progress, clamp((height - box.top) / (height * 0.36)));
        }
        if (down && formation.rewinding) {
          formation.start = now - formation.progress * formation.duration;
          formation.rewinding = false;
        }
        if (!formation.rewinding) {
          formation.progress = clamp((now - formation.start) / formation.duration);
          if (formation.progress < 1) playing = true;
        }

        const t = formation.progress;
        if (t === 1) {
          if (element.hasAttribute("data-forming")) reveal(element);
          continue;
        }
        if (!element.hasAttribute("data-forming")) element.dataset.forming = "active";
        if (t === 0) {
          element.dataset.forming = "pending";
          element.style.removeProperty("--formed");
          continue;
        }
        if (element.dataset.forming === "pending") element.dataset.forming = "active";
        draw(ctx, box, formation.dots, t);
        element.style.setProperty("--formed", String(smooth(clamp((t - 0.53) / 0.45))));
      }
      if (playing) requestPaint();
    };

    function requestPaint() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        const box = entry.boundingClientRect;
        if (!entry.isIntersecting) {
          if (!active.has(element)) continue;
          active.delete(element);
          if (box.top >= window.innerHeight) {
            element.dataset.forming = "pending";
            element.style.removeProperty("--formed");
          } else {
            reveal(element);
          }
          continue;
        }
        const pending = element.dataset.forming === "pending";
        const duration = box.height < 65 ? 920 : 1490;
        let dots = cache.get(element);
        if (!dots) {
          dots = makeDots(element, box);
          cache.set(element, dots);
        }
        active.set(element, {
          start: pending ? performance.now() + Number(element.dataset.assemble || 0) : performance.now() - duration,
          duration,
          dots,
          rewinding: false,
          progress: pending ? 0 : 1,
        });
      }
      requestPaint();
    });
    const register = (element: HTMLElement) => {
      if (reduced.matches || element.matches(":focus-within")) return;
      element.dataset.forming = "pending";
      if (entered) observer.observe(element);
    };
    const enter = () => {
      entered = true;
      main.querySelectorAll("[data-forming]").forEach((element) => observer.observe(element));
    };
    // Repository rows may arrive after the initial render.
    const additions = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.hasAttribute("data-assemble")) register(node);
          node.querySelectorAll<HTMLElement>("[data-assemble]").forEach(register);
        }
      }
    });
    const revealFocused = (event: Event) => {
      const panel = (event.target as Element).closest<HTMLElement>("[data-forming]");
      if (panel) {
        observer.unobserve(panel);
        finish(panel);
      }
    };
    const clear = () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      frame = 0;
      active.clear();
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      main.querySelectorAll<HTMLElement>("[data-forming]").forEach(finish);
    };

    resize();
    main.querySelectorAll<HTMLElement>("[data-assemble]").forEach(register);
    additions.observe(main, { childList: true, subtree: true });
    window.addEventListener("spidy:ready", enter);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", requestPaint, { passive: true });
    main.addEventListener("focusin", revealFocused);
    reduced.addEventListener("change", clear);
    return () => {
      additions.disconnect();
      clear();
      window.removeEventListener("spidy:ready", enter);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", requestPaint);
      main.removeEventListener("focusin", revealFocused);
      reduced.removeEventListener("change", clear);
    };
  }, []);

  return <canvas className="hologram-layer" ref={ref} aria-hidden />;
}
