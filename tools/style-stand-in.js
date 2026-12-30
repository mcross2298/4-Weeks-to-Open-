'use strict';
/* style-stand-in.js: mc-style.js with a different fault planted in each style, used only to
   prove that tools/test-style-workouts.js would catch it (its --rehearse). It is laid over
   the page in the test browser and never ships.

   MISSING is what the test must report: exactly those, and nothing else. */
const fs = require('fs'), path = require('path');
const FAULTS = `
;(function () {
  var S = MC_STYLE, day = S.day, use = S.use, get = S.get;
  S.day = function (groups, style) {
    var out = day(groups, style), all = [].concat.apply([], out.map(function (g) { return g.lifts; }));
    if (style === 'low') all.filter(function (l) { return /failure/.test(l.sets); }).forEach(function (l) { l.sets = l.sets.replace('failure', '8'); });
    if (style === 'tempo') all.forEach(function (l) { l.sets = l.sets.replace(/ @.*/, ''); });
    // Only the second phone, which the test opens at 8pm (01:00 UTC).
    if (style === 'volume' && new Date().getUTCHours() === 1) return groups;
    if (style === 'highreps') all[0].name = 'Another ' + all[0].name;
    return out;
  };
  S.use = function (p, split, page, week) {
    if (get(p, split) === 'pyramid') return (S.on = 'pyramid');
    return use(p, split, page, week);
  };
  Object.defineProperty(S, 'on', { get: function () { return S._on === 'heavylight' ? 'low' : S._on; }, set: function (v) { S._on = v; } }); S._on = 'written';
})();`;
async function install(ctx, base) {
  await ctx.route((u) => base.includes(u.host) && u.pathname.endsWith('/mc-style.js'), (r) =>
    r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(__dirname, '..', 'mc-style.js'), 'utf8') + FAULTS }));
}
const MISSING = [
  "heavylight: History names the style, once",
  "highreps: same lifts, same order",
  "low: protected lifts are as written",
  "pyramid: a workout under way keeps its style",
  "pyramid: with the style's own last weight",
  "tempo: with its own last weight",
  "tempo: with the style's own last weight",
  "volume: another phone shows the same workout"
];
module.exports = { install, MISSING };
