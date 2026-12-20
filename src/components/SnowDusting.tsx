"use client";

import { useEffect, useRef } from "react";

/**
 * Reactive snow dusting.
 *
 * A single fixed, viewport-sized canvas sits above the page with
 * `pointer-events: none`, so nothing is blocked. It draws a thin ridge of snow
 * on the top edge of every element marked `data-snow`, and brushes it off when
 * the pointer passes over that edge. Brushed snow falls as a few flakes and
 * slowly settles back a while later.
 *
 * - Never covers text: the ridge is ~2–4px tall and sits on the top border.
 * - Reduced motion: static ridge, no falling flakes, no brushing, no loop.
 * - The draw loop only runs while flakes are in the air.
 */

const BRUSH_RADIUS = 26;
const REGROW_AFTER_MS = 9000;
const REGROW_SPREAD_MS = 3500;
const MAX_DPR = 1.5;
const PARTICLE_SPACING = 8;
const CORNER_INSET = 22;

interface SnowParticle {
  /** 0..1 position along the straight part of the top edge. */
  offset: number;
  /** Height factor for this lump of snow. */
  bump: number;
  /** 1 = settled, 0 = brushed off. */
  depth: number;
  /** When the particle was brushed off, or null while settled. */
  goneAt: number | null;
}

interface SnowTarget {
  el: HTMLElement;
  rect: DOMRect;
  inset: number;
  particles: SnowParticle[];
  seed: number;
}

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  born: number;
  ttl: number;
}

function seededRandom(seed: number) {
  let value = (seed * 2654435761) >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function SnowDusting() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvasNode = canvasRef.current;
    if (!canvasNode) return;
    const drawing = canvasNode.getContext("2d");
    if (!drawing) return;
    // Non-null aliases, so the nested draw functions keep the narrowed types.
    const canvas: HTMLCanvasElement = canvasNode;
    const ctx: CanvasRenderingContext2D = drawing;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = motionQuery.matches;

    let width = 0;
    let height = 0;
    /** Bottom edge of the sticky header. Edges hidden behind it are not drawn. */
    let topGuard = 0;
    let elements: HTMLElement[] = [];
    let targets: SnowTarget[] = [];
    let flakes: Flake[] = [];
    let seedCounter = 0;
    let loopRaf = 0;
    let drawRaf = 0;
    let running = false;
    let lastFrame = 0;
    let regrowTimer = 0;
    let disposed = false;

    function makeParticles(count: number, seed: number, previous: SnowParticle[] = []): SnowParticle[] {
      const rnd = seededRandom(seed);
      return Array.from({ length: count }, (_, index) => {
        const bump = 2.2 + rnd() * 4.2;
        const old = previous[index];
        return old
          ? { ...old, offset: index / Math.max(count - 1, 1), bump: old.bump || bump }
          : { offset: index / Math.max(count - 1, 1), bump, depth: 1, goneAt: null };
      });
    }

    function collectElements() {
      const occluder = document.querySelector<HTMLElement>("[data-snow-occluder]");
      topGuard = 0; void occluder;
      elements = Array.from(document.querySelectorAll<HTMLElement>("[data-snow]"));
      const nextTargets: SnowTarget[] = [];
      for (const el of elements) {
        const r0 = el.getBoundingClientRect();
        const rect = new DOMRect(r0.left + window.scrollX, r0.top + window.scrollY, r0.width, r0.height);
        if (rect.width < 40) continue;
        const existing = targets.find((target) => target.el === el);
        const inset = Math.min(CORNER_INSET, rect.width * 0.25);
        const straight = Math.max(0, rect.width - inset * 2 - 8);
        const count = Math.max(2, Math.floor(straight / PARTICLE_SPACING) + 1);
        const seed = existing?.seed ?? (seedCounter += 1) * 7919 + 13;
        const particles =
          existing && existing.particles.length === count
            ? existing.particles
            : makeParticles(count, seed, existing?.particles);
        nextTargets.push({ el, rect, inset, particles, seed });
      }
      targets = nextTargets;
    }

    function refreshRects() {
      for (const target of targets) {
        const r = target.el.getBoundingClientRect();
        target.rect = new DOMRect(r.left + window.scrollX, r.top + window.scrollY, r.width, r.height);
      }
    }

    function resizeCanvas() {
      width = document.documentElement.clientWidth;
      height = Math.max(document.documentElement.scrollHeight, window.innerHeight);
      canvas.style.height = `${height}px`;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /* ---------- Drawing ---------- */

    function draw(now: number) {
      ctx.clearRect(0, 0, width, height);

      for (const target of targets) {
        const top = target.rect.top;
        // Off-screen, or tucked behind the sticky header: nothing to draw.
        if (target.rect.bottom < -8 || top > height + 8 || top < topGuard) continue;
        const x0 = target.rect.left + target.inset;
        const x1 = target.rect.right - target.inset;
        if (x1 - x0 < 8) continue;

        const baseY = top + 3;
        ctx.beginPath();
        ctx.moveTo(x0, baseY);
        ctx.lineTo(x0, top - 0.3);
        let prevX = x0;
        for (const particle of target.particles) {
          const px = x0 + (x1 - x0) * particle.offset;
          // depth 0 leaves the edge almost clear; depth 1 gives a lump 1.7–4.1px tall.
          const peak = top - particle.depth * (1.6 + particle.bump);
          ctx.quadraticCurveTo((prevX + px) / 2, peak, px, peak);
          prevX = px;
        }
        ctx.lineTo(x1, top - 0.3);
        ctx.lineTo(x1, baseY);
        ctx.closePath();

        const gradient = ctx.createLinearGradient(0, top - 9, 0, baseY);
        gradient.addColorStop(0, "rgba(255,255,255,0.98)");
        gradient.addColorStop(0.55, "rgba(244,249,253,0.96)");
        gradient.addColorStop(1, "rgba(204,221,238,0.95)");
        ctx.fillStyle = gradient;
        ctx.fill();

        // A soft cool edge underneath, so the snow still reads on warm paper-white cards.
        ctx.fillStyle = "rgba(19,41,61,0.22)";
        ctx.fillRect(x0, baseY, x1 - x0, 2);
      }

      for (const flake of flakes) {
        const progress = Math.min(1, (now - flake.born) / flake.ttl);
        ctx.globalAlpha = 0.95 * (1 - progress * progress);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.r * (1 - progress * 0.35), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.5 * (1 - progress);
        ctx.strokeStyle = "#b9cee2";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    /* ---------- Falling flakes after a brush ---------- */

    function frame(now: number) {
      loopRaf = 0;
      const dt = Math.min(Math.max(now - lastFrame, 0) / 1000, 0.05);
      lastFrame = now;

      const alive: Flake[] = [];
      for (const flake of flakes) {
        if (now - flake.born >= flake.ttl) continue;
        flake.vy += 900 * dt;
        flake.x += flake.vx * dt;
        flake.y += flake.vy * dt;
        alive.push(flake);
      }
      flakes = alive;

      refreshRects();
      draw(now);

      if (flakes.length > 0) loopRaf = window.requestAnimationFrame(frame);
      else running = false;
    }

    function ensureLoop() {
      if (running || reduceMotion || disposed) return;
      running = true;
      lastFrame = performance.now();
      loopRaf = window.requestAnimationFrame(frame);
    }

    function stopLoop() {
      running = false;
      if (loopRaf) window.cancelAnimationFrame(loopRaf);
      loopRaf = 0;
      flakes = [];
    }

    /** One-off redraw after scroll, resize or late layout changes. */
    function requestDraw() {
      if (reduceMotion) {
        if (drawRaf) return;
        drawRaf = window.requestAnimationFrame(() => {
          drawRaf = 0;
          collectElements();
          draw(performance.now());
        });
        return;
      }
      if (running || drawRaf) return;
      drawRaf = window.requestAnimationFrame(() => {
        drawRaf = 0;
        if (!running) {
          collectElements();
          draw(performance.now());
        }
      });
    }

    /* ---------- Brushing ---------- */

    function regrowDue() {
      regrowTimer = 0;
      if (disposed || reduceMotion) return;
      const now = performance.now();
      let nextDue = Number.POSITIVE_INFINITY;
      let changed = false;
      for (const target of targets) {
        for (const particle of target.particles) {
          if (particle.goneAt === null) continue;
          const due = particle.goneAt + REGROW_AFTER_MS + (particle.bump % 1) * REGROW_SPREAD_MS + (particle.bump * 0.37);
          if (now >= due) {
            particle.depth = 1;
            particle.goneAt = null;
            changed = true;
          } else if (due < nextDue) {
            nextDue = due;
          }
        }
      }
      if (changed && targets.length > 0) {
        refreshRects();
        draw(now);
      }
      if (nextDue < Number.POSITIVE_INFINITY) {
        regrowTimer = window.setTimeout(regrowDue, Math.max(60, nextDue - now + 40));
      }
    }

    function scheduleRegrow() {
      if (disposed || reduceMotion) return;
      let earliest = Number.POSITIVE_INFINITY;
      for (const target of targets) {
        for (const particle of target.particles) {
          if (particle.goneAt === null) continue;
          const due = particle.goneAt + REGROW_AFTER_MS + (particle.bump % 1) * REGROW_SPREAD_MS;
          if (due < earliest) earliest = due;
        }
      }
      if (earliest === Number.POSITIVE_INFINITY) return;
      if (regrowTimer) window.clearTimeout(regrowTimer);
      regrowTimer = window.setTimeout(regrowDue, Math.max(60, earliest - performance.now() + 40));
    }

    function brush(clientX: number, clientY: number) {
      if (reduceMotion || disposed) return;
      const now = performance.now();
      let hit = false;

      for (const target of targets) {
        const top = target.rect.top;
        // Only the visible top edge responds, so the rest of the page is untouched.
        if (top < topGuard) continue;
        if (clientY < top - 10 || clientY > top + 22) continue;
        if (clientX < target.rect.left || clientX > target.rect.right) continue;

        const x0 = target.rect.left + target.inset;
        const x1 = target.rect.right - target.inset;
        for (const particle of target.particles) {
          if (particle.depth <= 0) continue;
          const sx = x0 + (x1 - x0) * particle.offset;
          const distance = Math.abs(sx - clientX);
          if (distance > BRUSH_RADIUS) continue;

          particle.depth = 0;
          particle.goneAt = now;
          hit = true;

          const drop = 1 + (Math.random() < 0.45 ? 1 : 0);
          for (let i = 0; i < drop; i += 1) {
            flakes.push({
              x: sx + (Math.random() - 0.5) * 6,
              y: top - 1.5,
              vx: (sx - clientX) * 5 + (Math.random() - 0.5) * 36,
              vy: -24 + Math.random() * 46,
              r: 2 + Math.random() * 1.8,
              born: now,
              ttl: 560 + Math.random() * 280,
            });
          }
        }
      }

      if (hit) {
        scheduleRegrow();
        ensureLoop();
      }
    }

    /* ---------- Listeners ---------- */

    function onPointerMove(event: PointerEvent) {
      brush(event.clientX + window.scrollX, event.clientY + window.scrollY);
    }
    function onPointerDown(event: PointerEvent) {
      brush(event.clientX + window.scrollX, event.clientY + window.scrollY);
    }
    function onScroll() {
      // Canvas is document-sized and scrolls with the page, so snow stays
      // glued to components with zero redraw. Only grow if page got taller.
      if (document.documentElement.scrollHeight > height) { resizeCanvas(); collectElements(); draw(performance.now()); }
    }
    function onResize() {
      resizeCanvas();
      collectElements();
      draw(performance.now());
    }
    function onVisibilityChange() {
      if (document.hidden) stopLoop();
    }
    function onMotionChange() {
      reduceMotion = motionQuery.matches;
      if (reduceMotion) {
        stopLoop();
        setBrushListeners(false);
        refreshRects();
        draw(performance.now());
      } else {
        setBrushListeners(true);
        requestDraw();
      }
    }
    function setBrushListeners(enabled: boolean) {
      const method = enabled ? "addEventListener" : "removeEventListener";
      window[method]("pointermove", onPointerMove as EventListener, { passive: true } as AddEventListenerOptions);
      window[method]("pointerdown", onPointerDown as EventListener, { passive: true } as AddEventListenerOptions);
    }

    resizeCanvas();
    collectElements();
    draw(performance.now());

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibilityChange);
    motionQuery.addEventListener("change", onMotionChange);
    if (!reduceMotion) setBrushListeners(true);

    // Web fonts arriving can nudge layout; redraw once they are ready.
    document.fonts?.ready.then(() => {
      if (!disposed) requestDraw();
    });

    /* ---------- Teardown ---------- */

    return () => {
      disposed = true;
      stopLoop();
      if (drawRaf) window.cancelAnimationFrame(drawRaf);
      if (regrowTimer) window.clearTimeout(regrowTimer);
      setBrushListeners(false);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-[60]" style={{width:"100%"}} />;
}
