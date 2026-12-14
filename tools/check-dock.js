#!/usr/bin/env node
/* check-dock.js — no control is ever hidden under a bottom bar
   (Beyond the fixes D2, dock-roadmap.md)

   Usage:  node tools/check-dock.js http://localhost:8080

   1. Every page, at rest and again with a set ticked (so the session's bars
      show), is scrolled to the bottom. A control whose centre is under a
      fixed bar in the lower half of the screen can then never be tapped, at
      any scroll position. Controls clipped by a collapsed ancestor, and
      controls inside a dialog or sheet, are not counted.
   2. The dock is loaded on every page that has a bottom bar.
   3. Canary: a new 140px bar is added to a page that knows nothing about it.
      The page's last control must still clear it. This is the case the dock
      exists for, so it fails when mc-dock.js is removed or stops measuring.

   Hard pass/fail, not a ratchet. */
'use strict';
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const path = require('path');

const baseUrl = (process.argv[2] || '').replace(/\/$/, '');
if (!baseUrl) { console.error('usage: node tools/check-dock.js <baseUrl>'); process.exit(2); }

const root = path.join(__dirname, '..');
const pages = execSync("git ls-files '*.html'", { cwd: root }).toString().trim().split('\n')
  .filter(p => !p.includes('/') && !/\.dc\.html$/.test(p));

function scan() {
  return new Promise(res => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    setTimeout(() => {
      const H = innerHeight, W = innerWidth, bad = [];
      const fixed = [...document.querySelectorAll('body *')].filter(e => {
        const s = getComputedStyle(e);
        return s.position === 'fixed' && s.display !== 'none' && s.visibility !== 'hidden' &&
          e.getBoundingClientRect().height > 0;
      });
      const bottomBar = fixed.some(f => {
        const r = f.getBoundingClientRect();
        return r.width >= W * 0.6 && r.bottom > H * 0.6 && r.height < H * 0.5 &&
          !f.closest('[role=dialog],[aria-modal=true],[data-mc-sheet]');
      });
      const clipped = (c, cx, cy) => {
        for (let a = c.parentElement; a && a !== document.body; a = a.parentElement) {
          const s = getComputedStyle(a);
          if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
          const r = a.getBoundingClientRect();
          if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return true;
        }
        return false;
      };
      const sel = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[onclick]';
      for (const c of document.querySelectorAll(sel)) {
        if (fixed.some(f => f.contains(c))) continue;
        const s = getComputedStyle(c);
        if (s.visibility === 'hidden' || s.display === 'none') continue;
        const q = c.getBoundingClientRect();
        if (q.width < 2 || q.height < 2) continue;
        const cx = q.left + q.width / 2, cy = q.top + q.height / 2;
        if (cy < 0 || cy > H || cx < 0 || cx > W) continue;
        if (clipped(c, cx, cy)) continue;
        const hit = document.elementFromPoint(cx, cy);
        if (!hit || c.contains(hit) || hit.contains(c)) continue;
        const cov = fixed.find(f => f.contains(hit));
        if (!cov || cov.getBoundingClientRect().top < H / 2) continue;
        if (cov.closest('[role=dialog],[aria-modal=true],[data-mc-sheet]')) continue;
        const name = (c.id ? '#' + c.id : (typeof c.className === 'string' && c.className ? '.' + c.className.split(' ')[0] : c.tagName.toLowerCase()));
        const by = cov.id ? '#' + cov.id : '.' + String(cov.className).split(' ')[0];
        bad.push(name + ' "' + (c.textContent || c.value || '').trim().slice(0, 20) + '" under ' + by);
      }
      res({ bad, bottomBar, dock: !!window.MC_DOCK });
    }, 350);
  });
}

(async () => {
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.route(/supabase\.co/, r => r.abort());
  const fails = [];
  let measured = 0;

  for (const pg of pages) {
    const p = await ctx.newPage();
    try {
      await p.goto(baseUrl + '/' + pg, { waitUntil: 'load', timeout: 30000 });
      await p.waitForTimeout(600);
      for (const mode of ['rest', 'session']) {
        if (mode === 'session') {
          const ck = await p.$('.mcl-ck');
          if (!ck) break;
          await ck.click().catch(() => {});
          await p.waitForTimeout(500);
        }
        const r = await p.evaluate(scan);
        measured++;
        if (r.bad.length) fails.push(pg + ' [' + mode + ']: ' + r.bad.join(' | '));
        if (r.bottomBar && !r.dock) fails.push(pg + ' [' + mode + ']: has a bottom bar but mc-dock.js is not loaded');
      }
    } catch (e) {
      fails.push(pg + ': ' + e.message.split('\n')[0]);
    }
    await p.close();
  }

  const canary = await ctx.newPage();
  await canary.setViewportSize({ width: 320, height: 568 });
  await canary.goto(baseUrl + '/exercise-library.html', { waitUntil: 'load' });
  await canary.waitForTimeout(600);
  await canary.evaluate(() => {
    const bar = document.createElement('div');
    bar.id = 'dockCanary';
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:140px;background:#111;z-index:130;';
    document.body.appendChild(bar);
  });
  await canary.waitForTimeout(600);
  const c = await canary.evaluate(scan);
  if (c.bad.length) fails.push('canary: a new 140px bar covered ' + c.bad.join(' | '));
  await canary.close();

  await browser.close();
  if (fails.length) {
    fails.forEach(f => console.log('✗ ' + f));
    console.log('\ncheck-dock: ' + fails.length + ' failure(s). A control under a bottom bar can never be tapped; ' +
      'let mc-dock.js reserve the room (dock-roadmap.md) instead of guessing an offset.');
    process.exit(1);
  }
  console.log('check-dock OK — ' + pages.length + ' pages, ' + measured + ' states scrolled to the bottom, ' +
    'no control under a bottom bar; the canary bar was cleared.');
})();
