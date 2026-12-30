#!/usr/bin/env node
'use strict';
/* test-style-workouts.js: a real workout trained in every training style, on every flagship
   and at every level that offers one (training-styles-roadmap.md). Each version is trained
   the way an athlete meets it, against a stand-in cloud (tools/fake-cloud.js):

     as written, finished -> the style picked by tapping the row -> the same workout,
     finished -> another phone -> back to as written -> a style changed half way.

   What must hold: the lifts, their order and their set counts never move (High volume may
   add one set to a lift); protected cards never move; no set is lost, doubled or left out; as written comes back exactly, with its
   own weights; a workout under way keeps the style it began with; nothing errors.

     node tools/test-style-workouts.js <baseUrl> [--only "mc expert tempo"]
     node tools/test-style-workouts.js <baseUrl> --rehearse    prove the test itself, against
                                                   the faults in tools/style-stand-in.js

   The page contract it drives (a style row works like the level row):
     #mcStyle                          the row, on a program's page and on a split's page
     [data-style-pick]                 opens the choices
     [data-style="written|low|..."]    makes the choice and reloads
     mc_program_style_v1               { mc: 'pyramid', 'mc/2': 'tempo' }: a program, a split
   Only the programs in MC_STYLE.PROGRAMS are trained. */
const { chromium } = require('playwright');
const { FakeCloud } = require('./fake-cloud');
const args = process.argv.slice(2); let base = (args[0] || '').replace(/\/$/, '');
// CI trains a third of the versions on each of three shards; `rehearse` is the planted faults.
const PARTS = ['a', 'b', 'c', 'rehearse'];
const part = (args.find((x) => x.startsWith('--part=')) || '').slice(7);
if (part && !PARTS.includes(part)) { console.error('--part is one of ' + PARTS.join(', ')); process.exit(2); }
const rehearse = part === 'rehearse' || args.includes('--rehearse');
if (!/^http/.test(base)) { console.error('usage: node tools/test-style-workouts.js <baseUrl> [--only "mc expert tempo"] [--rehearse]'); process.exit(2); }
const oi = args.indexOf('--only'), only = oi >= 0 ? args[oi + 1] : '';

require('../mc-style.js');
const S = globalThis.MC_STYLE, NAME = Object.fromEntries(S.ORDER.slice(1).map((s) => [s, S.NAME[s]]));
const HUB = { mc: 'cat-mc.html', ss: 'cat-strength.html', ks: 'cat-ks.html', mm: 'cat-mm.html', pmc: 'cat-pmc.html', hv: 'cat-hv.html', btl: 'cat-btl.html' };
// Six different workouts a program, so its splits, weeks and days each get trained.
const PAGES = {
  mc: ['mc-s1-chest-shoulders.html?w=2', 'mc-s2-legs.html?w=3', 'mc-s3-back.html?w=1', 'mc-s4-chest-tris.html?w=4', 'mc-s5-pull.html?w=2', 'mc-s1-legs.html?w=1'],
  ss: ['cat-strength.html?day=legs&week=1', 'cat-strength.html?day=chest&week=2', 'cat-strength.html?day=back_shoulders&week=3', 'cat-strength.html?day=legs&week=4', 'cat-strength.html?day=chest&week=5', 'cat-strength.html?day=legs&week=6'],
  ks: ['kitchen-sink.html?week=1&day=1', 'iron-engine.html?week=2&day=2', 'kitchen-sink-s3.html?week=3&day=1', 'kitchen-sink-s4.html?week=1&day=1', 'kitchen-sink-s5.html?week=2&day=1', 'kitchen-sink-s6.html?week=3&day=1'],
  mm: ['mm-p1.html?week=1&day=1', 'mm-p2.html?week=2&day=2', 'mm-p3.html?week=3&day=3', 'mm-p1.html?week=4&day=4', 'mm-p2.html?week=5&day=1', 'mm-p3.html?week=1&day=2'],
  pmc: ['pmc-workout.html#split1_legs-w2', 'pmc-workout.html#split2_chest-w1', 'pmc-workout.html#split3_shoulders-w3', 'pmc-workout.html#split4_legs2-w2', 'pmc-workout.html#split5_push-w4', 'pmc-workout.html#split6_backtraps-w1'],
  hv: ['hv-block.html?week=1&day=1', 'hv-block.html?week=2&day=2', 'hv-block.html?week=3&day=4', 'hv-block.html?week=1&day=5', 'hv-block.html?week=2&day=1', 'hv-block.html?week=3&day=2'],
  btl: ['btl-block.html?week=2&day=1', 'btl-block.html?week=3&day=2', 'btl-block.html?week=4&day=4', 'btl-block.html?week=5&day=5', 'btl-block.html?week=6&day=1', 'btl-block.html?week=7&day=2']
};
// A split that trains its own style: [program, its page, a workout in it, a workout in another split].
const SPLITS = [['mc', 'mc-split2.html', 'mc-s2-legs.html?w=1', 'mc-s1-legs.html?w=1'], ['ks', 'kitchen-sink-s3.html', 'kitchen-sink-s3.html?week=1&day=1', 'kitchen-sink.html?week=1&day=1'],
  ['pmc', 'pmc-split2.html', 'pmc-workout.html#split2_legs-w1', 'pmc-workout.html#split1_legs-w1'],
  ['mm', 'mm-p2.html', 'mm-p2.html?week=1&day=1', 'mm-p1.html?week=1&day=1']];
// Work no style may touch, by what the card itself says.
const PROTECTED = /amrap|fail|max|drop|cluster|→|\+|ladder|back-off|\(test\)|anchor/i;

let pass = 0, browser; const fails = [];
const ok = (name, got, want) => { if (JSON.stringify(got) === JSON.stringify(want)) return void pass++; fails.push(name); console.error('  ✗ ' + name + ': got ' + JSON.stringify(got).slice(0, 200) + ', want ' + JSON.stringify(want).slice(0, 200)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ET = (d, t) => '2026-11-' + d + 'T' + (t || '18:00') + ':00-05:00';
async function until(fn, want, ms) { const end = Date.now() + (ms || 8000); let v; do { v = await fn(); if (v === want) return v; await sleep(150); } while (Date.now() < end); return v; }

async function phone(cloud, prog, level, when) {
  const d = await cloud.device(browser, { base, at: when, seed: { mc_program_level_v1: JSON.stringify({ [prog]: level }), mc_prefs_v1: JSON.stringify({ autoRest: false, autoMoveLog: false }) } });
  if (rehearse) await require('./style-stand-in').install(d.ctx, base);
  return d;
}
async function open(d, url) {
  await d.page.goto('about:blank');
  await d.open(url, 300); await d.page.waitForSelector('.mcl-strip', { state: 'attached' }); await sleep(900);
}
// Read by the same code as the lock: name, sets, how many, rest, note.
const cards = async (d) => (await d.page.evaluate(require('./original-lock').READ)).map((c) => ({ name: c[0], sets: c[1], n: c[2], note: c[4], text: c.join(' | ') }));
const show = (cs) => cs.map((c) => c.text);
async function tick(d, n, lb) {
  let i = 0;
  for (; i < n; i++) {
    const did = await d.page.evaluate((w) => {
      for (const card of [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip'))) {
        const wrap = card.querySelector('.mcl-wrap');
        if (!wrap || !wrap.classList.contains('open')) card.querySelector('.mcl-strip').click();
        const ck = card.querySelector('.mcl-wrap .mcl-row:not(.mcl-carried) .mcl-ck:not(.done)');
        if (!ck) continue;
        const row = ck.closest('.mcl-row'), box = row.querySelector('.mcl-w');
        if (box) { box.value = w; box.dispatchEvent(new Event('input', { bubbles: true })); }
        ck.click(); return true;                         // the reps stay as the program prefilled them
      }
      return false;
    }, String(lb));
    if (!did) break;
    await sleep(40);
  }
  return i;
}
const finish = async (d) => { await d.page.evaluate(() => _FW.confirm()); await sleep(900); await d.page.evaluate(() => MC_SYNC.push()); await sleep(300); };
const logs = (d) => d.page.evaluate(() => MC_LOG.readAllWorkouts().map((w) => MC_LOG.readSets(w).length));
// The weight waiting in the first of these lifts that takes one.
const weightOn = (d, lifts) => d.page.evaluate((lifts) => {
  const all = [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip') && c.offsetParent !== null);
  for (const i of lifts) { if (!all[i].querySelector('.mcl-wrap.open')) all[i].querySelector('.mcl-strip').click(); const b = all[i].querySelector('.mcl-w'); if (b) return +b.value; }
  return null;
}, lifts);
async function choose(d, page, style) {
  await d.open(page, 900);
  if (/^cat-strength/.test(page)) { const all = d.page.getByText('All Workouts').first(); if (await all.isVisible().catch(() => false)) await all.click(); }
  await d.page.click('#mcStyle [data-style-pick]');
  await Promise.all([d.page.waitForNavigation(), d.page.click('#mcStyle [data-style="' + style + '"]')]);
}

async function train(prog, level, style, url) {
  const who = [prog, level, style].join(' '), c = new FakeCloud(), a = await phone(c, prog, level, ET('03'));
  await open(a, url);
  const was = await cards(a), total = was.reduce((n, x) => n + x.n, 0);
  ok(who + ': as written, every set ticks', await tick(a, 200, 100), total);
  await finish(a);

  await a.at(ET('04')); await choose(a, HUB[prog], style);
  ok(who + ': the row names the style', await a.page.evaluate((n) => document.getElementById('mcStyle').textContent.includes(n), NAME[style]), true);
  ok(who + ': the choice is saved', ((await a.get('mc_program_style_v1')) || {})[prog], style);
  await open(a, url);
  const now = await cards(a);
  ok(who + ': same lifts, same order', now.map((x) => x.name), was.map((x) => x.name));
  ok(who + ': same number of sets on every lift', now.map((x, i) => x.n - was[i].n).filter((d) => d && !(style === 'volume' && d === 1)), []);
  // Kitchen Sink and High-Volume show a tempo beside the sets, not in them, so there the note tells.
  // In other styles a note can change on a lift that stays as written.
  const total2 = now.reduce((n, x) => n + x.n, 0), last = was.map((x, i) => i).filter((i) => was[i].sets !== now[i].sets || (style === 'tempo' && ['ks', 'hv'].includes(prog) && was[i].note !== now[i].note));
  ok(who + ': the workout shows the style', now.some((x, i) => x.text !== was[i].text), true);
  const safe = was.map((x, i) => (PROTECTED.test(x.sets + ' ' + x.name) ? i : -1)).filter((i) => i >= 0);
  ok(who + ': protected lifts are as written', safe.map((i) => now[i].sets), safe.map((i) => was[i].sets));
  ok(who + ': every set ticks', await tick(a, 200, 60), total2);
  await finish(a);
  ok(who + ': two workouts, every set in both', (await logs(a)).sort((x, y) => x - y), [total, total2]);
  ok(who + ': the cloud has every set', await until(() => c.rows.length, total + total2), total + total2);
  await a.open('workout-logs.html', 900);
  ok(who + ': History names the style, once', await a.page.evaluate((n) => [...document.querySelectorAll('.log-card')].filter((x) => (x.querySelector('.log-header') || x).textContent.includes(n)).length, NAME[style]), 1);

  const b = await phone(c, prog, level, ET('04', '20:00')); await b.open('dashboard.html', 2200); await open(b, url);
  ok(who + ': another phone shows the same workout', show(await cards(b)), show(now));

  await a.at(ET('05')); await choose(a, HUB[prog], 'written'); await open(a, url);
  ok(who + ': as written comes back exactly', show(await cards(a)), show(was));
  const w = await weightOn(a, last);
  ok(who + ': with its own last weight', w >= 100 ? 'its own' : w, 'its own');

  // Changed half way: today's workout ends in the style it began with.
  await tick(a, 3, 100); await choose(a, HUB[prog], style); await open(a, url);
  ok(who + ': a workout under way keeps its style', show(await cards(a)), show(was));
  ok(who + ': and its ticks', await a.page.evaluate(() => document.querySelectorAll('.mcl-ck.done').length), 3);
  await tick(a, 200, 100); await finish(a);
  ok(who + ': it finishes as one whole workout', (await logs(a)).sort((x, y) => x - y), [total, total, total2]);
  await a.at(ET('06')); await open(a, url);
  ok(who + ': the next workout has the new style', show(await cards(a)), show(now));
  const w2 = await weightOn(a, last); ok(who + ': with the style\'s own last weight', w2 && w2 < 100 ? 'its own' : w2, 'its own');
  ok(who + ': no page errors', a.errors.concat(b.errors), []);
  await a.ctx.close(); await b.ctx.close();
}

async function split([prog, page, inside, outside]) {
  const who = prog + ' split', a = await phone(new FakeCloud(), prog, 'expert', ET('03'));
  await open(a, inside); const was = await cards(a);
  await choose(a, HUB[prog], 'low'); await open(a, inside); const low = await cards(a);
  ok(who + ': the program choice reaches the split', JSON.stringify(show(low)) !== JSON.stringify(show(was)), true);
  await open(a, outside); const other = await cards(a);
  await choose(a, page, 'written'); await open(a, inside);
  ok(who + ': the split goes its own way', show(await cards(a)), show(was));
  await open(a, outside);
  ok(who + ': the other splits do not move', show(await cards(a)), show(other));
  ok(who + ': no page errors', a.errors, []);
  await a.ctx.close();
}

// Several workouts on one page: one under way in a style does not hold the others to it.
const DAYS = [['ss', 'cat-strength.html?day=legs&week=1', 'cat-strength.html?day=chest&week=1'], ['ks', 'kitchen-sink.html?week=1&day=1', 'kitchen-sink.html?week=1&day=2'], ['pmc', 'pmc-workout.html#split1_legs-w1', 'pmc-workout.html#split1_back-w1'], ['hv', 'hv-block.html?week=1&day=1', 'hv-block.html?week=1&day=2'], ['mm', 'mm-p1.html?week=1&day=1', 'mm-p1.html?week=1&day=2'], ['btl', 'btl-block.html?week=2&day=1', 'btl-block.html?week=2&day=2']];
async function days([prog, first, second]) {
  const who = prog + ' days', a = await phone(new FakeCloud(), prog, 'expert', ET('03'));
  await open(a, second); const plain = await cards(a);
  await open(a, first); const was = await cards(a); await tick(a, 2, 100);
  await choose(a, HUB[prog], 'low'); await open(a, second);
  ok(who + ': another workout takes the new style', JSON.stringify(show(await cards(a))) !== JSON.stringify(show(plain)), true);
  await open(a, first);
  ok(who + ': the one under way keeps its own', show(await cards(a)), show(was));
  ok(who + ': no page errors', a.errors, []);
  await a.ctx.close();
}

// A workout no style touches: the cards are as written, and its sets are saved that way,
// so its last weights, and a strength test, are found again.
const PLAIN = [['hv', 'hv-block.html?week=4&day=1'], ['btl', 'btl-block.html?week=8&day=1'], ['pmc', 'pmc-workout.html#split5_core-w1']];
async function plain([prog, url]) {
  const who = prog + ' plain', a = await phone(new FakeCloud(), prog, 'expert', ET('03'));
  await open(a, url); const was = await cards(a);
  await choose(a, HUB[prog], 'low'); await open(a, url);
  ok(who + ': as written with a style on', show(await cards(a)), show(was));
  await tick(a, 1, 100); await sleep(300);
  const st = await a.page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('mc_setlog_v1') || '{}')).flat().flatMap((s) => Object.values((s && s.sets) || {})).map((s) => s.st || ''));
  ok(who + ': saved as written', st, ['']);
  ok(who + ': no page errors', a.errors, []);
  await a.ctx.close();
}

// Trained again the same day, on another phone, and with two styles that ask for the same reps.
const SAME = [['mc', 'mc-s5-push.html?w=4', 'heavylight', 'low'], ['ss', 'cat-strength.html?day=chest&week=2', 'low', 'heavylight'], ['ks', 'kitchen-sink-s3.html?week=1&day=1', 'low', 'heavylight'], ['pmc', 'pmc-workout.html#split2_chest-w1', 'low', 'heavylight'], ['hv', 'hv-block.html?week=2&day=2', 'low', 'heavylight'], ['mm', 'mm-p1.html?week=1&day=2', 'low', 'heavylight'], ['btl', 'btl-block.html?week=2&day=1', 'low', 'heavylight']];
async function again([prog, url, one, two]) {
  const who = prog + ' again', c = new FakeCloud(), a = await phone(c, prog, 'expert', ET('03')), b = await phone(c, prog, 'expert', ET('03'));
  const key = async (d) => ((await d.get('mc_program_style_v1')) || {})[prog];
  const sync = async (d) => { await d.open('dashboard.html', 1500); await d.page.evaluate(async () => { await MC_SYNC.pull(); await MC_SYNC.push(); }); await sleep(200); };
  await open(a, url); const was = await cards(a);
  await choose(a, HUB[prog], one); await sleep(1200); await sync(a);
  await sync(b); ok(who + ': a new phone takes the choice', await key(b), one);
  await open(a, url); const first = await cards(a); await tick(a, 200, 60); await finish(a);
  await choose(a, HUB[prog], 'written'); await sleep(1200); await sync(a);
  await open(a, url);
  ok(who + ': finished, then changed: the same workout again takes the change', show(await cards(a)).join() === show(first).join(), false);
  ok(who + ': and is as written', show(await cards(a)), show(was));
  await sync(b);
  ok(who + ': a second change reaches the other phone, opened fresh', await key(b), 'written');
  ok(who + ': and the cloud keeps it', await until(() => c.sync.mc_program_style_v1 && c.sync.mc_program_style_v1.data[prog], 'written'), 'written');

  await a.at(ET('04')); await choose(a, HUB[prog], two); await open(a, url); const other = await cards(a);
  const same = other.map((x, i) => i).filter((i) => other[i].sets === first[i].sets && other[i].sets !== was[i].sets);
  const kept = other.map((x, i) => i).filter((i) => other[i].sets === first[i].sets && other[i].sets === was[i].sets);
  if (prog === 'mc') ok(who + ': the two styles do ask for the same on some lifts', same.length > 0, true);
  if (same.length) ok(who + ': another style\'s weight is not offered', await weightOn(a, same), 0);
  // A hint in an empty weight box reads as filled in, and saves blank.
  await sleep(1800);
  ok(who + ': an empty box shows no weight', await a.page.evaluate(() => [...document.querySelectorAll('.mcl-w')].filter((b) => !b.value && /\d/.test(b.placeholder)).length), 0);
  if (kept.length) ok(who + ': a lift both leave as written carries on', (await weightOn(a, kept)) >= 60, true);
  await tick(a, 200, 40); await finish(a);
  await a.at(ET('05')); await choose(a, HUB[prog], one); await open(a, url);
  const mine = first.map((x, i) => i).filter((i) => first[i].sets !== was[i].sets);
  ok(who + ': back in the first style, its own weight', (await weightOn(a, mine)) >= 60, true);
  const last = await a.page.evaluate(() => [...document.querySelectorAll('.mcl-hist')].filter((x) => x.offsetParent).map((x) => (x.textContent.match(/Last: \d+/) || ['none'])[0])[0]);
  ok(who + ': and its own Last', last, 'Last: 60');
  ok(who + ': no page errors', a.errors.concat(b.errors), []);
  await a.ctx.close(); await b.ctx.close();
}

// "Tap any field to edit": what the athlete typed beats the style, and only a change is saved.
const EDITS = [['ks', 'kitchen-sink.html?week=1&day=1'], ['hv', 'hv-block.html?week=1&day=1'], ['mm', 'mm-p2.html?week=1&day=1']];
async function edits([prog, url]) {
  const who = prog + ' edits', a = await phone(new FakeCloud(), prog, 'expert', ET('03'));
  const type = (i, v) => a.page.evaluate(([i, v]) => { document.querySelectorAll('.editable[data-field="sets"]')[i].click(); const b = document.querySelector('.edit-input'), was = b.value; if (v) b.value = v; b.dispatchEvent(new Event('blur')); return was; }, [i, v]);
  await open(a, url); const was = await cards(a);
  await choose(a, HUB[prog], 'low'); await open(a, url); const low = await cards(a);
  const seen = (await type(1, '')).replace(/\D+/g, ' ');
  ok(who + ': the box opens with what the card says', low[1].sets.replace(/\D+/g, ' ').startsWith(seen), true);
  ok(who + ': closed without a change, nothing is saved', await a.get('mc_ex_edits_v1'), null);
  await type(1, '7, 7, 7, 7'); await open(a, url); const mine = await cards(a);
  ok(who + ': what was typed stays', mine[1].sets.replace(/\D+/g, ' ').trim(), '7 7 7 7');
  ok(who + ': the other lifts keep the style', show(mine.filter((x, i) => i !== 1)), show(low.filter((x, i) => i !== 1)));
  await choose(a, HUB[prog], 'written'); await open(a, url); const back = await cards(a);
  ok(who + ': as written, only the typed lift differs', back.map((x, i) => (x.text === was[i].text ? -1 : i)).filter((i) => i >= 0), [1]);
  ok(who + ': no page errors', a.errors, []);
  await a.ctx.close();
}

(async () => {
  const LEVELS = require('./level-programs').LEVELS, jobs = [];
  Object.keys(S.PROGRAMS).forEach((p) => LEVELS[p].filter((l) => l !== 'novice').forEach((l, i) => Object.keys(NAME).forEach((s, j) => {
    if (s === S.PROGRAMS[p].without) return;             // not offered: it would change nothing
    jobs.push([[p, l, s].join(' '), () => train(p, l, s, PAGES[p][(i * 3 + j) % 6])]);
  })));
  SPLITS.filter((s) => S.PROGRAMS[s[0]]).forEach((s) => jobs.push([s[0] + ' split', () => split(s)]));
  DAYS.filter((s) => S.PROGRAMS[s[0]]).forEach((s) => jobs.push([s[0] + ' days', () => days(s)]));
  EDITS.filter((s) => S.PROGRAMS[s[0]]).forEach((s) => jobs.push([s[0] + ' edits', () => edits(s)]));
  PLAIN.filter((s) => S.PROGRAMS[s[0]]).forEach((s) => jobs.push([s[0] + ' plain', () => plain(s)]));
  SAME.filter((s) => S.PROGRAMS[s[0]]).forEach((s) => jobs.push([s[0] + ' again', () => again(s)]));
  const run = jobs.filter(([n], i) => (part && !rehearse ? i % 3 === PARTS.indexOf(part) : only ? n === only : !rehearse || /^mc expert/.test(n)));
  if (!run.length) { console.error('nothing is called ' + only); process.exit(2); }
  browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const mirror = await require('./site-mirror').open(base, (e) => fails.push(e)), count = run.length; base = mirror.url;
  await Promise.all(Array.from({ length: 4 }, async () => { while (run.length) { const [n, f] = run.shift(); try { await f(); } catch (e) { fails.push(n + ' stopped'); console.error('  ✗ ' + n + ' stopped: ' + e.message.split('\n')[0]); } } }));
  await browser.close(); mirror.close();
  if (rehearse) {
    // The stand-in leaves these out on purpose. The test has to notice each one, and nothing else.
    const want = require('./style-stand-in').MISSING, got = fails.map((f) => f.replace(/^mc expert /, '')).sort();
    const right = JSON.stringify(got) === JSON.stringify(want.slice().sort());
    console.log(right ? 'rehearsal: the test caught all ' + want.length + ' planted faults and passed the other ' + pass + ' checks' : 'rehearsal FAILED: caught ' + JSON.stringify(got) + ', planted ' + JSON.stringify(want));
    process.exit(right ? 0 : 1);
  }
  console.log(fails.length ? 'test-style-workouts: ' + fails.length + ' FAILED of ' + (pass + fails.length) : 'test-style-workouts: all ' + pass + ' checks passed over ' + count + ' versions');
  process.exit(fails.length ? 1 : 0);
})();
