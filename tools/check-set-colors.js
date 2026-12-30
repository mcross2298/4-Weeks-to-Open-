#!/usr/bin/env node
'use strict';
/* check-set-colors.js: superset is violet, tri-set amber, cluster cyan and drop set rose on
   every flagship workout page, in both themes (the owner's rule; one definition, in base.css
   under SET-TYPE COLOURS). Measured on the rendered page: tri-sets were violet everywhere
   while the correct rules sat in base.css, overridden further down.

     node tools/check-set-colors.js <baseUrl>                                          */
const { chromium } = require('playwright');
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!base) { console.error('usage: node tools/check-set-colors.js <baseUrl>'); process.exit(2); }
const PAGES = ['mc-s1-back.html?w=2', 'cat-strength.html?day=chest&week=2', 'kitchen-sink.html?week=1&day=1', 'kitchen-sink-s3.html?week=2&day=1', 'kitchen-sink-s4.html?week=1&day=2',
  'kitchen-sink-s5.html?week=1&day=1', 'kitchen-sink-s6.html?week=2&day=1', 'iron-engine.html?week=2&day=2', 'mm-p1.html?week=1&day=1', 'mm-p2.html?week=5&day=2', 'mm-p3.html?week=2&day=3',
  'pmc-workout.html#split1_legs-w1', 'hv-block.html?week=1&day=1', 'hv-block.html?week=2&day=4', 'btl-block.html?week=1&day=1'];
const PROBE = () => {
  const HUE = { superset: [240, 300], 'tri-set': [28, 58], cluster: [180, 212], drop: [330, 375] }, bad = [], seen = {};
  const hue = (el) => { const [r, g, b] = getComputedStyle(el).color.match(/[\d.]+/g).map(Number), x = Math.max(r, g, b), d = x - Math.min(r, g, b); if (d < 25) return -1; const h = 60 * (x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4); return h < 20 ? h + 360 : h; };
  const want = (type, el, what) => { if (!el) return; const h = Math.round(hue(el)), [a, b] = HUE[type]; seen[type] = 1; if (h < a || h > b) bad.push(type + ' ' + what + ' "' + el.textContent.trim().slice(0, 24) + '" is ' + (h < 0 ? 'grey' : 'hue ' + h % 360)); };
  document.querySelectorAll('.ss-card').forEach((c) => {
    const label = c.querySelector('.ss-label'), t = /tri-?set/i.test(label.textContent) ? 'tri-set' : /circuit/i.test(label.textContent) ? '' : 'superset';
    if (!t) return;
    want(t, label, 'heading'); want(t, c.querySelector('.ss-x'), 'divider'); want(t, c.querySelector('.ss-ex:not(.checked) .ss-num'), 'letter');
  });
  const TYPE = (s) => (/tri-?set/i.test(s) ? 'tri-set' : /superset/i.test(s) ? 'superset' : /cluster/i.test(s) ? 'cluster' : /drop/i.test(s) ? 'drop' : '');
  document.querySelectorAll('.a-pill:not(.tempo):not(.rp),.type-badge,.group-banner').forEach((e) => { const t = TYPE(e.textContent.split('·')[0]); if (t) want(t, e, 'badge'); });
  document.querySelectorAll('.mcl-amrap').forEach((e) => { const t = /CLUSTER/.test(e.textContent) ? 'cluster' : /DROP/.test(e.textContent) ? 'drop' : ''; if (t) want(t, e, 'logger label'); });
  document.querySelectorAll('.ex-card.is-cluster .mcl-amrap').forEach((e) => { if (/DROP/.test(e.textContent)) bad.push('a cluster is called "' + e.textContent + '"'); });
  return { bad, seen: Object.keys(seen) };
};
(async () => {
  const b = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {}), jobs = [], fails = [], types = new Set();
  ['dark', 'light'].forEach((t) => PAGES.forEach((u) => jobs.push([t, u])));
  const total = jobs.length;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (jobs.length) {
      const [theme, u] = jobs.shift(), c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await c.route((x) => !base.includes(x.host), (r) => r.abort());
      await c.addInitScript((t) => { sessionStorage.setItem('mc_launched', '1'); localStorage.setItem('mc_theme_mode', t); }, theme);
      const p = await c.newPage();
      await p.goto(base + '/' + u); await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(900);
      const r = await p.evaluate(PROBE);
      r.seen.forEach((t) => types.add(t)); r.bad.forEach((x) => fails.push(theme + ' ' + u + ': ' + x));
      await c.close();
    }
  }));
  await b.close();
  if (types.size < 4) fails.push('only saw ' + [...types].join(', '));
  fails.forEach((f) => console.error('  ✗ ' + f));
  console.log(fails.length ? 'check-set-colors: ' + fails.length + ' FAILED' : 'check-set-colors: superset, tri-set, cluster and drop set keep their colours on ' + total + ' screens');
  process.exit(fails.length ? 1 : 0);
})();
