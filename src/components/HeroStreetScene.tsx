const HOUSES = [
  { x: 26, y: 112, status: "safe", glyph: "✓", color: "#2fa37a", priority: false },
  { x: 114, y: 96, status: "needs_help", glyph: "!", color: "#f26b5e", priority: false },
  { x: 202, y: 116, status: "not_checked_in", glyph: "?", color: "#9fb3c8", priority: false },
  { x: 290, y: 98, status: "safe", glyph: "✓", color: "#2fa37a", priority: false },
  { x: 378, y: 118, status: "needs_help", glyph: "!", color: "#f26b5e", priority: false },
  { x: 466, y: 102, status: "not_checked_in", glyph: "?", color: "#9fb3c8", priority: true },
] as const;

const SNOW = [
  [28, 34, 2.2],
  [72, 64, 1.5],
  [118, 26, 2.4],
  [164, 58, 1.7],
  [210, 30, 2],
  [258, 70, 1.4],
  [304, 38, 2.3],
  [352, 22, 1.6],
  [398, 56, 2],
  [442, 30, 1.5],
  [486, 68, 2.3],
  [528, 36, 1.8],
  [546, 86, 1.4],
  [86, 142, 1.8],
  [248, 150, 1.5],
  [420, 154, 1.8],
  [526, 158, 1.5],
  [160, 196, 1.8],
  [336, 206, 1.4],
] as const;

/** A stylised sample street used only on the landing page. */
export function HeroStreetScene() {
  return (
    <div className="relative overflow-hidden rounded-[30px] bg-navy p-4 text-white shadow-[0_28px_70px_rgba(13,39,66,0.28)] ring-1 ring-white/10 sm:p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-blue-bright/35 blur-3xl"
      />

      <div className="relative flex items-center justify-between gap-3 px-1.5 pb-4 pt-1">
        <div>
          <p className="font-display text-xl font-semibold leading-tight">Elm Street</p>
          <p className="mt-0.5 text-xs font-semibold text-white/60">Demo preview · fictional sample data</p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-xs font-bold text-white/85">
          <span className="live-dot" aria-hidden="true" />
          Live street picture
        </span>
      </div>

      <div className="relative overflow-hidden rounded-[22px] border border-white/10 bg-[#0c233d]">
        <svg
          viewBox="0 0 560 280"
          role="img"
          aria-label="Illustration of six homes on a snowy street, marked safe, needing help or not yet checked in."
          className="block h-auto w-full"
        >
          <defs>
            <linearGradient id="ww-hero-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0b213a" />
              <stop offset="100%" stopColor="#143a5f" />
            </linearGradient>
            <radialGradient id="ww-hero-glow" cx="50%" cy="15%" r="65%">
              <stop offset="0%" stopColor="#2d5f8f" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#143a5f" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="ww-hero-hill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#214867" />
              <stop offset="100%" stopColor="#173652" />
            </linearGradient>
          </defs>

          <rect width="560" height="280" fill="url(#ww-hero-sky)" />
          <rect width="560" height="280" fill="url(#ww-hero-glow)" />

          {SNOW.map(([cx, cy, r], index) => (
            <circle key={index} cx={cx} cy={cy} r={r} fill="#fff" opacity={index % 3 === 0 ? 0.5 : 0.28} />
          ))}

          <path d="M-20 236 C 120 188, 320 262, 580 200 L 580 300 L -20 300 Z" fill="url(#ww-hero-hill)" />
          <path
            d="M-20 238 C 120 190, 320 264, 580 202"
            fill="none"
            stroke="#0c233d"
            strokeWidth="42"
            strokeLinecap="round"
          />
          <path
            d="M-20 238 C 120 190, 320 264, 580 202"
            fill="none"
            stroke="#f4f8fc"
            strokeWidth="2"
            strokeDasharray="10 14"
            opacity="0.35"
          />

          {HOUSES.map((house) => (
            <g key={house.x} transform={`translate(${house.x} ${house.y})`}>
              <ellipse cx="29" cy="78" rx="43" ry="7" fill="#0a1d32" opacity="0.35" />
              <rect x="0" y="32" width="58" height="42" rx="4" fill="#1a3f63" />
              <path d="M-7 35 29 5 65 35Z" fill="#2f5d86" />
              <path d="M-2 33 29 8 60 33" fill="none" stroke="#dcebf8" strokeWidth="3" strokeLinecap="round" opacity="0.6" />
              <rect x="11" y="44" width="13" height="13" rx="2" fill="#f3b33d" opacity="0.92" />
              <rect x="39" y="47" width="11" height="27" rx="2" fill="#0d2742" stroke="#3c668c" strokeWidth="1.5" />
              <circle cx="42.5" cy="61" r="1.2" fill="#f3b33d" />

              <circle cx="29" cy="16" r="14" fill={house.color} stroke="#fff" strokeWidth="2.5" />
              <text
                x="29"
                y="21.5"
                textAnchor="middle"
                fontSize="16"
                fontWeight="800"
                fill="#fff"
                fontFamily="Manrope Variable, sans-serif"
              >
                {house.glyph}
              </text>
              {house.priority ? (
                <>
                  <circle cx="42" cy="4" r="7.5" fill="#f3b33d" stroke="#fff" strokeWidth="2" />
                  <text x="42" y="7.5" textAnchor="middle" fontSize="9" fill="#102a43">
                    ★
                  </text>
                </>
              ) : null}
            </g>
          ))}
        </svg>

        <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-amber/50 bg-amber-soft px-3 py-1.5 text-xs font-extrabold text-ink shadow-lg">
          <span className="grid h-5 w-5 place-items-center rounded-full bg-ink text-amber" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor">
              <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2Z" />
            </svg>
          </span>
          Power cut alert for Elm Street (demo)
        </div>

        <div className="absolute bottom-3 right-3 hidden items-center gap-2.5 rounded-2xl border border-white/15 bg-white px-3.5 py-2.5 text-ink shadow-xl sm:flex">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-help text-sm font-extrabold text-white" aria-hidden="true">
            !
          </span>
          <span>
            <span className="block text-[0.7rem] font-bold text-muted">No. 12 just checked in</span>
            <span className="block text-sm font-extrabold">Needs heating and food</span>
          </span>
        </div>
      </div>

      <div className="relative mt-4 grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-3.5 sm:px-4">
          <div className="flex items-center gap-2 text-xs font-bold text-white/65">
            <span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded-full bg-[#2fa37a] text-[0.7rem] text-white">
              ✓
            </span>
            <span>Safe</span>
          </div>
          <p className="mt-1 font-display text-3xl font-semibold leading-none">4</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-3.5 sm:px-4">
          <div className="flex items-center gap-2 text-xs font-bold text-white/65">
            <span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded-full bg-[#f26b5e] text-[0.7rem] text-white">
              !
            </span>
            <span>Need help</span>
          </div>
          <p className="mt-1 font-display text-3xl font-semibold leading-none">3</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-3.5 sm:px-4">
          <div className="flex items-center gap-2 text-xs font-bold text-white/65">
            <span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded-full bg-[#9fb3c8] text-[0.7rem] text-ink">
              ?
            </span>
            <span>Not checked</span>
          </div>
          <p className="mt-1 font-display text-3xl font-semibold leading-none">5</p>
        </div>
      </div>
      <p className="mt-3 px-1 text-xs font-semibold text-white/50">
        Sample counts from the 12-home demo street. Statuses are shown with colour, symbols and words.
      </p>
    </div>
  );
}
