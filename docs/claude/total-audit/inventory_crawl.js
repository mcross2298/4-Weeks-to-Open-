#!/usr/bin/env node
'use strict';
/* inventory_crawl.js: every control on every page, found and tapped in a real browser.
     node docs/claude/total-audit/inventory_crawl.js <repo> <base url> <out.json> [--limit N] [--shard 1/2]
   One browser with six tabs. Every tap starts in a new, empty context: the crash journal would
   otherwise carry a tick from one tap to the next.
   Runs signed out as tools/fixture-athlete.js's made-up athlete; every other host is refused.
   Controls that repeat (a tick box on each set) are one KIND, tapped once per page, and the
   number seen is kept. What a tap did is what the browser showed, not what the code says. A
   control that only appears after a tap is listed under the one that revealed it and tapped too. */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [R, BASE, OUT] = process.argv.slice(2), li = process.argv.indexOf('--limit');
const { athlete } = require(path.resolve(R, 'tools/fixture-athlete.js'));
let list = fs.readdirSync(R).filter((f) => /\.html$/.test(f)).sort();
// Pages that show one workout at a time, opened at a workout as well as at their front.
const DEEP = ['cat-strength.html?day=legs&week=1', 'mm-p1.html?day=1&week=1', 'mm-p2.html?day=1&week=1', 'mm-p3.html?day=1&week=1', 'hv-block.html?day=1&week=1', 'btl-block.html?day=1&week=1', 'pmc-workout.html#split1_chest-w1', 'kitchen-sink.html?week=1&day=1', 'iron-engine.html?week=1&day=1', 'kitchen-sink-s3.html?week=1&day=1', 'foundational-fitness.html?day=1', 'psu-strength.html?day=1', 'conditioning-timer.html?id=sprint-30-10'];
list = list.concat(DEEP); if (li > 0) { const n = +process.argv[li + 1]; list = list.filter((_, i) => i % Math.ceil(list.length / n) === 0); }
const sh = process.argv.indexOf('--shard'); if (sh > 0) { const [a, b] = process.argv[sh + 1].split('/').map(Number); list = list.filter((_, i) => i % b === a - 1); }
const PROBE = () => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && s.pointerEvents !== 'none' && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[inert],[hidden]'); };
  const sel = 'a[href],button,input,select,textarea,summary,[role=button],[role=tab],[role=switch],[role=checkbox],[role=menuitem],[onclick],[data-act],[tabindex="0"]', out = [];
  document.querySelectorAll('[data-aud]').forEach((e) => e.removeAttribute('data-aud'));
  [...document.querySelectorAll(sel)].filter(vis).forEach((e) => {
    const c = [...e.classList].filter((x) => !/^(is-)?(open|active|current|on|done|selected|show|live|checked)$/.test(x)).sort().join('.');
    const label = (e.getAttribute('aria-label') || e.innerText || e.placeholder || e.title || e.value || '').replace(/\s+/g, ' ').trim().slice(0, 70);
    out.push({ tag: e.tagName.toLowerCase() + (e.type && e.tagName === 'INPUT' ? ':' + e.type : ''), cls: c, id: e.id || '', act: e.dataset.act || '', label, href: e.getAttribute('href') || '', off: !!e.disabled || e.getAttribute('aria-disabled') === 'true' });
    e.setAttribute('data-aud', out.length - 1);
  });
  return out;
};
const STATE = () => ({ url: location.href, text: document.body.innerText.length + ':' + document.body.innerText.slice(0, 6000).split('').reduce((h, c) => (h * 33 ^ c.charCodeAt(0)) >>> 0, 5381), html: document.body.innerHTML.replace(/ data-aud="\d+"/g, '').length,
  y: Math.round(scrollY), sheets: [...document.querySelectorAll('[role=dialog],[data-mc-sheet],.mc-sheet,.mc-menu-overlay')].filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.height > 40 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.3 && s.pointerEvents !== 'none'; }).map((e) => e.getAttribute('data-mc-sheet-name') || e.getAttribute('aria-label') || e.id || e.className).slice(0, 3),
  store: Object.keys(localStorage).reduce((o, k) => { o[k] = (localStorage[k] || '').length + ':' + (localStorage[k] || '').slice(-60); return o; }, {}) });
const sig = (c) => [c.tag, c.cls, c.id, c.act].join('|');
function kinds(cs) { // the same control with more than 3 labels is one kind (its labels kept); links are listed one by one
  const by = {}; cs.forEach((c, i) => (by[sig(c)] = by[sig(c)] || []).push(Object.assign({ i }, c)));
  const out = []; Object.keys(by).forEach((k) => { const l = by[k], uniq = {}; l.forEach((c) => { const u = c.label.replace(/\d+/g, '#') + (c.tag === 'a' ? '|' + c.href : ''); (uniq[u] = uniq[u] || []).push(c); }); const n = Object.keys(uniq);
    if (n.length > 3 && l[0].tag !== 'a') out.push(Object.assign({ key: k, n: l.length, labels: [...new Set(l.map((c) => c.label))].slice(0, 60) }, l[0]));
    else n.forEach((u, m) => out.push(Object.assign({ key: k + '|' + u, n: uniq[u].length, linkOnly: l[0].tag === 'a' && n.length > 6 && m > 0 }, uniq[u][0]))); });
  return out;
}
const seen = {}, CAP = 2;   // the same control, supplied by a shared module, is tapped on two pages; listed on all
(async () => {
  const browser = await chromium.launch(), data = athlete(), res = {}, jobs = list.slice(), t0 = Date.now(); let taps = 0;
  async function work() { const cur = new Set();
    while (jobs.length) {
      const pg = jobs.shift(), r = res[pg] = { errors: [], controls: [] };
      const open = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await ctx.route((u) => u.origin !== new URL(BASE).origin, (r) => r.abort().catch(() => {}));
    await ctx.addInitScript((d) => { try { if (sessionStorage.getItem('aud')) return; localStorage.clear(); Object.keys(d).forEach((k) => localStorage.setItem(k, d[k])); sessionStorage.setItem('mc_launched', '1'); sessionStorage.setItem('aud', '1'); } catch (e) {} }, data);
        cur.add(ctx); ctx.on('close', () => cur.delete(ctx)); const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('dialog', (d) => d.dismiss().catch(() => {})); p.on('pageerror', (e) => { if (!r.errors.includes(e.message)) r.errors.push(e.message); }); await p.goto(BASE + '/' + pg, { waitUntil: 'load' }); await p.waitForTimeout(400); return p; };
      const shut = (p) => p.context().close().catch(() => {});
      const tap = async (p, c) => { const before = await p.evaluate(STATE); let how = 'tap'; if (c.off) return { did: ['off until something else is done'] }; const el = p.locator('[data-aud="' + c.i + '"]');
        try { await el.scrollIntoViewIfNeeded({ timeout: 1500 }); await el.tap({ timeout: 1500 }); } catch (e) { how = /intercepts pointer/.test(e.message) ? 'covered' : 'not tappable'; return { how, did: [how] }; }
        await p.waitForTimeout(350); await p.waitForLoadState('load').catch(() => {}); taps++;
        let a; try { a = await p.evaluate(STATE); } catch (e) { return { did: ['left the app: ' + p.url()] }; }
        if (a.html === before.html && a.url === before.url && JSON.stringify(a.store) === JSON.stringify(before.store)) { await p.waitForTimeout(800); a = await p.evaluate(STATE).catch(() => a); }
        const did = [], u = (x) => x.replace(BASE + '/', ''), at = (x) => x.split(/[?#]/)[0]; if (at(a.url) !== at(before.url)) did.push('goes to ' + u(a.url));
        else { if (a.url !== before.url) did.push('address ' + u(a.url)); a.sheets.filter((s) => !before.sheets.includes(s)).forEach((s) => did.push('opens ' + s)); before.sheets.filter((s) => !a.sheets.includes(s)).forEach((s) => did.push('closes ' + s));
          const st = Object.keys(Object.assign({}, a.store, before.store)).filter((k) => a.store[k] !== before.store[k]); if (st.length) did.push('saves ' + st.join(', ')); if (a.text !== before.text) did.push('changes the screen'); else if (a.html !== before.html) did.push('changes the page without new text'); if (!did.length && a.y !== before.y) did.push('scrolls'); }
        return { did: did.length ? did : ['nothing seen'] }; };
      try {
        let p = await open(); const first = kinds(await p.evaluate(PROBE)); let fresh = true;
        for (const c of first) {
          const rec = { control: c.label || c.id || c.cls, kind: c.tag + (c.cls ? '.' + c.cls : '') + (c.id ? '#' + c.id : ''), act: c.act || undefined, href: c.href || undefined, count: c.n, labels: c.labels }; r.controls.push(rec);
          const g = c.key.replace(/\d+/g, '#'); seen[g] = (seen[g] || 0) + 1;
          if (/^(input|select|textarea)/.test(c.tag) && !/checkbox|radio|button|submit/.test(c.tag)) { rec.did = ['takes typing']; continue; }
          if (c.linkOnly) { rec.did = ['link, not tapped']; continue; } if (seen[g] > CAP) { rec.did = ['tapped on another page']; continue; }
          if (!fresh) { await shut(p); p = await open(); await p.evaluate(PROBE); } fresh = false;
          Object.assign(rec, await tap(p, c)); if (!/^(opens|changes|address)/m.test(rec.did.join('\n')) || rec.did.some((d) => /^goes/.test(d))) continue;
          const had = new Set(first.map((x) => x.key)), kids = kinds(await p.evaluate(PROBE).catch(() => [])).filter((x) => !had.has(x.key)); if (!kids.length) continue; rec.reveals = [];
          for (const k of kids) { const kr = { control: k.label || k.id || k.cls, kind: k.tag + (k.cls ? '.' + k.cls : '') + (k.id ? '#' + k.id : ''), act: k.act || undefined, href: k.href || undefined, count: k.n, labels: k.labels }; rec.reveals.push(kr);
            const h = k.key.replace(/\d+/g, '#'); seen[h] = (seen[h] || 0) + 1; if (/^(input|select|textarea)/.test(k.tag) && !/checkbox|radio|button|submit/.test(k.tag)) { kr.did = ['takes typing']; continue; } if (k.linkOnly) { kr.did = ['link, not tapped']; continue; } if (seen[h] > CAP) { kr.did = ['tapped on another page']; continue; }
            await shut(p); p = await open(); await p.evaluate(PROBE); await tap(p, c); const now = kinds(await p.evaluate(PROBE).catch(() => [])).find((x) => x.key === k.key); if (!now) { kr.did = ['gone the second time']; continue; } Object.assign(kr, await tap(p, now)); }
        }
        await shut(p);
      } catch (e) { r.failed = e.message.split('\n')[0]; for (const c of [...cur]) await c.close().catch(() => {}); cur.clear(); }
      fs.writeFileSync(OUT, JSON.stringify({ pages: res }, null, 1)); console.log(Math.round((Date.now() - t0) / 1000) + 's', (work.done = (work.done || 0) + 1) + '/' + list.length + ' done', taps + ' taps', pg, r.controls.length, r.failed || '');
    }
  }
  await Promise.all(Array.from({ length: 6 }, work)); await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
