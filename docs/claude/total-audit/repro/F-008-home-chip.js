// F-008: Home's "high set count" chip never runs. It asks for the cloud 240 lines before
// mc-supabase.js loads. Prints how often the count was requested, then what the chip would
// look like if it were. Exits 1 while the unused chip is still in the page.
// node docs/claude/total-audit/repro/F-008-home-chip.js <baseUrl>
const { chromium } = require('playwright'), { fixtureContext } = require('../../../../tools/fixture-harness.js');
(async () => {
  const b = await chromium.launch(); let there = 0;
  for (let run = 1; run <= 4; run++) {
    const early = run > 2;   // runs 3 and 4 hand the page its cloud module before the chip asks
    const c = await fixtureContext(b, { today: '2026-12-30T17:00:00Z' }), p = await c.newPage();
    await p.addInitScript((early) => {
      window.__asked = 0; const vol = () => { window.__asked++; return Promise.resolve({ Chest: 24, Back: 12 }); };
      let sb = early ? { configured: true, getWeeklyVolume: vol } : undefined;
      Object.defineProperty(window, 'MC_SB', { configurable: true, get: () => sb, set: (v) => { sb = v; v.getWeeklyVolume = vol; } });
    }, early);
    await p.goto(process.argv[2] + '/dashboard.html'); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({ asked: window.__asked, places: document.querySelectorAll('.hero-fatigue').length, chips: [...document.querySelectorAll('.hero-fatigue-chip')].filter((e) => e.offsetParent).map((e) => e.textContent + ' ' + getComputedStyle(e).color) }));
    console.log('run ' + run + (early ? ' (cloud module first)' : ' (as the page is)'), JSON.stringify(r)); there += r.places; await c.close();
  }
  await b.close(); process.exit(there ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
