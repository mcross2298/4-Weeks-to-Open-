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
   window is the dates that week covered (MC_PROGRAM_PROGRESS.weekWindows):
   a missed day stretches its week.
   ========================================================================== */
(function () {
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function repsTotal(r) {
    // A cluster set stores "5+5+6"; count every mini-set.
    return String(r == null ? '' : r).split('+').reduce(function (n, x) { return n + (parseInt(x, 10) || 0); }, 0);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseKey(k) {
    var m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(String(k || ''));
    return m ? new Date(+m[1], +m[2] - 1, m[3] ? +m[3] : 1) : null;
  }
  function midnight(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

  // Habit totals over n calendar days from `from`, stopping after `last`
  // (a Date or null). from null = no window: all zero.
  function habitTotals(habits, from, n, last) {
    var t = { days: 0, walkDays: 0, walkMin: 0, proteinDays: 0, proteinAvgG: 0,
              creatineDays: 0, saunaDays: 0 };
    if (!from) return t;
    var proteinG = 0, proteinGDays = 0;
    for (var d = 0; d < n; d++) {
      var day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + d);
      if (last && day.getTime() > last.getTime()) break;
      t.days++;
      var h = habits[dayKey(day)];
      if (!h) continue;
      var mins = (Array.isArray(h.meals) ? h.meals.filter(Boolean).length : 0) * 5 + Math.max(0, num(h.walkMin));
      if (mins > 0) { t.walkDays++; t.walkMin += mins; }
      if (h.protein) t.proteinDays++;
      if (num(h.proteinG) > 0) { proteinG += num(h.proteinG); proteinGDays++; }
      if (h.creatine) t.creatineDays++;
      if (h.sauna) t.saunaDays++;
    }
    t.walkMin = Math.round(t.walkMin);
    t.proteinAvgG = proteinGDays ? Math.round(proteinG / proteinGDays) : 0;
    return t;
  }

  // Habit windows: one per program week, following the workouts
  // (MC_PROGRAM_PROGRESS.weekWindows). opts.windows overrides, for tests.
  function windowsFor(opts) {
    if (opts.windows) return opts.windows;
    var P = (typeof window !== 'undefined') && window.MC_PROGRAM_PROGRESS;
    if (!P || !P.weekWindows) return [];
    var rec = Object.assign({ weeks: opts.FF.weeks, perWeek: 7 }, opts.rec || {});
    return P.weekWindows(rec, opts.now);
  }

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

    // Weekly summary. Habits count over each week's window (see windowsFor).
    var habits = opts.habits || {};
    var wins = windowsFor(opts);
    var summary = perWeek.map(function (entries, i) {
      var volume = 0, cardio = 0, lifted = 0;
      entries.forEach(function (e) {
        if (e.type === 'conditioning') { cardio += num(e.timeSec) / 60; return; }
        var ss = readSets(e);
        if (ss.length) lifted++;
        ss.forEach(function (s) { volume += num(s.weight) * repsTotal(s.reps); });
      });
      // A week that hasn't begun has no habit numbers yet: blank, not "0/7".
      var win = wins[i] || null, begun = !!win;
      var ht = habitTotals(habits, begun ? parseKey(win.from) : null, begun ? win.days : 0, null);
      return { week: i + 1, block: FF.blockFor(i + 1).short || FF.blockFor(i + 1).name,
               from: win ? win.from : null, to: win ? win.to : null, days: ht.days, liftDays: lifted,
               volume: Math.round(volume), cardio: Math.round(cardio),
               walkDays: ht.walkDays, walkMin: ht.walkMin, proteinDays: ht.proteinDays,
               proteinAvgG: ht.proteinAvgG,
               creatineDays: ht.creatineDays, saunaDays: ht.saunaDays, hasHabitWindow: begun };
    });

    return { lifts: lifts, summary: summary };
  }

  // Every banked session: { day, week, entry } for each completed program day
  // whose History entry still exists.
  function banked(opts) {
    var rec = opts.rec || {}, weeks = opts.FF.weeks, byId = {}, out = [];
    (opts.workouts || []).forEach(function (e) { if (e && e.id) byId[e.id] = e; });
    var completed = rec.completed || {};
    Object.keys(completed).forEach(function (k) {
      var c = completed[k];
      if (!c || !c.logId || !byId[c.logId]) return;
      var day = parseInt(k, 10);
      var wk = parseInt(c.week, 10) || Math.ceil(day / 7);
      if (wk >= 1 && wk <= weeks) out.push({ day: day, week: wk, entry: byId[c.logId] });
    });
    return out.sort(function (a, b) { return a.day - b.day; });
  }

  // One period's numbers. which = { kind: 'day'|'week'|'month', key }:
  //   day   'YYYY-MM-DD'  sessions whose History date is that day
  //   week  1..weeks      sessions banked to that program week; habits over
  //                       the same 7-day window as the weekly summary
  //   month 'YYYY-MM'     sessions whose History date is in that month
  // Habit totals count only days that have begun: on or after the start
  // date and not after today. `days` is how many that is.
  function period(opts, which) {
    var FF = opts.FF, rec = opts.rec || {};
    var readSets = opts.readSets || function (e) { return Array.isArray(e && e.sets) ? e.sets : []; };
    var habits = opts.habits || {};
    var now = opts.now ? new Date(opts.now) : new Date();
    var today = midnight(now);
    var start = rec.startedAt ? new Date(rec.startedAt) : null;
    if (start && isNaN(start.getTime())) start = null;
    if (start) start = midnight(start);
    var kind = which && which.kind, all = banked(opts), list = [], from = null, n = 0;

    if (kind === 'week') {
      var w = parseInt(which.key, 10);
      if (!(w >= 1 && w <= FF.weeks)) return null;
      list = all.filter(function (b) { return b.week === w; });
      var win = windowsFor(opts)[w - 1];
      if (win) { from = parseKey(win.from); n = win.days; }
    } else if (kind === 'day' || kind === 'month') {
      var f = parseKey(which.key);
      if (!f) return null;
      from = f;
      n = kind === 'day' ? 1 : new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
      var lo = f.getTime(), hi = new Date(f.getFullYear(), f.getMonth(), f.getDate() + n).getTime();
      list = all.filter(function (b) {
        var t = new Date(b.entry.date).getTime();
        return isFinite(t) && t >= lo && t < hi;
      });
    } else return null;

    // Habits: clip the window to [start, today].
    var hFrom = from, hN = n;
    if (hFrom && start && hFrom.getTime() < start.getTime()) {
      var skip = Math.round((start.getTime() - hFrom.getTime()) / 864e5);
      hFrom = start; hN = Math.max(0, n - skip);
    }
    var begun = !!hFrom && hN > 0 && hFrom.getTime() <= today.getTime();
    var ht = habitTotals(habits, begun ? hFrom : null, hN, today);

    var volume = 0, cardio = 0, liftDays = 0, firsts = {};
    var sessions = list.map(function (b) {
      var e = b.entry, s = { day: b.day, week: b.week, name: e.workoutName || '', date: e.date || null };
      if (e.type === 'conditioning') {
        s.kind = 'cardio'; s.minutes = Math.round(num(e.timeSec) / 60); cardio += num(e.timeSec) / 60;
        return s;
      }
      s.kind = 'lift'; s.volume = 0;
      var ss = readSets(e);
      if (ss.length) liftDays++;
      ss.forEach(function (x) {
        if (!x) return;
        s.volume += num(x.weight) * repsTotal(x.reps);
        if ((FF.keyLifts || []).indexOf(x.name) < 0) return;
        var sn = parseInt(x.setNum, 10) || 1, cur = firsts[x.name];
        // Set 1 of the period: the earliest session's lowest set number.
        if (!cur || (cur.day === b.day && sn < cur.sn)) firsts[x.name] = { day: b.day, sn: sn, weight: num(x.weight), reps: repsTotal(x.reps) };
      });
      s.volume = Math.round(s.volume); volume += s.volume;
      return s;
    });
    var keyLifts = (FF.keyLifts || []).filter(function (nm) { return firsts[nm]; })
      .map(function (nm) { return { name: nm, weight: firsts[nm].weight, reps: firsts[nm].reps }; });

    return { kind: kind, key: which.key, from: from ? dayKey(from) : null, length: n,
             sessions: sessions, keyLifts: keyLifts, liftDays: liftDays,
             volume: volume, cardio: Math.round(cardio), habits: ht, hasHabitWindow: begun };
  }

  // The months a picker can offer: the start month through this month.
  function months(rec, now) {
    var start = rec && rec.startedAt ? new Date(rec.startedAt) : null;
    var end = now ? new Date(now) : new Date();
    if (!start || isNaN(start.getTime())) start = end;
    var out = [], d = new Date(start.getFullYear(), start.getMonth(), 1);
    while (d.getTime() <= end.getTime() && out.length < 36) {
      out.push(d.getFullYear() + '-' + pad(d.getMonth() + 1));
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
    return out;
  }

  window.MC_FF_PROGRESS = { build: build, period: period, months: months, dayKey: dayKey, repsTotal: repsTotal };
})();
