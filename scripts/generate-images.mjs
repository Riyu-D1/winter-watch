/**
 * One-off asset generator for Winter Watch icons and the Open Graph image.
 *
 * The outputs (public/icons/*.png and public/og.png) are committed, so this
 * script is only needed when the artwork changes. It is not part of the app
 * build and "sharp" is not a project dependency:
 *
 *   npm install --no-save sharp && node scripts/generate-images.mjs
 */
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const NAVY = "#0f2740";
const AMBER = "#f3b33d";
const SNOW = "#c6d6e5";

/* ------------------------------------------------------------------ */
/* App icon: lit window in a navy tile                                 */
/* ------------------------------------------------------------------ */

const EMBLEM = `
  <circle cx="136" cy="104" r="9" fill="#ffffff" opacity="0.85"/>
  <circle cx="376" cy="92" r="8" fill="#ffffff" opacity="0.8"/>
  <circle cx="256" cy="66" r="6" fill="#ffffff" opacity="0.7"/>
  <circle cx="196" cy="72" r="5" fill="#ffffff" opacity="0.6"/>
  <circle cx="322" cy="122" r="5" fill="#ffffff" opacity="0.6"/>
  <path d="M112 270 256 138l144 132" fill="none" stroke="#ffffff" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M164 246v150h184V246" fill="none" stroke="#ffffff" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="212" y="274" width="88" height="88" rx="12" fill="${AMBER}"/>
  <path d="M256 274v88M212 318h88" fill="none" stroke="${NAVY}" stroke-width="12" stroke-linecap="round"/>
`;

function iconSvg({ rounded = true, scale = 1 } = {}) {
  const pad = (1 - scale) * 256;
  const transform = scale === 1 ? "" : ` transform="translate(${pad} ${pad}) scale(${scale})"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ""} fill="${NAVY}"/>
  <g${transform}>${EMBLEM}</g>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* Open Graph card: dusk street with warm windows                      */
/* ------------------------------------------------------------------ */

function house(x, baseY, width, height, roofHeight, { chimney = false } = {}) {
  const left = x;
  const right = x + width;
  const top = baseY - height;
  const peakX = x + width / 2;
  const peakY = top - roofHeight;
  const eave = 8;
  const winY = top + height * 0.42;
  const winW = width * 0.17;
  const winH = height * 0.3;
  const wins = [left + width * 0.22, right - width * 0.22 - winW];
  return `
    <g>
      ${chimney ? `<rect x="${right - width * 0.3}" y="${peakY + roofHeight * 0.1}" width="${width * 0.11}" height="${roofHeight * 0.8}" fill="#1c3a56"/><rect x="${right - width * 0.32}" y="${peakY + roofHeight * 0.06}" width="${width * 0.15}" height="9" rx="3" fill="#eef4f9"/>` : ""}
      <rect x="${left}" y="${top}" width="${width}" height="${height}" fill="#1f4567"/>
      <path d="M${left - eave} ${top + 4} L${peakX} ${peakY} L${right + eave} ${top + 4} Z" fill="#2a5479"/>
      <path d="M${left - eave + 5} ${top - 1} L${peakX} ${peakY - 3} L${right + eave - 5} ${top - 1}" fill="none" stroke="#eef4f9" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
      ${wins
        .map(
          (wx) => `
        <rect x="${wx - 9}" y="${winY - 9}" width="${winW + 18}" height="${winH + 18}" rx="8" fill="${AMBER}" opacity="0.16"/>
        <rect x="${wx}" y="${winY}" width="${winW}" height="${winH}" rx="3" fill="${AMBER}"/>
        <rect x="${wx + winW / 2 - 1.5}" y="${winY}" width="3" height="${winH}" fill="#1f4567"/>
        <rect x="${wx}" y="${winY + winH / 2 - 1.5}" width="${winW}" height="3" fill="#1f4567"/>
        <rect x="${wx - 4}" y="${winY + winH + 2}" width="${winW + 8}" height="6" rx="3" fill="#eef4f9"/>`,
        )
        .join("")}
      <rect x="${peakX - width * 0.09}" y="${baseY - height * 0.42}" width="${width * 0.18}" height="${height * 0.42}" rx="3" fill="#0f2740"/>
      <rect x="${peakX - width * 0.13}" y="${baseY - 6}" width="${width * 0.26}" height="8" rx="4" fill="#eef4f9"/>
    </g>`;
}

const OG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0a1d32"/>
      <stop offset="0.72" stop-color="#143453"/>
      <stop offset="1" stop-color="#1f4567"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#sky)"/>

  <!-- distant snow hills -->
  <path d="M600 552 C 720 500, 860 540, 990 500 C 1080 474, 1150 486, 1200 470 L1200 630 L600 630 Z" fill="#17364f"/>
  <!-- snow ground -->
  <path d="M560 630 C 640 566, 820 588, 940 574 C 1040 562, 1130 572, 1200 556 L1200 630 Z" fill="${SNOW}"/>
  <path d="M560 630 C 680 600, 860 612, 1010 600 C 1090 594, 1150 600, 1200 590 L1200 630 Z" fill="#e3edf5"/>

  <!-- pines -->
  <g fill="#1e4357">
    <path d="M672 590 L692 520 L712 590 Z"/>
    <path d="M683 552 L692 508 L701 552 Z" fill="#eef4f9"/>
    <path d="M1126 584 L1150 500 L1174 584 Z"/>
    <path d="M1138 540 L1150 498 L1162 540 Z" fill="#eef4f9"/>
  </g>

  <!-- houses on the street -->
  ${house(716, 604, 92, 96, 58)}
  ${house(822, 610, 104, 118, 64, { chimney: true })}
  ${house(940, 606, 96, 102, 60)}
  ${house(1050, 596, 88, 88, 54, { chimney: true })}

  <!-- snowfall -->
  <g fill="#ffffff">
    <circle cx="640" cy="140" r="4" opacity="0.55"/><circle cx="700" cy="220" r="3" opacity="0.45"/>
    <circle cx="760" cy="110" r="3.5" opacity="0.5"/><circle cx="820" cy="176" r="4.5" opacity="0.55"/>
    <circle cx="884" cy="96" r="3" opacity="0.45"/><circle cx="930" cy="212" r="4" opacity="0.5"/>
    <circle cx="990" cy="128" r="3.5" opacity="0.55"/><circle cx="1050" cy="198" r="4" opacity="0.45"/>
    <circle cx="1110" cy="112" r="3" opacity="0.5"/><circle cx="1160" cy="230" r="4" opacity="0.5"/>
    <circle cx="690" cy="330" r="3" opacity="0.4"/><circle cx="790" cy="300" r="3.5" opacity="0.45"/>
    <circle cx="900" cy="342" r="3" opacity="0.4"/><circle cx="1010" cy="318" r="3.5" opacity="0.45"/>
    <circle cx="1120" cy="350" r="3" opacity="0.4"/><circle cx="1180" cy="380" r="3.5" opacity="0.4"/>
  </g>

  <!-- text -->
  <text x="72" y="126" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif" font-size="25" font-weight="700" letter-spacing="5" fill="${AMBER}">WINTER WATCH</text>
  <text x="72" y="234" font-family="DejaVu Serif, Liberation Serif, Georgia, serif" font-size="66" font-weight="700" fill="#ffffff">No one on your</text>
  <text x="72" y="308" font-family="DejaVu Serif, Liberation Serif, Georgia, serif" font-size="66" font-weight="700" fill="#ffffff">street has to</text>
  <text x="72" y="382" font-family="DejaVu Serif, Liberation Serif, Georgia, serif" font-size="66" font-weight="700" fill="${AMBER}">weather it alone.</text>
  <text x="74" y="446" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif" font-size="26" fill="#d5e1ec">Residents check in. The coordinator sees who needs help.</text>
  <text x="74" y="484" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif" font-size="26" fill="#d5e1ec">Volunteers take a visit. No account, no phone numbers.</text>

  <!-- status chips: colour, glyph and word -->
  <g font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif" font-size="25" font-weight="700" fill="#ffffff">
    <circle cx="96" cy="558" r="21" fill="#176b4d"/>
    <path d="M86 558 l7 8 l14 -16" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="128" y="567" font-weight="700">Safe</text>

    <circle cx="252" cy="558" r="21" fill="#b42318"/>
    <text x="252" y="567" text-anchor="middle" font-size="25">!</text>
    <text x="284" y="567" font-weight="700">Need help</text>

    <circle cx="470" cy="558" r="21" fill="#5c6f82"/>
    <text x="470" y="567" text-anchor="middle" font-size="25">?</text>
    <text x="502" y="567" font-weight="700">Not checked in</text>
  </g>

  <!-- thin warm rule and foot line -->
  <rect x="0" y="622" width="1200" height="8" fill="${AMBER}"/>
  <rect x="72" y="596" width="520" height="2" fill="#ffffff" opacity="0.14"/>
</svg>`;

/* ------------------------------------------------------------------ */
/* Write files                                                         */
/* ------------------------------------------------------------------ */

const outputs = [
  { file: "public/icons/icon-192.png", svg: iconSvg(), size: 192 },
  { file: "public/icons/icon-512.png", svg: iconSvg(), size: 512 },
  { file: "public/icons/icon-maskable-512.png", svg: iconSvg({ rounded: false, scale: 0.72 }), size: 512 },
  { file: "public/icons/apple-touch-icon.png", svg: iconSvg({ rounded: false, scale: 0.8 }), size: 180 },
  { file: "public/og.png", svg: OG_SVG, size: 1200 },
];

await mkdir("public/icons", { recursive: true });
for (const { file, svg, size } of outputs) {
  const image = sharp(Buffer.from(svg));
  const buffer = file.endsWith("og.png")
    ? await image.png({ compressionLevel: 9 }).toBuffer()
    : await image.resize(size, size).png({ compressionLevel: 9 }).toBuffer();
  await sharp(buffer).toFile(file);
  console.log("wrote", file);
}
