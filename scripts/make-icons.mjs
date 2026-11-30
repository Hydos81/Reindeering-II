import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f3eadc"/>
      <stop offset="100%" stop-color="#f6e7c5"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect x="28" y="28" width="456" height="456" rx="88" fill="none" stroke="#c56b45" stroke-opacity="0.25" stroke-width="6"/>
  <!-- music note -->
  <g fill="#c56b45">
    <circle cx="188" cy="352" r="34"/>
    <circle cx="316" cy="320" r="34"/>
    <rect x="214" y="150" width="22" height="204" rx="11"/>
    <rect x="342" y="118" width="22" height="204" rx="11"/>
    <path d="M214 150 L364 118 L364 168 L214 200 Z"/>
  </g>
  <!-- coffee cup -->
  <g fill="none" stroke="#4a3428" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">
    <path d="M120 404 h150 a18 18 0 0 1 18 18 v26 a18 18 0 0 1 -18 18 h-150 a18 18 0 0 1 -18 -18 v-26 a18 18 0 0 1 18 -18 z" fill="#fffdf8"/>
    <path d="M288 418 h26 a24 24 0 0 1 0 48 h-26"/>
  </g>
  <!-- steam -->
  <g fill="none" stroke="#c56b45" stroke-width="12" stroke-linecap="round" opacity="0.7">
    <path d="M160 380 q-14 -20 0 -40 q14 -20 0 -40"/>
    <path d="M210 380 q-14 -20 0 -40 q14 -20 0 -40"/>
    <path d="M260 380 q-14 -20 0 -40 q14 -20 0 -40"/>
  </g>
</svg>`;

const out = "public";
await mkdir(out, { recursive: true });

const buffer = Buffer.from(svg);
for (const size of [192, 512]) {
  await sharp(buffer).resize(size, size).png().toFile(`${out}/icon-${size}.png`);
}
await sharp(buffer).resize(180, 180).png().toFile(`${out}/apple-touch-icon.png`);
await sharp(buffer).resize(32, 32).png().toFile(`${out}/favicon-32.png`);

console.log("icons created");
