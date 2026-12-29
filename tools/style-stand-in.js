'use strict';
/* style-stand-in.js: a rough training style for Mike Cross, used only to prove that
   tools/test-style-workouts.js works before the real styles are built (its --rehearse).
   It is laid over the page in the test browser and never ships.

   It works for the most part and is wrong in known ways, listed in MISSING. A test that
   does not report exactly those is a test that would miss a real fault. */
const fs = require('fs'), path = require('path');
const ENGINE = `
;(function () {
  var read = function (k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };
  var page = location.pathname + location.search, today = new Date().toDateString(), open = read('standin_open'), s = read('mc_program_style_v1').mc || 'written';
  if (open.page === page && open.day === today) s = open.style;
  document.addEventListener('click', function (e) { if (e.target.closest('.mcl-ck')) localStorage.setItem('standin_open', JSON.stringify({ page: page, day: today, style: s })); }, true);
  var old = trainedDay, P = { 3: '12,10,8', 4: '12,10,8,6', 5: '12,10,8,8,6' };
  trainedDay = function (d) {
    var list = JSON.parse(JSON.stringify(old(d)));
    if (s !== 'written') list.forEach(function (e) { (e.a ? [e.a, e.b] : [e]).forEach(function (l) {
      var m = /^(\\d+)x(\\d+)$/.exec(l.sets);
      if (!m || +m[1] < 3 || /back-off/.test(l.name)) return;
      if (s === 'low') l.sets = m[1] + 'x' + Math.min(+m[2], 5);
      if (s === 'pyramid') l.sets = P[m[1]] || l.sets;
      if (s === 'tempo') l.note = '3 sec down. ' + (l.note || '');
    }); });
    return list;
  };
})();`;
const ROW = () => addEventListener('DOMContentLoaded', () => {
  if (!/cat-mc/.test(location.pathname)) return;
  const NAME = { written: 'As written', low: 'Low reps', pyramid: 'Pyramid', tempo: 'Tempo' }, box = document.createElement('section');
  let v = 'written'; try { v = JSON.parse(localStorage.getItem('mc_program_style_v1')).mc || v; } catch (e) {}
  box.id = 'mcStyle'; box.innerHTML = '<h2>Style: ' + NAME[v] + '</h2><button data-style-pick>Change</button>';
  document.getElementById('programHero').after(box);
  box.addEventListener('click', (e) => {
    if (e.target.matches('[data-style-pick]')) box.innerHTML = Object.keys(NAME).map((k) => '<button data-style="' + k + '">' + NAME[k] + '</button>').join('');
    else if (e.target.dataset.style) { localStorage.setItem('mc_program_style_v1', JSON.stringify({ mc: e.target.dataset.style })); location.reload(); }
  });
});
async function install(ctx, base) {
  await ctx.addInitScript(ROW);
  await ctx.route((u) => base.includes(u.host) && u.pathname.endsWith('/mc-engine.js'), (r) =>
    r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, '..', 'mc-engine.js'), 'utf8') + ENGINE }));
}
// No label in History, no sync, and Tempo's lighter weight mixed into the original's.
const MISSING = ['low', 'pyramid', 'tempo'].reduce((o, s) => o.concat(s + ': History names the style, once', s + ': another phone shows the same workout'), ['tempo: with its own last weight']);
module.exports = { install, MISSING };
