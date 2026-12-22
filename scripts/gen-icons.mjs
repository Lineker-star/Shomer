// Generates PWA icons from the original Shomerr mark. Run: node scripts/gen-icons.mjs
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
const sharp = require("sharp");

const mark = (inner) => `<g>
<path d="M24 3c4 6 10 10 10 18 0 6-4.5 10-10 10s-10-4-10-10c0-4 2.5-6.5 4.5-9 .5 3 2.5 4 3.5 4-1-4 0-9 2-13z" fill="#F2A93B"/>
<path d="M24 15c2 3 5 5 5 9 0 3-2.2 5-5 5s-5-2-5-5c0-2 1.2-3.3 2.2-4.5.3 1.5 1.3 2 1.8 2-.5-2 0-5 1-6.5z" fill="#E8C77A"/>
<path d="M17 33h14l-2 11H19z" fill="#1A2440" stroke="#E8C77A" stroke-width="1.5" stroke-linejoin="round"/>
<path d="M15 33h18" stroke="#E8C77A" stroke-width="2" stroke-linecap="round"/></g>`;

// scale = fraction of the canvas the mark occupies (maskable icons need a safe zone of ~60%).
const svg = (size, scale) => {
  const s = (size * scale) / 48;
  const off = (size - 48 * s) / 2;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<rect width="${size}" height="${size}" fill="#0B1020"/><g transform="translate(${off} ${off}) scale(${s})">${mark()}</g></svg>`);
};

const out = new URL("../apps/web/public/icons/", import.meta.url).pathname.replace(
  /^\/([A-Za-z]:)/,
  "$1",
);
mkdirSync(out, { recursive: true });
const jobs = [
  ["icon-192.png", 192, 0.78],
  ["icon-512.png", 512, 0.78],
  ["icon-maskable-512.png", 512, 0.56],
  ["apple-touch-icon.png", 180, 0.78],
];
for (const [name, size, scale] of jobs) {
  await sharp(svg(size, scale))
    .png()
    .toFile(out + name);
  console.log("wrote", name);
}
