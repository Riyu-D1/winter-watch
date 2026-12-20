"use client";

import { useCallback, useEffect, useState, type ComponentType } from "react";
import { HeroStreetIllustration } from "./HeroStreetIllustration";
import type { HeroStreet3DProps } from "./HeroStreet3D";

type Scene3D = ComponentType<HeroStreet3DProps>;

function canUseWebGL(): boolean {
  try {
    const probe = document.createElement("canvas");
    const context = probe.getContext("webgl2") ?? probe.getContext("webgl");
    if (!context) return false;
    // Release the probe context straight away so it doesn't count against the browser's limit.
    const lose = (context as WebGLRenderingContext).getExtension("WEBGL_lose_context");
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function prefersDataSaver(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(connection?.saveData);
}

const COUNTS = [
  { state: "safe", glyph: "✓", label: "Safe", count: 4, color: "#176b4d" },
  { state: "needs_help", glyph: "!", label: "Need help", count: 3, color: "#b42318" },
  { state: "not_checked_in", glyph: "?", label: "Not checked", count: 5, color: "#5c6f82" },
] as const;

/**
 * Landing hero card: a sample street at dusk.
 *
 * The static illustration renders immediately (server-rendered, no layout
 * shift). When WebGL is available, the Three.js scene is imported lazily and
 * fades in over the same box. If WebGL is missing, the chunk fails to load or
 * the context is lost, the illustration simply stays.
 */
export function HeroStreetScene() {
  const [Scene, setScene] = useState<Scene3D | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!canUseWebGL() || prefersDataSaver()) return;

    // Wait a beat so the hero text and buttons paint (and become tappable) first.
    const timer = window.setTimeout(() => {
      import("./HeroStreet3D")
        .then((module) => {
          if (!cancelled) setScene(() => module.default);
        })
        .catch(() => {
          // No 3D for this visit; the illustration is already on screen.
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const handleFail = useCallback(() => setScene(null), []);

  return (
    <div
      data-snow
      className="relative overflow-hidden rounded-[22px] border border-[#1d3e61] bg-navy p-3 text-white shadow-[0_12px_34px_rgba(15,39,64,0.22)] sm:p-4"
    >
      <div className="flex items-center justify-between gap-3 px-1 pb-3 pt-0.5">
        <div>
          <p className="font-display text-xl font-semibold leading-tight">Elm Street</p>
          <p className="mt-0.5 text-[13px] font-semibold leading-5 text-white/75">Demo preview · fictional sample data</p>
        </div>
        <span className="inline-flex items-center gap-2 text-[13px] font-bold text-white/90">
          <span className="live-dot" aria-hidden="true" />
          Live street picture
        </span>
      </div>

      <div className="relative aspect-[2/1] overflow-hidden rounded-[14px] border border-white/10 bg-[#0e2440]">
        <HeroStreetIllustration className="absolute inset-0 h-full w-full" />
        {Scene ? <Scene onFail={handleFail} /> : null}

        <div className="pointer-events-none absolute left-3 top-3 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-[10px] border border-[#d9971e] bg-amber-soft px-3 py-1.5 text-[13px] font-bold leading-5 text-ink shadow-[0_2px_8px_rgba(15,39,64,0.2)]">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink text-amber" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor">
              <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" />
            </svg>
          </span>
          Power cut alert for Elm Street (demo)
        </div>

        <div className="absolute bottom-3 right-3 hidden items-center gap-2.5 rounded-[12px] border border-[#c7d3de] bg-paper px-3.5 py-2.5 text-ink shadow-[0_4px_14px_rgba(15,39,64,0.22)] sm:flex">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-help text-sm font-extrabold text-white" aria-hidden="true">
            !
          </span>
          <span>
            <span className="block text-[13px] font-bold leading-5 text-muted">No. 12 just checked in</span>
            <span className="block text-sm font-bold leading-5">Needs heating and food</span>
          </span>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2.5">
        {COUNTS.map((item) => (
          <div key={item.state} className="rounded-[12px] border border-white/15 bg-white/[0.06] px-3 py-3 sm:px-4">
            <dt className="flex items-center gap-2 text-[13px] font-bold leading-5 text-white/90">
              <span
                aria-hidden="true"
                className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white"
                style={{ backgroundColor: item.color }}
              >
                {item.glyph}
              </span>
              <span>{item.label}</span>
            </dt>
            <dd className="mt-1 font-display text-3xl font-semibold leading-none tabular-nums">{item.count}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 px-1 text-[13px] font-semibold leading-5 text-white/70">
        Sample counts from the 12-home demo street. Statuses are shown with colour, symbols and words.
      </p>
    </div>
  );
}
