#!/usr/bin/env node
'use strict';
/* original-lock.js: the flagship programs as written cannot change by accident
   (training-styles-roadmap.md). Three locks, all in tools/original-lock.json:

     data     every flagship workout, at every level and week, and the owner's Original:
              lifts, order, pairing, sets, rest and notes.
     badges   the labels on those lifts (Low Rep, Drop Set and so on).
     screens  the same workouts as an athlete's phone shows them, when nobody has picked
              a training style.

     node tools/original-lock.js                      check the data (seconds, no browser)
     node tools/original-lock.js <baseUrl>            check the screens too, on any build,
                                                      the live site included
     node tools/original-lock.js <baseUrl> --part=a   half of the screens (CI)
     node tools/original-lock.js <baseUrl> --part=broken   all of them, with an unreadable style saved:
                                                      the athlete must still get the original
     node tools/original-lock.js <baseUrl> --update   record all three again
     node tools/original-lock.js --update-badges      record the badges alone, no browser

   --update is only for a program change the owner approved, in the pull request that makes
   it. Never use it to turn a style's pull request green: a style may not move the original.
   The owner's saved edits live in the cloud, which these runs do not reach. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { load, loadOriginal, LEVELS } = require('./level-programs');
const agree = require('./card-agrees');
const FILE = path.join(__dirname, 'original-lock.json');
const args = process.argv.slice(2), base = (args.find((a) => /^https?:/.test(a)) || '').replace(/\/$/, '');
const update = args.includes('--update'), broken = args.includes('--part=broken');
const oi = args.indexOf('--only'), only = oi >= 0 ? args[oi + 1] : '';
const PARTS = ['a', 'b', 'broken'];   // CI splits the screens over two machines
const part = PARTS.indexOf((args.find((a) => /^--part=/.test(a)) || '').slice(7).replace('broken', ''));
const hash = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 12);
const STORE = 'mc_program_style_v1';

function programs() {
  const out = [];
  Object.keys(LEVELS).forEach((p) => {
    LEVELS[p].forEach((l) => load(p, l).forEach((d) => out.push([p, l, d])));
    if (p !== 'btl') loadOriginal(p).forEach((d) => out.push([p, 'original', d]));   // Built to Last has one version
  });
  return out.map(([p, l, d]) => ({ p, l, d, key: [p, l, d.id, d.n || '', d.day, 'week ' + d.week].filter(Boolean).join(' | ') }));
}
function url({ p, d }) {
  if (p === 'mc') return 'mc-' + d.id + '.html?w=' + d.week;
  if (p === 'ss') return 'cat-strength.html?day=' + d.id + '&week=' + d.week;
  if (p === 'pmc') return d.id === 'split7' ? 'pmc-s7-giant.html' : 'pmc-workout.html#' + d.id + '-w' + d.week;
  return ({ hv: 'hv-block', btl: 'btl-block', mm: 'mm-' + d.id }[p] || d.id) + '.html?week=' + d.week + '&day=' + d.n;
}
// What a card tells the athlete to do. Not its icons or layout: those may be redesigned.
const READ = () => [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip') && c.offsetParent !== null).map((c) => {
  const t = (s) => { const e = c.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  const r = (c.closest('.ss-card') || c).querySelector('.rest-timer'), g = window.MCSetlogUtil;
  return [t('.mcl-strip-name'), t('.a-reps') || t('.a-ss-reps') || t('.ex-meta') || t('.ex-sets'), g ? g.plannedSetCount(c) : 0, r ? r.dataset.secs || r.dataset.rest : '', t('.a-notes,.ex-note')];
});

function compare(kind, want, got) {
  const bad = [];
  Object.keys(want).forEach((k) => { if (!(k in got)) bad.push('missing   ' + k); else if (got[k] !== want[k]) bad.push('changed   ' + k); });
  Object.keys(got).forEach((k) => { if (!(k in want)) bad.push('unlisted  ' + k); });
  if (!Object.keys(want).length) bad.push('nothing is recorded');
  bad.slice(0, 40).forEach((b) => console.error('  ✗ ' + kind + ': ' + b));
  if (bad.length > 40) console.error('  … and ' + (bad.length - 40) + ' more');
  console.log('original-lock ' + kind + ': ' + (bad.length ? bad.length + ' FAILED of ' : 'all ') + Object.keys(want).length + (bad.length ? '' : ' workouts are as written'));
  return !bad.length;
}

async function screens(all) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch(process.env.MC_CHROMIUM ? { executablePath: process.env.MC_CHROMIUM } : {});
  const got = {}, seen = {}, cards = {}, errs = [], jobs = [];
  const mirror = await require('./site-mirror').open(base, (e) => errs.push(e)), here = new URL(mirror.url).origin, root = mirror.url;
  function stores(w) {
    const s = { mc_program_level_v1: JSON.stringify({ [w.p]: w.l === 'original' ? 'expert' : w.l }) };
    if (w.l === 'original') { s.mc_pm_owner_seen = '1'; s.mc_program_version_v1 = JSON.stringify({ [w.p]: 'original' }); }
    if (broken) s[STORE] = w.d.week % 2 ? '{"' + w.p + '":' : JSON.stringify({ [w.p]: 'no-such-style' });
    return s;
  }
  // Every page load starts from an empty phone holding only these stores.
  async function group(list) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    try {
      await ctx.route((u) => u.origin !== here, (r) => r.abort().catch(() => {}));
      await ctx.addInitScript((s) => { localStorage.clear(); sessionStorage.clear(); sessionStorage.setItem('mc_launched', '1'); Object.keys(s).forEach((k) => localStorage.setItem(k, s[k])); }, stores(list[0]));
      for (const w of list) {
        const p = await ctx.newPage(); p.setDefaultTimeout(30000);
        p.on('pageerror', (e) => errs.push(w.key + ': ' + e.message));
        try {
          await p.goto(root + '/' + url(w), { waitUntil: 'load' });
          await p.waitForSelector('.mcl-strip', { state: 'attached' });
          // Read until two readings agree: cards are dressed in several passes.
          let was = '', now = '';
          for (let i = 0; i < 40; i++) { now = JSON.stringify(await p.evaluate(READ)); if (now === was && now !== '[]') break; was = now; await p.waitForTimeout(250); }
          seen[w.key] = JSON.parse(now); got[w.key] = hash(seen[w.key]); cards[w.key] = await p.evaluate(agree.CARDS);
        } catch (e) { errs.push(w.key + ': ' + e.message.split('\n')[0]); } finally { await p.close(); }
      }
    } finally { await ctx.close(); }
  }
  // Batches share a program, a level and, for the unreadable-style run, a kind of bad value.
  const by = {}; all.forEach((w) => { const k = JSON.stringify(stores(w)); (by[k] = by[k] || []).push(w); });
  Object.values(by).forEach((l) => { while (l.length) jobs.push(l.splice(0, 12)); });
  await Promise.all(Array.from({ length: +process.env.LOCK_WORKERS || 5 }, async () => { while (jobs.length) await group(jobs.shift()); }));
  await browser.close(); mirror.close();
  if (process.env.LOCK_DUMP) fs.writeFileSync(process.env.LOCK_DUMP, JSON.stringify({ seen, cards }, null, 1));
  errs.slice(0, 20).forEach((e) => console.error('  ✗ page error: ' + e));
  return { got, cards, ok: !errs.length };
}

module.exports = { READ };
if (require.main === module) (async () => {
  if (broken && !fs.existsSync(path.join(__dirname, '..', 'mc-style.js'))) return console.log('original-lock: training styles are not built yet, so none can be unreadable');
  const all = programs().filter((w) => !only || (w.key + ' |').startsWith(only)), keys = new Set(all.map((w) => w.key));
  if (keys.size !== all.length) throw new Error('two workouts share a name');
  const lock = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { data: {}, screens: {} };
  const pick = (o) => (only ? Object.fromEntries(Object.entries(o).filter(([k]) => (k + ' |').startsWith(only))) : o);
  const labels = 'badges on ' + all.reduce((n, w) => n + w.d.groups.reduce((m, g) => m + g.lifts.filter((x) => (x.badges || []).length).length, 0), 0) + ' lifts';
  // Badges are held apart, so relabelling a lift never looks like changing it. test-badges.js says whether a badge is true.
  const badges = Object.fromEntries(all.map((w) => [w.key, hash(w.d.groups.map((g) => g.lifts.map((x) => [x.name, x.badges || []])))]));
  all.forEach((w) => w.d.groups.forEach((g) => g.lifts.forEach((x) => { delete x.badges; })));
  const data = Object.fromEntries(all.map((w) => [w.key, hash(w.d.groups)]));
  if (args.includes('--update-badges')) {
    if (only) { console.error('--update-badges needs every program'); process.exit(2); }
    fs.writeFileSync(FILE, JSON.stringify(Object.assign({}, lock, { badges }), null, 1) + '\n');
    return console.log('recorded the badges of ' + all.length + ' workouts');
  }
  const mine = all.filter((w, i) => part < 0 || i % 2 === part);
  const shown = base ? await screens(mine) : null;
  if (update) {
    if (!base || only || broken || part >= 0 || !shown.ok) { console.error('--update needs a <baseUrl>, every program, and no page errors'); process.exit(2); }
    fs.writeFileSync(FILE, JSON.stringify({ data, badges, screens: Object.fromEntries(all.map((w) => [w.key, shown.got[w.key]])) }, null, 1) + '\n');
    return console.log('recorded ' + all.length + ' workouts');
  }
  let ok = compare('data', pick(lock.data), data);
  ok = compare(labels, pick(lock.badges || {}), badges) && ok;
  if (shown) ok = compare(broken ? 'screens, unreadable style' : 'screens', Object.fromEntries(Object.entries(pick(lock.screens)).filter(([k]) => part < 0 || !keys.has(k) || mine.some((w) => w.key === k))), shown.got) && shown.ok && ok;
  if (shown && !broken) ok = agree.report(mine, shown.cards) && ok;
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e.message); process.exit(1); });
