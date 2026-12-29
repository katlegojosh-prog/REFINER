#!/usr/bin/env node
/**
 * Measure the contrast of every text-on-background pair in every look.
 *
 * The tokens are read from styles.css itself and merged the way the browser
 * merges them (base, dark, scheme, dark scheme, in file order), so this report
 * cannot drift from what the app draws.
 *
 * Rule: body text needs 4.5:1; large bold text needs 3:1. Every pair below is
 * body text, so 4.5 is the bar, and 3 is printed as the extra margin check for
 * the big figures.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cssPath = resolve(here, "../src/styles.css");
const outPath = resolve(here, "../../../CONTRAST.md");
const css = readFileSync(cssPath, "utf8");

/** Every `selector { --a: b; }` block, in file order. */
function tokens(css) {
  const blocks = [];
  const blockRe = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = blockRe.exec(css)) !== null) {
    const selector = match[1].trim();
    const body = match[2];
    // A block may carry the comment that sits above it; test for the selector
    // itself, not for where the slice happens to start.
    if (!/:root|\[data-theme=|\[data-scheme=/.test(selector)) continue;
    const vars = {};
    const varRe = /--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g;
    let v;
    while ((v = varRe.exec(body)) !== null) vars[v[1]] = v[2];
    if (Object.keys(vars).length > 0) blocks.push({ selector, vars });
  }
  return blocks;
}

function applies(selector, theme, scheme) {
  if (selector.includes(":root")) return true;
  const wantsTheme = /data-theme="([a-z]+)"/.exec(selector);
  const wantsScheme = /data-scheme="([a-z]+)"/.exec(selector);
  if (wantsTheme && wantsTheme[1] !== theme) return false;
  if (wantsScheme && wantsScheme[1] !== scheme) return false;
  return true;
}

function mergeFor(blocks, theme, scheme) {
  const merged = {};
  for (const block of blocks) {
    if (applies(block.selector, theme, scheme)) Object.assign(merged, block.vars);
  }
  return merged;
}

function channels(hex) {
  let value = hex.replace("#", "");
  if (value.length === 3) value = value.split("").map((c) => c + c).join("");
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const b = parseInt(value.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function luminance(hex) {
  const [r, g, b] = channels(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return (light + 0.05) / (dark + 0.05);
}

const PAIRS = [
  ["ink", "bg", "Body text on the page"],
  ["ink", "card", "Body text on a card"],
  ["muted", "card", "Small grey label on a card"],
  ["muted", "bg", "Small grey label on the page"],
  ["ink", "card-2", "Report text on the soft panel"],
  ["ink-soft", "card", "Quiet text on a card"],
  ["accent-ink", "accent", "Primary button text"],
  ["ink", "accent-soft", "Text on the accent panel"],
  ["danger-ink", "danger-soft", "Red pill text"],
  ["warn-ink", "warn-soft", "Amber pill text"],
  ["ok-ink", "ok-soft", "Green pill text"],
  ["ink", "card", "Large bold figure"],
];

const LOOKS = [
  ["light", "spar"],
  ["dark", "spar"],
  ["light", "fresh"],
  ["dark", "fresh"],
  ["light", "calm"],
  ["dark", "calm"],
  ["light", "contrast"],
  ["dark", "contrast"],
];

const blocks = tokens(css);
const lines = [];
lines.push("# Contrast report");
lines.push("");
lines.push(
  "Measured from the token values in `apps/web/src/styles.css` with the WCAG 2.1",
);
lines.push(
  "relative-luminance formula. Body text needs **4.5:1**; large text needs **3:1**.",
);
lines.push("Every pair below is body text, so 4.5:1 is the bar for all of them.");
lines.push("");
lines.push("| Look | Pair | Colours | Ratio | 4.5:1 | 3:1 |");
lines.push("| --- | --- | --- | --- | --- | --- |");

let worst = { ratio: 99, look: "", pair: "" };
let failures = 0;

for (const [theme, scheme] of LOOKS) {
  const tokens = mergeFor(blocks, theme, scheme);
  for (const [fg, bg, label] of PAIRS) {
    if (!tokens[fg] || !tokens[bg]) {
      lines.push(`| ${theme} ${scheme} | ${label} | missing token | — | — | — |`);
      failures += 1;
      continue;
    }
    const value = ratio(tokens[fg], tokens[bg]);
    const pass = value >= 4.5;
    if (!pass) failures += 1;
    if (value < worst.ratio) worst = { ratio: value, look: `${theme} ${scheme}`, pair: label };
    lines.push(
      `| ${theme} ${scheme} | ${label} | \`${tokens[fg]}\` on \`${tokens[bg]}\` | ${value.toFixed(2)} | ${pass ? "pass" : "FAIL"} | ${value >= 3 ? "pass" : "FAIL"} |`,
    );
  }
}

lines.push("");
lines.push(
  `Lowest ratio: **${worst.ratio.toFixed(2)}:1** (${worst.look}, ${worst.pair}). ${failures === 0 ? "Every pair passes." : `${failures} pair(s) fail.`}`,
);
lines.push("");

writeFileSync(outPath, lines.join("\n"), "utf8");
console.log(lines.join("\n"));
if (failures > 0) process.exitCode = 1;
