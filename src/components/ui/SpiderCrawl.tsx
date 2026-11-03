"use client";
import { useEffect, useRef } from "react";

interface Props {
  /** Called once the spider has left the screen, whether it finished the page or was interrupted. */
  onDone: () => void;
}

/**
 * Body-frame geometry (before scaling): +y points where the spider is heading, +x is its right.
 * Four legs per side, tetrapod gait: legs 0 and 2 on one side move together with legs 1 and 3 on the other.
 */
const LEGS = [
  { hip: [9, 14], rest: [72, 54] },
  { hip: [10, 5], rest: [96, 20] },
  { hip: [10, -4], rest: [94, -20] },
  { hip: [9, -13], rest: [70, -58] },
] as const;
const L1 = 46; // hip to knee
const L2 = 62; // knee to ankle
const TARSUS = 15; // ankle to foot tip
/** Share of each step cycle a foot spends planted on the page (more than half, so opposite legs never swing together). */
const DUTY = 0.62;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/**
 * An original spider that drops onto the screen, then crawls while the page scrolls itself all the
 * way to the bottom. The gait is driven by the scroll speed: each foot is planted on the page for
 * exactly as long as it takes the page to slide one stride past, then swings forward in an arc, so
 * nothing slides. Any touch, key press or scroll turns the spider around and sends it back up.
 */
export default function SpiderCrawl({ onDone }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDone);

  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) {
      doneRef.current();
      return;
    }

    let w = 0;
    let h = 0;
    let scale = 1;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      scale = clamp(w / 1100, 0.7, 1.35);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    let phase: "enter" | "crawl" | "exit" | "leave" = "enter";
    let phaseAt = performance.now();
    let last = performance.now();
    let elapsed = 0;
    let bodyY = -120;
    let scrollPos = window.scrollY;
    let speed = 0;
    let exitVel = 0;
    let gait = 0;
    let facing = 0; // 0 = head down the page, PI = head up the page
    let raf = 0;
    let finished = false;

    const setPhase = (p: typeof phase) => {
      phase = p;
      phaseAt = performance.now();
    };

    // Anything the visitor does takes the wheel back: the spider turns around and climbs away.
    const interrupt = () => {
      if (phase === "enter" || phase === "crawl") {
        setPhase("leave");
        exitVel = 0;
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      interrupt();
    };
    const events = ["wheel", "touchstart", "pointerdown"] as const;
    events.forEach((ev) => window.addEventListener(ev, interrupt, { passive: true }));
    window.addEventListener("keydown", onKey);

    const finish = () => {
      if (finished) return;
      finished = true;
      doneRef.current();
    };

    /** Canvas-style rotation of a point. */
    const rot = (x: number, y: number, a: number) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

    /** Two-bone solve from hip to ankle; the knee bends away from the body. */
    const solve = (hx: number, hy: number, ax: number, ay: number, bx: number, by: number, l1: number, l2: number) => {
      let dx = ax - hx;
      let dy = ay - hy;
      let dist = Math.hypot(dx, dy) || 1;
      const max = l1 + l2 - 0.5;
      if (dist > max) {
        dx = (dx / dist) * max;
        dy = (dy / dist) * max;
        dist = max;
      }
      const min = Math.abs(l1 - l2) + 0.5;
      if (dist < min) {
        dx = (dx / dist) * min;
        dy = (dy / dist) * min;
        dist = min;
      }
      const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
      const hh = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const mx = hx + (dx / dist) * a;
      const my = hy + (dy / dist) * a;
      const px = -dy / dist;
      const py = dx / dist;
      const k1 = [mx + px * hh, my + py * hh];
      const k2 = [mx - px * hh, my - py * hh];
      const farFromBody = (k: number[]) => Math.hypot(k[0] - bx, k[1] - by);
      return { knee: farFromBody(k1) > farFromBody(k2) ? k1 : k2, ankle: [hx + dx, hy + dy] };
    };

    const stroke = (x1: number, y1: number, x2: number, y2: number, width: number, color: string) => {
      // A soft glow and a dark underlay keep thin legs readable over bright and dark parts of the page alike.
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(34, 211, 238, 0.14)";
      ctx.lineWidth = width + 6 * scale;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(2, 8, 14, 0.85)";
      ctx.lineWidth = width + 2.2 * scale;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      const inPhase = (now - phaseAt) / 1000;

      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const targetY = h * 0.4;
      // How fast the ground moves under the spider. Drives the step rhythm in every phase.
      let gaitSpeed = 0;

      if (phase === "enter") {
        bodyY = -120 + (targetY + 120) * easeOut(clamp(inPhase / 1.1, 0, 1));
        gaitSpeed = 150;
        if (inPhase >= 1.1) setPhase("crawl");
      } else if (phase === "crawl") {
        const remaining = maxScroll - scrollPos;
        // Cruising speed is capped so the legs never need to beat faster than a spider plausibly can.
        const cruise = clamp(maxScroll / 18, 260, 560 * scale);
        const ramp = easeInOut(clamp(inPhase / 1.6, 0, 1));
        const slow = clamp(remaining * 2.4 + 30, 0, cruise);
        speed = Math.min(cruise * ramp, slow);
        scrollPos = Math.min(maxScroll, scrollPos + speed * dt);
        window.scrollTo({ top: scrollPos, behavior: "instant" });
        bodyY = targetY + Math.sin(elapsed * 1.5) * 6 * scale;
        gaitSpeed = Math.max(speed, 70);
        if (remaining <= 0.5) setPhase("exit");
      } else if (phase === "exit") {
        exitVel += 420 * dt;
        bodyY += exitVel * dt;
        gaitSpeed = 130 + exitVel;
        if (bodyY > h + 160) finish();
      } else {
        // Turn around, then scramble up the thread.
        facing = Math.min(Math.PI, facing + dt * 14);
        exitVel += 1100 * dt;
        bodyY -= exitVel * dt * (facing > 2.4 ? 1 : 0.15);
        gaitSpeed = 420;
        if (bodyY < -170) finish();
      }

      // Stride grows with speed up to a limit; the cadence then follows from how fast the ground moves.
      const strideBody = clamp(gaitSpeed / (3.2 * scale), 18, 66);
      const cadence = (gaitSpeed * DUTY) / (strideBody * scale);
      gait += cadence * dt;

      // The spider wanders left and right a little and leans into each turn.
      const amp = w * (w < 700 ? 0.12 : 0.16);
      const wander = Math.sin(elapsed * 0.5);
      const lateralVel = Math.cos(elapsed * 0.5) * 0.5 * amp;
      const lean = -Math.atan2(lateralVel, Math.max(180, speed + 160)) * (phase === "leave" ? 0.3 : 1);
      const sway = Math.sin(gait * Math.PI * 2);
      const bodyX = w * 0.5 + wander * amp + sway * 2.4 * scale;
      const ang = lean + facing + sway * 0.035;

      ctx.clearRect(0, 0, w, h);

      // Silk thread: from the abdomen while heading down, from the spider itself while climbing back.
      const [tx, ty] = rot(0, -24 * scale, ang);
      const anchorX = facing > 1.5 ? bodyX : bodyX + tx;
      const anchorY = facing > 1.5 ? bodyY : bodyY + ty;
      ctx.strokeStyle = "rgba(190, 240, 255, 0.55)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.quadraticCurveTo(anchorX + Math.sin(elapsed * 1.3) * 9, anchorY * 0.5, bodyX - lean * 140, -20);
      ctx.stroke();

      // ── Legs
      LEGS.forEach((leg, li) => {
        ([-1, 1] as const).forEach((side) => {
          const group = (li + (side === 1 ? 1 : 0)) % 2;
          const p = (((gait + group * 0.5) % 1) + 1) % 1;
          let fwd: number;
          let lift = 0;
          if (p < DUTY) {
            // Planted: the foot slides back relative to the body at exactly the page's speed.
            fwd = strideBody / 2 - strideBody * (p / DUTY);
          } else {
            const v = (p - DUTY) / (1 - DUTY);
            fwd = -strideBody / 2 + strideBody * easeInOut(v);
            lift = Math.sin(Math.PI * v);
          }

          const hipLocal = rot(side * leg.hip[0] * scale, leg.hip[1] * scale, ang);
          const footLocal = rot((side * leg.rest[0] + side * lift * 7) * scale, (leg.rest[1] + fwd) * scale, ang);
          const hx = bodyX + hipLocal[0];
          const hy = bodyY + hipLocal[1];
          const fx = bodyX + footLocal[0];
          const fy = bodyY + footLocal[1];

          // The ankle sits a short tarsus length in from the tip, so the last segment angles down to the ground.
          const inX = bodyX - fx;
          const inY = bodyY - fy;
          const inLen = Math.hypot(inX, inY) || 1;
          const ax = fx + (inX / inLen) * TARSUS * scale;
          const ay = fy + (inY / inLen) * TARSUS * scale;

          const { knee, ankle } = solve(hx, hy, ax, ay, bodyX, bodyY, L1 * scale, L2 * scale);
          stroke(hx, hy, knee[0], knee[1], 4.4 * scale, "#0d7a92");
          stroke(knee[0], knee[1], ankle[0], ankle[1], 3.1 * scale, "#18a8c2");
          stroke(ankle[0], ankle[1], fx, fy, 1.9 * scale, "#6fdcf0");

          ctx.fillStyle = "#a8f3ff";
          ctx.beginPath();
          ctx.arc(knee[0], knee[1], 2.6 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = lift > 0.05 ? "#ffffff" : "#6fdcf0";
          ctx.beginPath();
          ctx.arc(fx, fy, (1.5 + lift * 0.8) * scale, 0, Math.PI * 2);
          ctx.fill();
        });
      });

      // ── Body, with its head toward the direction of travel
      ctx.save();
      ctx.translate(bodyX, bodyY);
      ctx.rotate(ang);
      ctx.scale(scale, scale);

      const abd = ctx.createRadialGradient(-4, -26, 2, 0, -22, 24);
      abd.addColorStop(0, "#14394a");
      abd.addColorStop(0.55, "#071a26");
      abd.addColorStop(1, "#02070d");
      ctx.fillStyle = abd;
      ctx.strokeStyle = "rgba(34, 211, 238, 0.6)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, -22, 15.5, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(239, 35, 60, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, -22, 5.2, 0, Math.PI * 2);
      ctx.moveTo(0, -31);
      ctx.lineTo(0, -13);
      ctx.moveTo(-9, -22);
      ctx.lineTo(9, -22);
      ctx.stroke();

      const head = ctx.createRadialGradient(-3, 2, 1, 0, 6, 12);
      head.addColorStop(0, "#1d4b5e");
      head.addColorStop(1, "#04101a");
      ctx.fillStyle = head;
      ctx.strokeStyle = "rgba(34, 211, 238, 0.65)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, 6, 9.5, 11.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#9ff3ff";
      [
        [-3.6, 12],
        [3.6, 12],
        [-6, 9],
        [6, 9],
      ].forEach(([ex, ey], i) => {
        ctx.beginPath();
        ctx.arc(ex, ey, i < 2 ? 1.7 : 1.2, 0, Math.PI * 2);
        ctx.fill();
      });
      // Pedipalps and fangs
      ctx.strokeStyle = "#18a8c2";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6.5, 14);
      ctx.lineTo(-8.5, 21);
      ctx.moveTo(6.5, 14);
      ctx.lineTo(8.5, 21);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-2.4, 17);
      ctx.lineTo(-2.8, 22);
      ctx.moveTo(2.4, 17);
      ctx.lineTo(2.8, 22);
      ctx.stroke();
      ctx.restore();
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      events.forEach((ev) => window.removeEventListener(ev, interrupt));
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", zIndex: 1200, pointerEvents: "none" }}
    />
  );
}
