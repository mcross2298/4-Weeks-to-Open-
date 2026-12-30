#!/usr/bin/env node
'use strict';
/* check-level-screens.js: every Novice and Advanced screen, held to what the Expert ones
   are (levels-roadmap.md). The layout, contrast and touch gates open each page with no
   level chosen, which is Expert, so a level's own workouts were never measured.

   The training styles (mc-style.js) are measured the same way, as "mc expert pyramid".

   Per version: the program page, the level picker, and a workout with a set ticked.
     320px   every weight and reps box is 44px wide, nothing is off screen (check-set-rows.js)
             no text runs under a card's ⋯ button, and the page does not scroll sideways
     390px   dark and light: no text under WCAG AA (check-contrast.js), and no kind of
             small control or small text that Expert does not have (check-touch-targets.js)

     node tools/check-level-screens.js <baseUrl> [--only "ks novice"]                  */
const { chromium } = require('playwright');
const fontCache = require('./font-cache');
const ROWS = require('./check-set-rows'), TOUCH = require('./check-touch-targets'), INK = require('./check-contrast');
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!base) { console.error('usage: node tools/check-level-screens.js <baseUrl> [--only "ks novice"]'); process.exit(2); }
const at = process.argv.indexOf('--only'), only = at > 0 ? process.argv[at + 1] : '';
require('../mc-style.js');
const HUB = { mc: 'cat-mc.html', ss: 'cat-strength.html', ks: 'cat-ks.html', mm: 'cat-mm.html', pmc: 'cat-pmc.html', hv: 'cat-hv.html', btl: 'cat-btl.html' };
// One workout of every shape a level gives: pairs, tri-sets, clusters, drops, late weeks.
const WORKOUTS = {
  'mc novice': ['mc-s5-push.html?w=1', 'mc-s5-pull.html?w=1', 'mc-s5-legs.html?w=8'], 'mc advanced': ['mc-s1-back.html?w=1', 'mc-s1-legs2.html?w=1', 'mc-s3-shoulders-tris.html?w=3'],
  'ss novice': ['cat-strength.html?day=full-a&week=1', 'cat-strength.html?day=full-b&week=6', 'cat-strength.html?day=full-c&week=3'],
  'ss advanced': ['cat-strength.html?day=legs&week=1', 'cat-strength.html?day=chest&week=4', 'cat-strength.html?day=back_shoulders&week=6'],
  'ks novice': ['kitchen-sink-s5.html?week=1&day=1', 'kitchen-sink-s5.html?week=8&day=3', 'kitchen-sink-s5.html?week=5&day=5'],
  'ks advanced': ['kitchen-sink.html?week=1&day=1', 'iron-engine.html?week=2&day=2', 'kitchen-sink-s6.html?week=4&day=1'],
  'mm novice': ['mm-p1.html?week=1&day=1', 'mm-p2.html?week=4&day=3', 'mm-p3.html?week=2&day=5'], 'mm advanced': ['mm-p1.html?week=1&day=1', 'mm-p2.html?week=5&day=2', 'mm-p3.html?week=3&day=3'],
  'pmc advanced': ['pmc-workout.html#split1_chest-w1', 'pmc-workout.html#split1_legs-w4', 'pmc-s7-giant.html'], 'hv advanced': ['hv-block.html?week=1&day=1', 'hv-block.html?week=4&day=1', 'hv-block.html?week=2&day=3'],
  'btl advanced': ['btl-block.html?week=1&day=1', 'btl-block.html?week=4&day=5', 'btl-block.html?week=8&day=2']
};
// A program whose parts choose their own style starts with one part's page; the rest are workouts.
const STYLED = { mc: ['mc-split1.html', 'mc-s1-legs.html?w=1', 'mc-s4-bis-tris.html?w=2'],
  ss: ['cat-strength.html?day=chest&week=1', 'cat-strength.html?day=back_shoulders&week=5'],
  ks: ['kitchen-sink-s3.html', 'kitchen-sink.html?week=1&day=1', 'iron-engine.html?week=2&day=2'],
  pmc: ['pmc-split2.html', 'pmc-workout.html#split1_legs-w1', 'pmc-workout.html#split4_bistris-w2'],
  hv: ['hv-block.html?week=1&day=1', 'hv-block.html?week=2&day=2', 'hv-block.html?week=4&day=1'],
  mm: ['mm-p2.html', 'mm-p1.html?week=1&day=1', 'mm-p3.html?week=3&day=2'],
  btl: ['btl-block.html?week=1&day=1', 'btl-block.html?week=3&day=2', 'btl-block.html?week=8&day=1'] };
const LIST = /split\d\.html|(kitchen-sink-s3|mm-p2)\.html$/;                 // a page that lists workouts
Object.keys(globalThis.MC_STYLE.PROGRAMS).forEach((p) => ['pyramid', 'tempo', 'highreps'].filter((s) => s !== globalThis.MC_STYLE.PROGRAMS[p].without).forEach((s) => { WORKOUTS[p + ' expert ' + s] = STYLED[p]; }));
// Text that runs under a card's own ⋯ button.
const UNDER = () => [...document.querySelectorAll('.mc-meatball')].reduce((bad, btn) => {
  const B = btn.getBoundingClientRect(), w = document.createTreeWalker(btn.parentElement, 4); let n;
  while (B.width && (n = w.nextNode())) {
    if (!n.data.trim() || btn.contains(n)) continue;
    const R = document.createRange(); R.selectNodeContents(n);
    if ([...R.getClientRects()].some((q) => q.right > B.left + 1 && q.left < B.right && q.bottom > B.top + 1 && q.top < B.bottom - 1)) bad.push(n.data.trim().slice(0, 30));
  }
  return bad;
}, []);
let checks = 0; const fails = [];
const check = (name, ok, got) => { checks++; if (!ok) fails.push(name + (got === undefined ? '' : ': ' + JSON.stringify(got))); };

(async () => {
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const fonts = await fontCache.prepare();
  async function screen(prog, level, url, width, theme, act, run) {
    const ctx = await browser.newContext({ viewport: { width, height: width < 390 ? 568 : 844 }, serviceWorkers: 'block' });
    try {
      await ctx.route((u) => !base.includes(u.host), (r) => r.abort());
      await fonts.install(ctx);
      const [lv, style] = level.split(' ');
      await ctx.addInitScript(([l, t, s]) => {
        sessionStorage.setItem('mc_launched', '1'); localStorage.setItem('mc_program_level_v1', l); localStorage.setItem('mc_theme_mode', t);
        localStorage.setItem('mc_prefs_v1', '{"autoRest":false}'); if (s) localStorage.setItem('mc_program_style_v1', s);
      }, [JSON.stringify({ [prog]: lv }), theme, style && JSON.stringify({ [prog]: style })]);
      const p = await ctx.newPage(), errs = [];
      p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(12000);
      await p.goto(base + '/' + url, { waitUntil: 'load' });
      if (act === 'pick') { await p.click(style ? '[data-style-pick]' : '[data-lv="pick"]'); await p.waitForTimeout(400); }
      else if (act === 'train') {
        await p.waitForSelector('.mcl-strip', { state: 'attached' }); await p.waitForTimeout(700);
        await p.evaluate(() => {
          const card = [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].find((c) => c.querySelector('.mcl-strip'));
          if (!card.querySelector('.mcl-wrap').classList.contains('open')) card.querySelector('.mcl-strip').click();
          const r = card.querySelector('.mcl-row'); r.querySelector('.mcl-w').value = '50'; r.querySelector('.mcl-r').value = '8'; r.querySelector('.mcl-ck').click();
        });
        await p.waitForTimeout(600);
      } else await p.waitForTimeout(800);
      const out = await run(p);
      check(prog + ' ' + level + ' ' + url + ' has no page errors', !errs.length, errs);
      return out;
    } finally { await ctx.close(); }
  }
  const small = (p) => p.evaluate(TOUCH.PROBE, { sel: TOUCH.SEL, floor: TOUCH.FLOOR, eps: TOUCH.EPS, icon: TOUCH.ICON_RATIO, text: TOUCH.TEXT_FLOOR });
  // What is small, by element and size: "span.pl-fact 12px". One more label of a kind
  // Expert already has is not a new problem; a new kind is.
  const kinds = (r) => [...new Set(['targets', 'icons', 'smallText'].reduce((o, k) => o.concat(r[k].map((x) => k + ' ' + x.replace(/ ".*"/, '').replace(/#\S+/, '').replace(/ \d+x/, ' '))), []))];
  const seen = {};
  const expert = (prog, act, theme) => {
    const k = [prog, act, theme].join();
    return seen[k] || (seen[k] = (async () => {
      let all = [];
      for (const url of act === 'train' ? WORKOUTS[prog + ' advanced'].concat((STYLED[prog] || []).filter((u) => !LIST.test(u))) : [HUB[prog]].concat((STYLED[prog] || []).filter((u) => !act && LIST.test(u)))) all = all.concat(kinds(await screen(prog, 'expert', url, 390, theme, act, small)));
      return all;
    })());
  };

  const jobs = [];
  Object.keys(WORKOUTS).filter((v) => !only || v === only).forEach((v) => {
    const prog = v.split(' ')[0], level = v.slice(prog.length + 1);
    [[HUB[prog], ''], [HUB[prog], 'pick']].concat(WORKOUTS[v].map((u) => [u, LIST.test(u) ? '' : 'train'])).forEach(([url, act]) => {
      const who = v + ' ' + url + (act === 'pick' ? ', picker open' : '');
      jobs.push([who, () => screen(prog, level, url, 320, 'dark', act, async (p) => {
        const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        check(who + ' does not scroll sideways at 320px', wide <= 1, wide);
        if (act === 'train') { const r = await p.evaluate(ROWS.PROBE, { W: 320, MIN_INPUT: ROWS.MIN_INPUT }); check(who + ' fits a 320px phone', r.rows > 0 && !r.bad.length, r); const u = await p.evaluate(UNDER); check(who + ' keeps its text clear of the ⋯ button', !u.length, u); }
      })]);
      ['dark', 'light'].forEach((theme) => jobs.push([who + ' ' + theme, async () => {
        const mine = await screen(prog, level, url, 390, theme, act, async (p) => {
          const c = await p.evaluate(INK.PROBE, Object.assign({ keep: 20 }, INK.MIN_RATIO));
          check(who + ' is readable, ' + theme, !c.bad, c.worst);
          return small(p);
        });
        const mineKinds = kinds(mine);
        if (!mineKinds.length) return;
        const known = await expert(prog, act, theme);
        const extra = mineKinds.filter((x) => known.indexOf(x) < 0);
        check(who + ' adds no small control or text, ' + theme, !extra.length, extra);
      }]));
    });
  });
  if (!jobs.length) { console.error('no version called ' + only); process.exit(2); }
  const n = jobs.length;
  await Promise.all([1, 2, 3, 4, 5, 6].map(async () => {
    while (jobs.length) { const [who, f] = jobs.shift(); try { await f(); } catch (e) { fails.push(who + ' stopped: ' + e.message.split('\n')[0]); } }
  }));
  await browser.close();
  fails.forEach((f) => console.error('  ✗ ' + f.slice(0, 700)));
  console.log(fails.length ? 'check-level-screens: ' + fails.length + ' FAILED of ' + checks : 'check-level-screens: ' + n + ' screens, ' + checks + ' checks passed');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('TOOL FAULT:', e); process.exit(2); });
