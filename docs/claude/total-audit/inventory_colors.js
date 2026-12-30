#!/usr/bin/env node
'use strict';
/* inventory_colors.js: what colour each badge and set-type pill really is, measured in the
   browser in both themes on a real workout page, not read from the stylesheet.
     NODE_PATH=... node docs/claude/total-audit/inventory_colors.js <base url> <out.json> */
const { chromium } = require('playwright'), fs = require('fs'); const [base, out] = process.argv.slice(2);
const TB = 'pyramid lowrep tempo highrep highrep12 highrep20 midset highset amrap drop superset minrest optional finisher dumbbell cable barbell machine smith plate'.split(' ').map((b) => ['type-badge tb-' + b, 'tb-' + b]);
const PILL = [['a-pill superset', 'set type: superset'], ['a-pill triset', 'set type: tri-set'], ['a-pill cluster', 'set type: cluster'], ['a-pill drop', 'set type: drop'], ['a-pill finisher', 'set type: finisher']];
(async () => {
  const b = await chromium.launch(), r = {};
  for (const [page, list] of [['pmc-split1.html', TB.concat(PILL)], ['run-workout.html', [['type-badge tb-cluster', 'custom workout: cluster'], ['type-badge tb-rest', 'custom workout: rest']]], ['run-program.html', [['type-badge tb-cluster', 'saved program: cluster'], ['type-badge tb-rest', 'saved program: rest']]]]) for (const theme of ['dark', 'light']) {
    const c = await b.newContext({ serviceWorkers: 'block' }); await c.route((u) => u.origin !== new URL(base).origin, (x) => x.abort());
    const p = await c.newPage(); const res = await p.goto(base + '/' + page); if (!res.ok()) throw new Error(page + ' ' + res.status());
    const got = await p.evaluate(([list, theme]) => { document.documentElement.dataset.theme = theme; return list.map(([cls]) => { const e = document.createElement('span'); e.className = cls; e.textContent = 'x'; e.style.transition = 'none'; document.body.appendChild(e); const s = getComputedStyle(e), h = '#' + s.color.match(/\d+/g).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join(''); const plain = getComputedStyle(document.body).color === s.color; e.remove(); return [h, plain]; }); }, [list, theme]);
    list.forEach(([, id], i) => { r[id] = r[id] || { id }; r[id][theme] = got[i][0]; if (got[i][1]) r[id][theme + 'Unstyled'] = true; }); await c.close();
  }
  await b.close(); const rows = Object.values(r), clash = [];
  ['dark', 'light'].forEach((t) => { const by = {}; rows.forEach((x) => (by[x[t]] = by[x[t]] || []).push(x.id)); Object.keys(by).filter((k) => by[k].length > 1).forEach((k) => clash.push({ theme: t, color: k, shared: by[k] })); });
  fs.writeFileSync(out, JSON.stringify({ colors: rows, shared: clash })); console.log(rows.length, 'measured'); rows.forEach((x) => console.log(x.id, x.dark, x.light, x.darkUnstyled ? 'NO STYLE' : '')); clash.forEach((c) => console.log(c.theme, c.color, c.shared.join(' = ')));
})();
