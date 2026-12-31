'use strict';
/* card-agrees.js: every part of a card says the same thing (total audit G-C).

   Used by tools/original-lock.js, which already opens every flagship workout, so this adds
   a second look at the same pages and no page loads of its own. For each lift on the screen:

     rows      as many sets to log as the sets it prescribes, and at least one
     count     "0/4" on the card is the number of rows
     timer     there is one, and its label is the time it counts and the rest in the plan
     tempo     the badge is the tempo in the plan, whole
     note      a set count or a tempo named in the note is the lift's own
     name      the lift is the one the plan has in that place

   The plan's sets are read here, not by the app's own reader. `node tools/card-agrees.js`
   runs the check on made-up cards, right and wrong, to prove it still sees each fault. */

// Runs in the page.
const CARDS = () => [...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter((c) => c.querySelector('.mcl-strip') && c.offsetParent !== null).map((c) => {
  const U = window.MCSetlogUtil, box = c.closest('.ss-card') || c, t = (s, from) => { const e = (from || c).querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
  if (U && U.ensureRowsBuilt) U.ensureRowsBuilt(c);
  const r = c.querySelector('.rest-timer') || box.querySelector('.rest-timer');
  return { name: t('.mcl-strip-name'), strip: t('.mcl-strip-count'), rows: c.querySelectorAll('.mcl-wrap .mcl-row .mcl-ck').length, extra: [...c.querySelectorAll('.mcl-wrap .mcl-row')].filter((r) => r.querySelector('.mcl-ck') && !/^\d/.test(r.textContent.trim())).length,
    timer: r ? { secs: +(r.dataset.secs || r.dataset.rest || 0), label: r.textContent.replace(/\s+/g, ' ').trim() } : null,
    tempo: (() => { const e = c.querySelector('.a-pill.tempo,.a-ss-tempo,.tempo-chip'); return e ? e.getAttribute('data-tempo-label') || e.textContent.trim() : ''; })(), note: t('.a-notes,.ex-note') };
});

// "4×8 @ 3-0-1" -> 4. null when the plan does not say how many ("AMRAP ladder").
function sets(text) {
  const t = String(text).replace(/×/g, 'x').replace(/ @.*$/, '').replace(/\s*(,?\s*\bdrop|\+|→|then).*$/i, '').trim();
  const m = t.match(/^(\d+)\s*(?:x|sets?)\b/i) || t.match(/^(\d+)\s*x/i);
  if (m) return +m[1];
  const parts = t.split(/[,/]/).filter((x) => x.trim());
  return parts.length > 1 ? parts.length : null;
}
// The rows after the main sets: "+ 2×AMRAP" -> 2, "+ Cluster 6/6/6" -> 3. null when it does not say.
function extra(text) {
  const t = String(text).replace(/×/g, 'x').replace(/ @ [\d-]+/g, ''), m = /\+\s*(\d+)\s*x/i.exec(t) || null, c = /cluster\s+([\dx/ ]+)/i.exec(t);
  if (m) return +m[1];
  if (c) return c[1].trim().split('/').length;
  return /\bdrop|\+|→|then/i.test(t) ? null : 0;
}
const secs = (s) => { const m = /(\d+(?::\d\d)?(?:\.\d+)?)\s*(min|m\b|s)?/i.exec(String(s)); if (!m) return 0; if (/:/.test(m[1])) { const p = m[1].split(':'); return p[0] * 60 + +p[1]; } return /^m/i.test(m[2] || '') ? m[1] * 60 : +m[1]; };
const tempoOf = (s) => (/@ ?(\d+-\d+-\d+(?:-\d+)?)/.exec(String(s)) || [])[1] || '';

// The week each block goes easy (R-DELOAD): two thirds of the sets, rounded down, and no drops.
const EASY = { ss: (d) => d.week === 6, btl: (d) => d.week === 7, mm: (d) => d.id === 'p3' && d.week === 5 };
const lighter = (n) => Math.max(1, Math.floor(2 * n / 3));

function check(plan, card) {
  const full = sets(plan.sets), n = full && plan.easy ? lighter(full) : full, rest = secs(plan.rest);
  const bad = [];
  if (!card) return ['is not on the screen'];
  if (!card.rows) bad.push('has nothing to log');
  else if (n && card.rows - card.extra !== n) bad.push((card.rows - card.extra) + ' sets to log, the plan is ' + plan.sets);
  const x = plan.easy ? 0 : extra(plan.sets);
  if (x !== null && n && card.rows && card.extra !== x) bad.push(card.extra + ' extra sets to log, the plan is ' + plan.sets);
  const c = /(\d+)\s*\/\s*(\d+)/.exec(card.strip);
  if (c && +c[2] !== card.rows) bad.push('says 0/' + c[2] + ' over ' + card.rows + ' sets');
  if (rest && !card.timer) bad.push('has no rest timer, the plan is ' + plan.rest);
  if (card.timer) {
    if (rest && card.timer.secs !== rest) bad.push('the timer counts ' + card.timer.secs + ' s, the plan is ' + plan.rest);
    if (/\d/.test(card.timer.label) && secs(card.timer.label.replace(/^[^\d]*/, '')) !== card.timer.secs) bad.push('the timer says "' + card.timer.label + '" and counts ' + card.timer.secs + ' s');
  }
  const want = tempoOf(plan.sets), shown = (/\d[\d:-]*/.exec(card.tempo) || [''])[0].replace(/:/g, '-');
  if (want && shown && shown !== want) bad.push('the tempo badge says ' + shown + ', the plan is ' + want);
  // "2 sets each grip", "every 2 sets" and "2 sets close, 1 wide" split the sets up; they do not count them.
  const split = /(every|each|out front|to the side|close|wide)/i.test(card.note);
  const said = !split && /(?:^|[^\d\-–.])(\d+) (?:working |straight |total )?sets\b/i.exec(card.note), inNote = tempoOf(card.note);
  if (said && n && +said[1] !== n && +said[1] !== card.rows) bad.push('the note says "' + said[0].trim() + '", the plan is ' + plan.sets);
  if (inNote && want && inNote !== want) bad.push('the note says ' + inNote + ', the plan is ' + want);
  return bad;
}
const d7 = (w) => w.p === 'pmc' && w.d.id === 'split7';
// F-053, waiting for the owner: the easy week cuts the sets, the note still says to run them all.
const OPEN = /^Spider Curl \(gauntlet set\) the note says "\d sets"/;
function report(all, cards) {
  const by = {}; let n = 0, wrong = 0, open = 0;
  all.forEach((w) => {
    const got = cards[w.key]; if (!got) return;
    w.d.groups.forEach((g) => g.lifts.forEach((l, i) => {
      n++;
      const at = got.findIndex((c) => c.name.replace(/\*+$/, '') === l.name.replace(/\*+$/, '')), card = at < 0 ? null : got.splice(at, 1)[0];
      check(Object.assign({ easy: !!(EASY[w.p] && EASY[w.p](w.d)),
        // A superset that states no rest gets the page's 2 minutes. The giant sets are timed by the round, not on a card.
        rest: i < g.lifts.length - 1 || d7(w) ? '' : g.unstated ? '2 min' : g.rest }, l), card).forEach((b) => { if (OPEN.test(l.name + ' ' + b)) { open++; return; } wrong++; const k = w.p + ' ' + w.l + ': ' + l.name + ' ' + b; (by[k] = by[k] || []).push(w.key); });
    }));
  });
  const keys = Object.keys(by);
  keys.slice(0, 60).forEach((k) => console.error('  ✗ card: ' + k + ' (' + by[k].length + ', first ' + by[k][0] + ')'));
  if (keys.length > 60) console.error('  … and ' + (keys.length - 60) + ' more');
  console.log('cards agree with themselves: ' + (wrong ? wrong + ' FAILED of ' : 'all ') + n + ' lifts' + (open ? ' (' + open + ' left out, F-053: an easy-week note still says to run every set)' : ''));
  return !wrong && n > 0;
}
module.exports = { report, CARDS, check, sets, secs };

if (require.main === module) {
  const plan = { name: 'Row', sets: '4×8 @ 3-0-1, + 2×AMRAP', rest: '90 sec' };
  const good = { name: 'Row', strip: '0/6 Sets', rows: 6, extra: 2, timer: { secs: 90, label: 'Rest: 90 sec' }, tempo: '⏱ 3-0-1', note: '4 sets · 3 sec down' };
  const T = (secs, label) => ({ timer: { secs, label } });
  const cases = [['right', {}, 0], ['a set short', { rows: 5, strip: '0/5 Sets' }], ['an extra set short', { rows: 5, extra: 1, strip: '0/5 Sets' }], ['nothing to log', { rows: 0 }],
    ['count wrong', { strip: '0/4 Sets' }], ['no timer', { timer: null }], ['timer too long', T(120, 'Rest: 2 min')], ['timer label wrong', T(90, 'Rest: 60 sec')],
    ['tempo cut short (F-012)', { tempo: '⏱ 3' }], ['note says 5 sets (F-017)', { note: '5 sets · heavy' }], ['splits its sets', { note: '2 sets each grip' }, 0], ['missing', null]];
  const bad = cases.filter(([, c, none]) => (check(plan, c && Object.assign({}, good, c)).length === 0) !== (none === 0));
  if (sets('12, 10, 8, 6, + 2×AMRAP') !== 4 || extra('4×6, + Cluster 6/6/6') !== 3 || check(Object.assign({ easy: true }, plan), Object.assign({}, good, { rows: 2, extra: 0, strip: '0/2 Sets', note: '' })).length) bad.push(['reading a plan']);
  bad.forEach(([n]) => console.error('  ✗ ' + n));
  console.log('card-agrees self-test: ' + (cases.length + 1 - bad.length) + ' of ' + (cases.length + 1) + ' made-up cards judged right');
  process.exit(bad.length ? 1 : 0);
}
