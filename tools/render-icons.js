#!/usr/bin/env node
// Renders the install PNGs from icon.svg / icon-maskable.svg (Beyond the fixes
// D5, motion-family-roadmap.md), so the PNGs can never drift from the SVG.
// Usage: node tools/render-icons.js   (needs Playwright's Chromium)
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const JOBS = [
  ['icon.svg', 'icon-192.png', 192],
  ['icon.svg', 'icon-512.png', 512],
  ['icon-maskable.svg', 'icon-192-maskable.png', 192],
  ['icon-maskable.svg', 'icon-512-maskable.png', 512],
  // iOS masks its own corners, so the touch icon is the full-bleed square.
  ['icon-maskable.svg', 'apple-touch-icon.png', 180],
];

(async () => {
  const browser = await chromium.launch(
    process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  for (const [src, out, px] of JOBS) {
    const svg = fs.readFileSync(path.join(ROOT, src), 'utf8');
    const page = await browser.newPage({ viewport: { width: px, height: px }, deviceScaleFactor: 1 });
    await page.setContent('<html><body style="margin:0;background:transparent">' +
      svg.replace('<svg ', '<svg width="' + px + '" height="' + px + '" ') + '</body></html>');
    await page.screenshot({ path: path.join(ROOT, out), omitBackground: true,
      clip: { x: 0, y: 0, width: px, height: px } });
    await page.close();
    console.log('wrote ' + out + ' (' + px + 'px)');
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
