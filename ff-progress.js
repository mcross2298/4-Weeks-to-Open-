/* ==========================================================================
   ff-progress.js — Foundational Fitness: the Progress Summary (MC_FF_PROGRESS)
   --------------------------------------------------------------------------
   build() turns what the app already stores into the plan's Progress tab:
   Set 1 of each key lift by week, and a weekly summary row. Pure: every
   input is passed in, so tools/test-ff-progress.js runs it on a seeded
   history.

   A workout belongs to a week only through the program's own progress
   record: completed[day] = { week, logId } names the History entry that
   banked that day. Habit days have no program day, so each week's habit
   window is the 7 calendar days from startedAt + 7 * (week - 1).
   ========================================================================== */
(function () {
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function repsTotal(r) {
    // A cluster set stores "5+5+6"; count every mini-set.
    return String(r == null ? '' : r).split('+').reduce(function (n, x) { return n + (parseInt(x, 10) || 0); }, 0);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // opts: { FF, rec (progress record), workouts (MC_LOG.readAllWorkouts()),
  //         habits (mc_habits_v1 object), readSets (MC_LOG.readSets or null),
  //         now (optional; tests pin "today") }
  function build(opts) {
    var FF = opts.FF, rec = opts.rec || {}, weeks = FF.weeks;
    var readSets = opts.readSets || function (e) { return Array.isArray(e && e.sets) ? e.sets : []; };
    var byId = {};
    (opts.workouts || []).forEach(function (e) { if (e && e.id) byId[e.id] = e; });

    // Every banked History entry, grouped by program week.
    var perWeek = [];
    for (var w = 0; w < weeks; w++) perWeek.push([]);
    var completed = rec.completed || {};
    Object.keys(completed).forEach(function (k) {
      var c = completed[k];
      if (!c || !c.logId || !byId[c.logId]) return;
      var wk = parseInt(c.week, 10) || Math.ceil(parseInt(k, 10) / 7);
      if (wk >= 1 && wk <= weeks) perWeek[wk - 1].push(byId[c.logId]);
    });

    // Key lifts: Set 1 by week. The lowest set number logged is "Set 1".
    var lifts = (FF.keyLifts || []).map(function (name) {
      var cells = perWeek.map(function (entries, i) {
        var best = null;
        entries.forEach(function (e) {
          readSets(e).forEach(function (s) {
            if (!s || s.name !== name) return;
            var sn = parseInt(s.setNum, 10) || 1;
            if (!best || sn < best.sn) best = { sn: sn, weight: num(s.weight), reps: repsTotal(s.reps) };
          });
        });
        return best ? { week: i + 1, weight: best.weight, reps: best.reps } : null;
      });
      // Retest weeks compare against the best Set 1 weight of weeks 1-4.
      var base = 0;
      cells.slice(0, 4).forEach(function (c) { if (c && c.weight > base) base = c.weight; });
      cells.forEach(function (c) {
        if (c && c.week >= 9 && base > 0 && c.weight > 0) c.delta = c.weight - base;
      });
      return { name: name, cells: cells, base: base };
    });

    // Weekly summary.
    var start = rec.startedAt ? new Date(rec.startedAt) : null;
    if (start && isNaN(start.getTime())) start = null;
    var habits = opts.habits || {};
    var now = opts.now ? new Date(opts.now) : new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var summary = perWeek.map(function (entries, i) {
      var volume = 0, cardio = 0, lifted = 0;
      entries.forEach(function (e) {
        if (e.type === 'conditioning') { cardio += num(e.timeSec) / 60; return; }
        var ss = readSets(e);
        if (ss.length) lifted++;
        ss.forEach(function (s) { volume += num(s.weight) * repsTotal(s.reps); });
      });
      var walkDays = 0, proteinDays = 0, creatineDays = 0, saunaDays = 0,
          walkMin = 0, proteinG = 0, proteinGDays = 0, from = null;
      if (start) from = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7 * i);
      // A week that hasn't begun has no habit numbers yet: blank, not "0/7".
      var begun = !!from && from.getTime() <= today.getTime();
      if (begun) {
        for (var d = 0; d < 7; d++) {
          var h = habits[dayKey(new Date(from.getFullYear(), from.getMonth(), from.getDate() + d))];
          if (!h) continue;
          var mins = (Array.isArray(h.meals) ? h.meals.filter(Boolean).length : 0) * 5 + Math.max(0, num(h.walkMin));
          if (mins > 0) { walkDays++; walkMin += mins; }
          if (h.protein) proteinDays++;
          if (num(h.proteinG) > 0) { proteinG += num(h.proteinG); proteinGDays++; }
          if (h.creatine) creatineDays++;
          if (h.sauna) saunaDays++;
        }
      }
      return { week: i + 1, block: FF.blockFor(i + 1).short || FF.blockFor(i + 1).name,
               from: from ? dayKey(from) : null, liftDays: lifted,
               volume: Math.round(volume), cardio: Math.round(cardio),
               walkDays: walkDays, walkMin: Math.round(walkMin), proteinDays: proteinDays,
               proteinAvgG: proteinGDays ? Math.round(proteinG / proteinGDays) : 0,
               creatineDays: creatineDays, saunaDays: saunaDays, hasHabitWindow: begun };
    });

    return { lifts: lifts, summary: summary };
  }

  window.MC_FF_PROGRESS = { build: build, repsTotal: repsTotal };
})();
