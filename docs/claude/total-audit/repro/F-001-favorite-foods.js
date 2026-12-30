'use strict';
/* F-001: a signed-in person's favorite foods are gone after the next open.
   Steps: signed in, save a favorite, let it sync, open Home again.
   Expected 1 favorite left; the app keeps 0. Runs against tools/fake-cloud.js, never the live service.
     NODE_PATH=... node docs/claude/total-audit/repro/F-001-favorite-foods.js http://localhost:8090 */
const { chromium } = require('playwright'), { FakeCloud } = require('../../../../tools/fake-cloud.js'), base = process.argv[2] || 'http://localhost:8090';
(async () => {
  const b = await chromium.launch(); let left = 0;
  for (let run = 1; run <= 2; run++) {
    const cloud = new FakeCloud(), phone = await cloud.device(b, { base, at: '2026-11-02T18:00:00-05:00' }), p = phone.page;
    const favs = () => p.evaluate(() => (JSON.parse(localStorage.getItem('mc_macros_v1') || '{}').favorites || []).length);
    await phone.open('dashboard.html', 1500);
    await p.evaluate(() => localStorage.setItem('mc_macros_v1', JSON.stringify({ v: 1, ts: Date.now(), goals: {}, favorites: [{ name: 'Oats', cal: 150 }], days: {} })));
    const before = await favs(); await p.evaluate(() => MC_SYNC.push()); await p.waitForTimeout(800);
    const cloudHas = ((cloud.store('mc_macros_v1') || {}).favorites || []).length;
    await phone.open('dashboard.html', 2500); const after = await favs(); left += after;
    console.log('run ' + run + ': saved ' + before + ', cloud ' + cloudHas + ', after the next open ' + after);
  }
  await b.close(); process.exit(left === 2 ? 0 : 1);
})();
