"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Physically simulated snow dusting on a document-sized `absolute` canvas.
 *
 * Why document-sized `position: absolute` instead of `position: fixed`?
 * A fixed canvas repaints in viewport space and lags behind momentum/compositor
 * scrolling, making snow visibly slide off card borders. Sitting in document
 * coordinates (`position: absolute; top: 0; left: 0`) locks every snow ridge
 * pixel-for-pixel to its card edge at every scroll speed, and naturally scrolls
 * beneath the `z-50` sticky header.
 *
 * Physics:
 * - Each `[data-snow]` element gets a 1D heightmap ridge (4px cells) with
 *   natural multi-octave drift heights (5–10px peaks, soft corner tapers).
 * - Angle-of-repose relaxation transfers excess snow downhill between adjacent
 *   cells so brushed gaps slump naturally instead of leaving hard notches.
 * - Ambient falling flakes experience gravity, air drag, oscillating wind and
 *   sinusoidal turbulence, and actually deposit volume into heightmaps on impact.
 * - Pointer movement brushes snow off edges into real falling particles that
 *   inherit pointer velocity, scatter, fall under gravity, and can settle on
 *   lower `[data-snow]` elements.
 * - Brushed cells slowly replenish back toward their natural drift profile.
 * - Reduced motion draws one crisp static pass with no loop or brush listeners.
 */

const CELL_WIDTH = 4;
const CORNER_INSET = 18;
const MAX_DPR = 1.5;
const MAX_CANVAS_PIXELS = 8192;

const MIN_RIDGE = 3.2;
const MAX_RIDGE = 10.2;
const MAX_SLOPE_PER_CELL = 1.25;
const RELAX_RATE = 0.22;

const BRUSH_RADIUS = 44;
const BRUSH_BAND_ABOVE = 16;
const BRUSH_BAND_BELOW = 20;

const REGROW_DELAY_MS = 6000;
const REGROW_SPEED = 0.35; // px per second once regrowth starts

const GRAVITY = 560; // px/s² for brushed clumps
const MAX_DISPLACED = 220;
const VIEWPORT_BUFFER = 260;

interface SnowSurface {
  el: HTMLElement;
  /** Document-space straight-edge bounds (after corner inset). */
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  width: number;
  height: Float32Array;
  rest: Float32Array;
  /** Timestamp when each cell was last disturbed by the pointer. */
  disturbedAt: Float64Array;
  seed: number;
  sparkleIndices: number[];
}

interface FallingFlake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  phase: number;
  freq: number;
  alpha: number;
  /** True for snow brushed off a card (heavier, faster, can settle on lower cards). */
  displaced: boolean;
  life: number;
  maxLife: number;
}

function makeRandom(seed: number) {
  let state = (seed * 2654435761 + 1013904223) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function buildRestProfile(count: number, seed: number): { rest: Float32Array; sparkleIndices: number[] } {
  const rnd = makeRandom(seed);
  const rest = new Float32Array(count);
  const phase1 = rnd() * Math.PI * 2;
  const phase2 = rnd() * Math.PI * 2;
  const phase3 = rnd() * Math.PI * 2;
  const freq1 = 2.1 + rnd() * 1.4;
  const freq2 = 5.0 + rnd() * 2.5;
  const windBias = (rnd() - 0.5) * 0.35;
  const baseScale = 0.78 + rnd() * 0.34;
  const sparkleIndices: number[] = [];

  for (let i = 0; i < count; i += 1) {
    const t = count <= 1 ? 0.5 : i / (count - 1);
    // Smooth cosine taper over the outer 12% so snow melts naturally into rounded corners.
    const edgeDist = Math.min(t, 1 - t);
    const taper = edgeDist >= 0.1 ? 1 : Math.sin((edgeDist / 0.1) * (Math.PI / 2));

    // Multi-octave drift waves for organic fluffy lumps (5–10px peaks).
    const wave1 = Math.sin(t * Math.PI * freq1 + phase1) * 0.5 + 0.5;
    const wave2 = Math.sin(t * Math.PI * freq2 + phase2) * 0.5 + 0.5;
    const wave3 = Math.sin(t * Math.PI * 11 + phase3) * 0.5 + 0.5;
    const bias = 1 + windBias * (t - 0.5);

    const raw = (MIN_RIDGE + (wave1 * 3.8 + wave2 * 2.1 + wave3 * 0.9)) * baseScale * bias;
    rest[i] = Math.min(MAX_RIDGE, Math.max(0.8, raw)) * taper;

    if (t > 0.12 && t < 0.88 && rnd() < 0.045) {
      sparkleIndices.push(i);
    }
  }

  return { rest, sparkleIndices };
}

export function SnowDusting() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    const canvasNode = canvasRef.current;
    if (!canvasNode) return;
    const drawing = canvasNode.getContext("2d");
    if (!drawing) return;
    const canvas: HTMLCanvasElement = canvasNode;
    const ctx: CanvasRenderingContext2D = drawing;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = motionQuery.matches;

    let docW = 0;
    let docH = 0;
    let renderH = 0;
    let dpr = 1;
    let surfaces: SnowSurface[] = [];
    let ambientFlakes: FallingFlake[] = [];
    let displacedFlakes: FallingFlake[] = [];
    let seedCounter = 1;

    let lastPointerX = 0;
    let lastPointerY = 0;
    let hasPointer = false;

    let rafId = 0;
    let resizeRaf = 0;
    let lastTime = 0;
    let elapsed = 0;
    let disposed = false;
    let running = false;

    /* ---------- Geometry & document sizing ---------- */

    function measureDocument() {
      const root = document.documentElement;
      const body = document.body;
      const nextW = Math.max(1, root.clientWidth);
      const nextH = Math.max(
        1,
        Math.ceil(Math.max(root.scrollHeight, body.scrollHeight, root.clientHeight, window.innerHeight)),
      );

      // Keep canvas backing store within safe GPU texture limits on very tall pages.
      const baseDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const nextDpr = Math.max(1, Math.min(baseDpr, MAX_CANVAS_PIXELS / Math.max(nextH, 1)));
      const nextRenderH = Math.min(nextH, Math.floor(MAX_CANVAS_PIXELS / nextDpr));

      const changed = nextW !== docW || nextRenderH !== renderH || Math.abs(nextDpr - dpr) > 0.01;
      docW = nextW;
      docH = nextH;
      renderH = nextRenderH;
      dpr = nextDpr;

      if (changed) {
        canvas.style.width = `${docW}px`;
        canvas.style.height = `${renderH}px`;
        canvas.width = Math.max(1, Math.round(docW * dpr));
        canvas.height = Math.max(1, Math.round(renderH * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return changed;
    }

    function collectSurfaces() {
      const scrollX = window.scrollX;
      const scrollY = window.scrollY;
      const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-snow]"));
      const previousByEl = new Map<HTMLElement, SnowSurface>();
      for (const surface of surfaces) previousByEl.set(surface.el, surface);

      const next: SnowSurface[] = [];
      for (const el of nodes) {
        // Never attach document-space snow to a sticky/fixed element or its children.
        if (el.closest("[data-snow-occluder]")) continue;

        const rect = el.getBoundingClientRect();
        if (rect.width < 48 || rect.height < 24) continue;
        // Skip hidden / collapsed elements.
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") continue;

        const radius = parseFloat(style.borderTopLeftRadius) || 0;
        const inset = Math.min(CORNER_INSET, Math.max(8, radius * 0.65), rect.width * 0.16);
        const x0 = rect.left + scrollX + inset;
        const x1 = rect.right + scrollX - inset;
        const width = x1 - x0;
        if (width < 20) continue;

        const top = rect.top + scrollY;
        const bottom = rect.bottom + scrollY;
        const count = Math.max(6, Math.floor(width / CELL_WIDTH) + 1);

        const prev = previousByEl.get(el);
        if (prev && prev.height.length === count) {
          prev.x0 = x0;
          prev.x1 = x1;
          prev.top = top;
          prev.bottom = bottom;
          prev.width = width;
          next.push(prev);
        } else {
          const seed = prev?.seed ?? (seedCounter += 1) * 7919 + 31;
          const { rest, sparkleIndices } = buildRestProfile(count, seed);
          const height = new Float32Array(rest);
          const disturbedAt = new Float64Array(count);
          next.push({ el, x0, x1, top, bottom, width, height, rest, disturbedAt, seed, sparkleIndices });
        }
      }

      // Sort top-to-bottom so collision checks are predictable.
      next.sort((a, b) => a.top - b.top);
      surfaces = next;
    }

    function refreshSurfacePositions() {
      const scrollX = window.scrollX;
      const scrollY = window.scrollY;
      for (const surface of surfaces) {
        const rect = surface.el.getBoundingClientRect();
        const radius = parseFloat(window.getComputedStyle(surface.el).borderTopLeftRadius) || 0;
        const inset = Math.min(CORNER_INSET, Math.max(8, radius * 0.65), rect.width * 0.16);
        surface.x0 = rect.left + scrollX + inset;
        surface.x1 = rect.right + scrollX - inset;
        surface.width = surface.x1 - surface.x0;
        surface.top = rect.top + scrollY;
        surface.bottom = rect.bottom + scrollY;
      }
    }

    /* ---------- Ambient snowfall seeding ---------- */

    function spawnAmbientFlake(randomY: boolean): FallingFlake {
      const vw = Math.max(320, docW);
      const viewTop = window.scrollY;
      const viewH = window.innerHeight;
      const radius = 1.2 + Math.random() * 2.4;
      const mass = 0.65 + (radius - 1.2) * 0.55;
      return {
        x: Math.random() * vw,
        y: randomY ? viewTop - 60 + Math.random() * (viewH + 100) : viewTop - 20 - Math.random() * 80,
        vx: (Math.random() - 0.5) * 14,
        vy: 34 + mass * 34 + Math.random() * 16,
        radius,
        mass,
        phase: Math.random() * Math.PI * 2,
        freq: 0.9 + Math.random() * 1.4,
        alpha: 0.62 + Math.random() * 0.34,
        displaced: false,
        life: 0,
        maxLife: 18,
      };
    }

    function seedAmbientFlakes() {
      const targetCount = docW < 640 ? 28 : 48;
      ambientFlakes = [];
      for (let i = 0; i < targetCount; i += 1) {
        ambientFlakes.push(spawnAmbientFlake(true));
      }
    }

    /* ---------- Heightmap physics ---------- */

    function depositSnow(surface: SnowSurface, docX: number, amount: number) {
      const count = surface.height.length;
      if (count < 2) return;
      const u = (docX - surface.x0) / surface.width;
      const idx = Math.round(u * (count - 1));
      const kernel: [number, number][] = [
        [-1, 0.25],
        [0, 0.55],
        [1, 0.25],
      ];
      for (const [offset, weight] of kernel) {
        const k = idx + offset;
        if (k < 0 || k >= count) continue;
        // Never pile taller than MAX_RIDGE + small mound headroom, and keep tapered ends gentle.
        const maxAtCell = Math.max(surface.rest[k] * 1.35, Math.min(MAX_RIDGE + 2.5, surface.rest[k] + 2.5));
        surface.height[k] = Math.min(maxAtCell, surface.height[k] + amount * weight);
      }
    }

    function stepSurfacePhysics(surface: SnowSurface, dt: number, now: number) {
      const h = surface.height;
      const rest = surface.rest;
      const disturbed = surface.disturbedAt;
      const n = h.length;

      // 1) Gentle snowfall regrowth back toward natural resting drift profile.
      for (let i = 0; i < n; i += 1) {
        if (h[i] < rest[i]) {
          const since = now - disturbed[i];
          if (since > REGROW_DELAY_MS) {
            const ramp = Math.min(1, (since - REGROW_DELAY_MS) / 2500);
            h[i] = Math.min(rest[i], h[i] + REGROW_SPEED * ramp * dt);
          }
        } else if (h[i] > rest[i] * 1.04) {
          // Very slight settling / compaction of fresh mounds over time.
          h[i] = Math.max(rest[i], h[i] - 0.12 * dt);
        }
      }

      // 2) Angle-of-repose relaxation (snow slides downhill into adjacent cells).
      // Alternating sweep direction avoids directional bias.
      const forward = Math.floor(elapsed * 30) % 2 === 0;
      if (forward) {
        for (let i = 0; i < n - 1; i += 1) {
          const diff = h[i] - h[i + 1];
          if (Math.abs(diff) > MAX_SLOPE_PER_CELL) {
            const transfer = (diff - Math.sign(diff) * MAX_SLOPE_PER_CELL) * RELAX_RATE;
            h[i] -= transfer;
            h[i + 1] += transfer;
          }
        }
      } else {
        for (let i = n - 2; i >= 0; i -= 1) {
          const diff = h[i] - h[i + 1];
          if (Math.abs(diff) > MAX_SLOPE_PER_CELL) {
            const transfer = (diff - Math.sign(diff) * MAX_SLOPE_PER_CELL) * RELAX_RATE;
            h[i] -= transfer;
            h[i + 1] += transfer;
          }
        }
      }
    }

    /* ---------- Pointer brush ---------- */

    function brush(docX: number, docY: number, velX: number, velY: number) {
      if (reduceMotion || disposed) return;
      const now = performance.now();

      for (const surface of surfaces) {
        if (docY < surface.top - BRUSH_BAND_ABOVE || docY > surface.top + BRUSH_BAND_BELOW) continue;
        if (docX < surface.x0 - BRUSH_RADIUS || docX > surface.x1 + BRUSH_RADIUS) continue;

        const h = surface.height;
        const n = h.length;
        const speed = Math.hypot(velX, velY);
        const strength = Math.min(1, 0.35 + speed / 600);

        for (let i = 0; i < n; i += 1) {
          const px = surface.x0 + (i / (n - 1)) * surface.width;
          const dist = Math.abs(px - docX);
          if (dist > BRUSH_RADIUS || h[i] < 0.35) continue;

          const falloff = 1 - dist / BRUSH_RADIUS;
          const smooth = falloff * falloff * (3 - 2 * falloff);
          const removed = Math.min(h[i], h[i] * smooth * (0.48 + 0.42 * strength));
          if (removed < 0.12) continue;

          h[i] -= removed;
          surface.disturbedAt[i] = now;

          // Emit real falling snow particles proportional to removed volume.
          if (displacedFlakes.length < MAX_DISPLACED && Math.random() < Math.min(0.85, removed * 0.28 + 0.12)) {
            const spawnCount = removed > 2.2 ? 2 : 1;
            for (let s = 0; s < spawnCount; s += 1) {
              if (displacedFlakes.length >= MAX_DISPLACED) break;
              const radius = 1.4 + Math.random() * 2.2;
              displacedFlakes.push({
                x: px + (Math.random() - 0.5) * 6,
                y: surface.top - h[i] - 1,
                vx: Math.max(-220, Math.min(220, velX * 0.38)) + (px - docX) * 2.4 + (Math.random() - 0.5) * 48,
                vy: Math.min(40, velY * 0.18) - (42 + Math.random() * 72),
                radius,
                mass: 0.7 + radius * 0.3,
                phase: Math.random() * Math.PI * 2,
                freq: 1.5 + Math.random() * 1.5,
                alpha: 0.94,
                displaced: true,
                life: 0,
                maxLife: 2.2 + Math.random() * 1.1,
              });
            }
          }
        }
      }
    }

    /* ---------- Drawing ---------- */

    function drawSurface(surface: SnowSurface) {
      const { x0, x1, top, width, height: h, sparkleIndices } = surface;
      const n = h.length;
      if (n < 2 || top > renderH + 16 || top < -30) return;

      // Check if there is any snow left on this surface to avoid empty paths.
      let maxH = 0;
      for (let i = 0; i < n; i += 1) {
        if (h[i] > maxH) maxH = h[i];
      }
      if (maxH < 0.25) return;

      const step = width / (n - 1);
      const baseY = top + 2.2;

      // 1) Soft contact shadow underneath so the ridge sits firmly on white or dark cards.
      ctx.beginPath();
      ctx.moveTo(x0, baseY + 1);
      for (let i = 0; i < n; i += 1) {
        const px = x0 + i * step;
        const depth = Math.min(2.6, h[i] * 0.42);
        ctx.lineTo(px, baseY + depth);
      }
      ctx.lineTo(x1, baseY + 1);
      ctx.closePath();
      ctx.fillStyle = "rgba(15, 39, 64, 0.16)";
      ctx.fill();

      // 2) Main sculpted snow silhouette using smooth quadratic segments.
      ctx.beginPath();
      ctx.moveTo(x0, baseY);
      ctx.lineTo(x0, top - h[0]);
      for (let i = 0; i < n - 1; i += 1) {
        const xCurr = x0 + i * step;
        const yCurr = top - h[i];
        const xNext = x0 + (i + 1) * step;
        const yNext = top - h[i + 1];
        const midX = (xCurr + xNext) * 0.5;
        const midY = (yCurr + yNext) * 0.5;
        ctx.quadraticCurveTo(xCurr, yCurr, midX, midY);
      }
      ctx.lineTo(x1, top - h[n - 1]);
      ctx.lineTo(x1, baseY);
      ctx.closePath();

      // Strong cool-blue underside shadow gives real fluffy volume on paper-white cards.
      const grad = ctx.createLinearGradient(0, top - maxH - 1, 0, baseY);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.45, "#f0f6fc");
      grad.addColorStop(0.82, "#d0e0ef");
      grad.addColorStop(1, "#adc4da");
      ctx.fillStyle = grad;
      ctx.fill();

      // 3) Crisp crest outline so the snow edge reads cleanly against #e8edf1 frost sky.
      ctx.beginPath();
      ctx.moveTo(x0, top - h[0]);
      for (let i = 0; i < n - 1; i += 1) {
        const xCurr = x0 + i * step;
        const yCurr = top - h[i];
        const xNext = x0 + (i + 1) * step;
        const yNext = top - h[i + 1];
        const midX = (xCurr + xNext) * 0.5;
        const midY = (yCurr + yNext) * 0.5;
        ctx.quadraticCurveTo(xCurr, yCurr, midX, midY);
      }
      ctx.lineTo(x1, top - h[n - 1]);
      ctx.strokeStyle = "rgba(116, 146, 174, 0.72)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // 4) Bright inner top highlight catching the dusk sky.
      ctx.beginPath();
      for (let i = 1; i < n - 2; i += 1) {
        if (h[i] < 1.8) continue;
        const xCurr = x0 + i * step;
        const yCurr = top - h[i] + 1.3;
        if (i === 1 || h[i - 1] < 1.8) ctx.moveTo(xCurr, yCurr);
        else ctx.lineTo(xCurr, yCurr);
      }
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // 5) Subtle crystal sparkles along undisturbed crests.
      ctx.fillStyle = "#ffffff";
      for (const idx of sparkleIndices) {
        if (idx >= n || h[idx] < 3) continue;
        const twinkle = reduceMotion ? 0.85 : 0.45 + 0.55 * (Math.sin(elapsed * 2.2 + idx * 1.7 + surface.seed) * 0.5 + 0.5);
        if (twinkle < 0.78) continue;
        const sx = x0 + idx * step;
        const sy = top - h[idx] + 1.8;
        ctx.globalAlpha = twinkle * 0.9;
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    function drawFlake(flake: FallingFlake) {
      if (flake.y < -12 || flake.y > renderH + 12) return;
      const lifeFade = flake.displaced ? Math.max(0, 1 - flake.life / flake.maxLife) : 1;
      const alpha = flake.alpha * lifeFade;
      if (alpha < 0.04) return;

      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle icy rim makes white flakes visible over light frost backgrounds.
      if (flake.radius >= 1.5) {
        ctx.globalAlpha = alpha * 0.48;
        ctx.strokeStyle = "#8eaec9";
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
    }

    function drawFullStatic() {
      ctx.clearRect(0, 0, docW, renderH);
      for (const surface of surfaces) {
        drawSurface(surface);
      }
    }

    /* ---------- Simulation loop ---------- */

    function updateFlakes(dt: number, viewTop: number, viewBottom: number) {
      // Dynamic wind field: slow breeze + gentle gusts.
      const wind = Math.sin(elapsed * 0.35) * 18 + Math.sin(elapsed * 1.07 + 1.3) * 8;

      // Ambient falling snowflakes
      for (let i = 0; i < ambientFlakes.length; i += 1) {
        const flake = ambientFlakes[i];
        const prevY = flake.y;
        const turbX = Math.sin(elapsed * flake.freq + flake.phase) * 20;
        const targetVx = wind + turbX;
        flake.vx += (targetVx - flake.vx) * Math.min(1, dt * 2.2);
        flake.x += flake.vx * dt;
        flake.y += flake.vy * dt;

        // Horizontal wrap
        if (flake.x < -12) flake.x += docW + 24;
        else if (flake.x > docW + 12) flake.x -= docW + 24;

        // Collision with snow surface top edges (real accumulation!)
        let landed = false;
        for (const surface of surfaces) {
          if (flake.x < surface.x0 || flake.x > surface.x1) continue;
          const surfaceY = surface.top - 3;
          if (prevY <= surfaceY && flake.y >= surfaceY) {
            depositSnow(surface, flake.x, 0.22 + flake.radius * 0.09);
            landed = true;
            break;
          }
        }

        if (landed || flake.y > viewBottom + 90 || flake.y < viewTop - 160) {
          ambientFlakes[i] = spawnAmbientFlake(false);
        }
      }

      // Displaced snow particles (from pointer brush)
      const alive: FallingFlake[] = [];
      for (const flake of displacedFlakes) {
        const prevY = flake.y;
        flake.life += dt;
        if (flake.life >= flake.maxLife) continue;

        flake.vy += GRAVITY * dt;
        flake.vx += (wind * 0.45 - flake.vx * 1.65) * dt;
        flake.x += flake.vx * dt;
        flake.y += flake.vy * dt;

        // Allow brushed snow clumps to land and pile on LOWER cards!
        let settled = false;
        if (flake.vy > 0) {
          for (const surface of surfaces) {
            if (flake.x < surface.x0 || flake.x > surface.x1) continue;
            const impactY = surface.top - 2;
            if (prevY <= impactY && flake.y >= impactY && flake.life > 0.08) {
              depositSnow(surface, flake.x, 0.35 + flake.radius * 0.14);
              settled = true;
              break;
            }
          }
        }

        if (!settled && flake.y < renderH + 40) {
          alive.push(flake);
        }
      }
      displacedFlakes = alive;
    }

    function frame(now: number) {
      rafId = 0;
      if (disposed || !running) return;
      rafId = window.requestAnimationFrame(frame);

      const dt = lastTime ? Math.min(Math.max(now - lastTime, 0) / 1000, 0.05) : 0.016;
      lastTime = now;
      elapsed += dt;

      const viewTop = window.scrollY;
      const viewBottom = viewTop + window.innerHeight;
      const bandTop = Math.max(0, viewTop - VIEWPORT_BUFFER);
      const bandBottom = Math.min(renderH, viewBottom + VIEWPORT_BUFFER);

      updateFlakes(dt, viewTop, viewBottom);

      for (const surface of surfaces) {
        // Always relax/regrow visible surfaces; off-screen surfaces update smoothly when scrolled back.
        if (surface.top >= bandTop - 40 && surface.top <= bandBottom + 40) {
          stepSurfacePhysics(surface, dt, now);
        }
      }

      // Redraw only the viewport band (+/- buffer) on the document-sized canvas.
      // Because the canvas is `position: absolute`, snow outside this band stays
      // crisp and pixel-locked to its card borders during fast scrolling.
      ctx.save();
      ctx.clearRect(0, bandTop, docW, Math.max(0, bandBottom - bandTop));
      ctx.beginPath();
      ctx.rect(0, bandTop, docW, Math.max(0, bandBottom - bandTop));
      ctx.clip();

      for (const surface of surfaces) {
        if (surface.top > bandBottom + 24 || surface.top < bandTop - 24) continue;
        drawSurface(surface);
      }
      for (const flake of ambientFlakes) {
        drawFlake(flake);
      }
      for (const flake of displacedFlakes) {
        drawFlake(flake);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function start() {
      if (running || disposed || reduceMotion || document.hidden) return;
      running = true;
      lastTime = 0;
      rafId = window.requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = 0;
    }

    /* ---------- Sync helpers ---------- */

    function resync(reseedFlakes = false) {
      if (disposed) return;
      const sizeChanged = measureDocument();
      collectSurfaces();
      if (reseedFlakes || (sizeChanged && ambientFlakes.length === 0)) {
        seedAmbientFlakes();
      }
      drawFullStatic();
    }

    function scheduleResync() {
      if (resizeRaf || disposed) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        resync(false);
      });
    }

    /* ---------- Listeners ---------- */

    function onPointerMove(event: PointerEvent) {
      const docX = event.clientX + window.scrollX;
      const docY = event.clientY + window.scrollY;
      const velX = hasPointer ? (docX - lastPointerX) * 28 : 0;
      const velY = hasPointer ? (docY - lastPointerY) * 28 : 0;
      lastPointerX = docX;
      lastPointerY = docY;
      hasPointer = true;
      // Dragging across a ridge brushes snow; stop it also selecting card text.
      if (event.buttons > 0) {
        document.body.classList.add("snow-brushing");
        window.getSelection()?.removeAllRanges();
      }
      brush(docX, docY, velX, velY);
    }

    function onPointerDown(event: PointerEvent) {
      const docX = event.clientX + window.scrollX;
      const docY = event.clientY + window.scrollY;
      lastPointerX = docX;
      lastPointerY = docY;
      hasPointer = true;
      brush(docX, docY, 0, -40);
    }

    function onPointerUp() {
      hasPointer = false;
      document.body.classList.remove("snow-brushing");
    }

    function onVisibilityChange() {
      if (document.hidden) stop();
      else if (!reduceMotion) {
        refreshSurfacePositions();
        start();
      }
    }

    function onMotionChange() {
      reduceMotion = motionQuery.matches;
      setBrushListeners(!reduceMotion);
      if (reduceMotion) {
        stop();
        displacedFlakes = [];
        drawFullStatic();
      } else {
        seedAmbientFlakes();
        start();
      }
    }

    function setBrushListeners(enabled: boolean) {
      const method = enabled ? "addEventListener" : "removeEventListener";
      window[method]("pointermove", onPointerMove as EventListener, { passive: true } as AddEventListenerOptions);
      window[method]("pointerdown", onPointerDown as EventListener, { passive: true } as AddEventListenerOptions);
      window[method]("pointerup", onPointerUp as EventListener, { passive: true } as AddEventListenerOptions);
    }

    // Initial pass + repaint once webfonts settle.
    resync(true);
    document.fonts?.ready.then(() => {
      if (!disposed) resync(false);
    });

    // Observe document height / layout shifts (accordion open, async data load, route render).
    const resizeObserver = new ResizeObserver(scheduleResync);
    resizeObserver.observe(document.documentElement);
    resizeObserver.observe(document.body);

    const mutationObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "childList" || mutation.attributeName === "data-snow") {
          scheduleResync();
          return;
        }
      }
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-snow"] });

    window.addEventListener("resize", scheduleResync);
    document.addEventListener("visibilitychange", onVisibilityChange);
    motionQuery.addEventListener("change", onMotionChange);

    if (!reduceMotion) {
      setBrushListeners(true);
      start();
    }

    /* ---------- Cleanup ---------- */

    return () => {
      disposed = true;
      stop();
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      setBrushListeners(false);
      window.removeEventListener("resize", scheduleResync);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, [pathname]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 z-[40] print:hidden"
    />
  );
}
