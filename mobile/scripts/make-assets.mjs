// Build the navy-and-gold The Merchant icon and splash sources.
// The repository has no corporate image logo, so this uses the app's own
// "M" mark on #0B1F3A, as agreed for this build.
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const assets = join(root, "assets");
await mkdir(assets, { recursive: true });

const NAVY = "#0B1F3A";

function mark(x, y, width, height, fill = "url(#gold)") {
  // Original M geometry on a 1024 grid, scaled to the requested box.
  const sx = width / 524;
  const sy = height / 376;
  const px = (value) => (value - 250) * sx + x;
  const py = (value) => (value - 324) * sy + y;
  const p = (a, b) => `${px(a).toFixed(2)} ${py(b).toFixed(2)}`;
  return `M ${p(250, 700)} L ${p(250, 324)} L ${p(366, 324)} L ${p(512, 520)} L ${p(658, 324)} L ${p(774, 324)} L ${p(774, 700)} L ${p(686, 700)} L ${p(686, 468)} L ${p(548, 650)} L ${p(476, 650)} L ${p(338, 468)} L ${p(338, 700)} Z`;
}

const gold = `
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#F8E2A6"/>
      <stop offset="0.45" stop-color="#E8C670"/>
      <stop offset="1" stop-color="#BE9140"/>
    </linearGradient>
    <radialGradient id="navy" cx="50%" cy="42%" r="75%">
      <stop offset="0" stop-color="#132D52"/>
      <stop offset="0.6" stop-color="${NAVY}"/>
      <stop offset="1" stop-color="#07162B"/>
    </radialGradient>
  </defs>`;

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${gold}
  <rect width="1024" height="1024" fill="${NAVY}"/>
  <rect width="1024" height="1024" fill="url(#navy)" opacity="0.7"/>
  <path d="${mark(250, 324, 524, 376)}" fill="url(#gold)"/>
</svg>`;

const foregroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${gold}
  <path d="${mark(250, 324, 524, 376)}" fill="url(#gold)"/>
</svg>`;

const backgroundSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="${NAVY}"/>
</svg>`;

const splashSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">
  ${gold}
  <rect width="2732" height="2732" fill="${NAVY}"/>
  <rect width="2732" height="2732" fill="url(#navy)" opacity="0.7"/>
  <circle cx="1366" cy="1366" r="530" fill="none" stroke="#E8C670" stroke-opacity="0.22" stroke-width="5"/>
  <path d="${mark(986, 1118, 760, 545)}" fill="url(#gold)"/>
</svg>`;

const outputs = [
  ["icon.png", iconSvg, 1024],
  ["icon-only.png", iconSvg, 1024],
  ["icon-foreground.png", foregroundSvg, 1024],
  ["icon-background.png", backgroundSvg, 1024],
  ["splash.png", splashSvg, 2732],
  ["splash-dark.png", splashSvg, 2732],
];

for (const [name, svg, size] of outputs) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(join(assets, name));
  console.log("wrote", name);
}
