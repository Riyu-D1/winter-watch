const HOUSES = [
  { x: 26, y: 112, status: "safe", glyph: "✓", color: "#176b4d", priority: false },
  { x: 114, y: 96, status: "needs_help", glyph: "!", color: "#b42318", priority: false },
  { x: 202, y: 116, status: "not_checked_in", glyph: "?", color: "#5c6f82", priority: false },
  { x: 290, y: 98, status: "safe", glyph: "✓", color: "#176b4d", priority: false },
  { x: 378, y: 118, status: "needs_help", glyph: "!", color: "#b42318", priority: false },
  { x: 466, y: 102, status: "not_checked_in", glyph: "?", color: "#5c6f82", priority: true },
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

interface HeroStreetIllustrationProps {
  className?: string;
}

/**
 * Static sample street (fictional demo data). Used as the instant, no-WebGL
 * fallback and as the accessible description behind the 3D scene.
 */
export function HeroStreetIllustration({ className }: HeroStreetIllustrationProps) {
  return (
    <svg
      viewBox="0 0 560 280"
      role="img"
      aria-label="Illustration of six homes on a snowy street at dusk, with lit windows and markers showing safe, needing help or not yet checked in."
      preserveAspectRatio="xMidYMid slice"
      className={className ?? "block h-auto w-full"}
    >
      <defs>
        <linearGradient id="ww-hero-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0b1c31" />
          <stop offset="70%" stopColor="#173656" />
          <stop offset="100%" stopColor="#21496d" />
        </linearGradient>
      </defs>

      <rect width="560" height="280" fill="url(#ww-hero-sky)" />

      {SNOW.map(([cx, cy, r], index) => (
        <circle key={index} cx={cx} cy={cy} r={r} fill="#fff" opacity={index % 3 === 0 ? 0.6 : 0.35} />
      ))}

      <path d="M-20 236 C 120 188, 320 262, 580 200 L 580 300 L -20 300 Z" fill="#c9d9e8" />
      <path d="M-20 240 C 120 194, 320 266, 580 206" fill="none" stroke="#3d5772" strokeWidth="36" strokeLinecap="round" />
      <path
        d="M-20 240 C 120 194, 320 266, 580 206"
        fill="none"
        stroke="#eef4f9"
        strokeWidth="2"
        strokeDasharray="10 14"
        opacity="0.5"
      />

      {HOUSES.map((house) => (
        <g key={house.x} transform={`translate(${house.x} ${house.y})`}>
          <rect x="0" y="32" width="58" height="42" rx="2" fill="#173a5c" />
          <path d="M-7 35 29 5 65 35Z" fill="#2b557c" />
          <path d="M-4 30 29 5 62 30" fill="none" stroke="#eaf2fa" strokeWidth="4" strokeLinecap="round" />
          <rect x="10" y="43" width="14" height="14" rx="1.5" fill="#f6c160" />
          <rect x="16.5" y="43" width="1.5" height="14" fill="#173a5c" />
          <rect x="10" y="49.2" width="14" height="1.5" fill="#173a5c" />
          <rect x="38" y="46" width="12" height="28" rx="1.5" fill="#0f2740" />
          <rect x="38" y="46" width="12" height="3" rx="1.5" fill="#eaf2fa" />
          <circle cx="47" cy="60" r="1.3" fill="#f6c160" />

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
              <text x="42" y="7.5" textAnchor="middle" fontSize="9" fill="#13293d">
                ★
              </text>
            </>
          ) : null}
        </g>
      ))}
    </svg>
  );
}
