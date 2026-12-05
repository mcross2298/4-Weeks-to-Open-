/* ==========================================================================
   mc-lift-history.js — how each lift in a finished workout compares with
   earlier ones (history redesign H4, history-redesign-roadmap.md)
   --------------------------------------------------------------------------
   One chronological pass over the finished-workout log answers, for every
   workout and every lift in it:

     - what to compare it with: the SAME PROGRAM DAY last time it was trained
       (same program, same split — "Week 3 Chest" against "Week 2 Chest"),
       falling back to the last workout that had the lift at all (D9);
     - the direction against that (up / same / down), from the top set:
       heavier wins, then more reps at the same weight;
     - which records it set (D10): heaviest weight, most reps at a weight
       (more reps than ever done at that weight or heavier), most volume
       (weight x reps over the lift's sets in one workout).

   A record needs an earlier workout to beat (the in-session PR's G-03 rule),
   so a lift's first appearance is never a PR. Figures only: nothing here
   judges a session or suggests a change (command-center decisions).

   Pure: takes the entries, reads no storage, so tools/test-mc-lift-history.js
   drives the same code the page runs. Sets are read through MC_LOG.readSets
   when it is loaded (legacy key-named sets come back named), else as stored.
   ========================================================================== */
(function () {
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function lc(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
  function tsOf(e) { var t = new Date(e && e.date).getTime(); return isFinite(t) ? t : 0; }

  function setsOf(e, L) {
    if (L && L.readSets) return L.readSets(e);
    var s = e && e.sets;
    return Array.isArray(s) ? s.filter(function (x) { return x && typeof x === 'object'; }) : [];
  }

  // The identity of a "program day": which program, which split. Only an
  // entry with a saved split has one; a workout whose split is unknown falls
  // back to the per-lift comparison.
  function dayKeyOf(e) {
    if (!e || !e.split) return '';
    return lc(e.prog || e.pageId) + '|' + lc(e.split);
  }

  // Per lift in one workout: top set (heaviest, then most reps), set count,
  // volume, and every (weight, reps) pair done.
  function liftsIn(sets) {
    var by = {}, order = [];
    sets.forEach(function (s) {
      var name = s.name || 'Exercise', k = lc(name);
      if (!by[k]) { by[k] = { name: name, n: 0, vol: 0, top: null, pairs: [] }; order.push(k); }
      var g = by[k], w = num(s.weight), r = num(s.reps);
      g.n++; g.vol += w * r; g.pairs.push([w, r]);
      if (!g.top || w > g.top.w || (w === g.top.w && r > g.top.r)) g.top = { w: w, r: r };
    });
    return { by: by, order: order };
  }

  function direction(cur, ref) {
    if (!ref) return null;
    var a = cur.top, b = ref.top;
    if (a.w !== b.w) return { dir: a.w > b.w ? 'up' : 'down', dw: a.w - b.w, dr: 0, dv: cur.vol - ref.vol };
    if (a.r !== b.r) return { dir: a.r > b.r ? 'up' : 'down', dw: 0, dr: a.r - b.r, dv: cur.vol - ref.vol };
    return { dir: 'same', dw: 0, dr: 0, dv: cur.vol - ref.vol };
  }

  // annotate(entries) -> { [workoutKey]: { ref, refKind, lifts: { [lc name]:
  //   { dir, dw, dr, dv, w, prs: ['weight'|'reps'|'volume'], vs } } } }
  // ref is the same-program-day entry used for the card's "vs" chip (or null).
  function annotate(entries, L) {
    L = L || (typeof window !== 'undefined' ? window.MC_LOG : null);
    var keyOf = (L && L.workoutKey) ? L.workoutKey : function (e) { return e.id || (e.pageId + '|' + e.date); };
    var list = (entries || []).filter(function (e) { return e && typeof e === 'object'; })
      .slice().sort(function (a, b) { return tsOf(a) - tsOf(b); });
    var lastByDay = {};     // dayKey -> { entry, lifts }
    var lastByLift = {};    // lc name -> { entry, lift }
    var rec = {};           // lc name -> { maxW, maxVol, reps: [[w, r]...] }
    var out = {};
    list.forEach(function (e) {
      var L2 = liftsIn(setsOf(e, L)), dk = dayKeyOf(e), dayRef = dk ? lastByDay[dk] : null;
      var res = { ref: dayRef ? dayRef.entry : null, refKind: dayRef ? 'day' : null, lifts: {} };
      L2.order.forEach(function (k) {
        var g = L2.by[k], vs = null, ref = null;
        if (dayRef && dayRef.lifts.by[k]) { ref = dayRef.lifts.by[k]; vs = dayRef.entry; }
        else if (lastByLift[k]) { ref = lastByLift[k].lift; vs = lastByLift[k].entry; }
        var d = direction(g, ref) || {};
        var prs = [], r = rec[k], repSet = null;
        if (r) {
          if (g.top.w > r.maxW) prs.push('weight');
          else {
            // most reps at a weight: some set beat every earlier set done at
            // that weight or heavier
            g.pairs.forEach(function (p) {
              var best = -1;
              r.reps.forEach(function (q) { if (q[0] >= p[0] && q[1] > best) best = q[1]; });
              if (best >= 0 && p[1] > best && (!repSet || p[1] > repSet.r || (p[1] === repSet.r && p[0] > repSet.w))) repSet = { w: p[0], r: p[1] };
            });
            if (repSet) prs.push('reps');
          }
          if (g.vol > 0 && g.vol > r.maxVol) prs.push('volume');
        }
        res.lifts[k] = { name: g.name, top: g.top, n: g.n, vol: g.vol, dir: d.dir || null,
          dw: d.dw || 0, dr: d.dr || 0, dv: d.dv || 0, vs: vs, vsDay: !!(vs && dayRef && vs === dayRef.entry), prs: prs, repSet: repSet };
      });
      out[keyOf(e)] = res;
      // fold this workout into the running records
      L2.order.forEach(function (k) {
        var g = L2.by[k], r = rec[k] || (rec[k] = { maxW: -Infinity, maxVol: 0, reps: [] });
        if (g.top.w > r.maxW) r.maxW = g.top.w;
        if (g.vol > r.maxVol) r.maxVol = g.vol;
        g.pairs.forEach(function (p) { r.reps.push(p); });
        lastByLift[k] = { entry: e, lift: g };
      });
      if (dk) lastByDay[dk] = { entry: e, lifts: L2 };
    });
    return out;
  }

  // Volume of one workout (all lifts), for the week summaries.
  function workoutVolume(e, L) {
    return setsOf(e, L).reduce(function (t, s) { return t + num(s.weight) * num(s.reps); }, 0);
  }

  // ---- one lift's whole history (H5, the lift page) --------------------------
  // liftReport(entries, name) -> null when the lift was never logged, else
  //   { name, sessions: [{ entry, top, n, vol, e1rm, prs }] newest first,
  //     heaviest: { w, r, entry }, mostReps: { r, w, entry }, bestVol: { vol, entry },
  //     repMax: { 1: w|null, 3, 5, 8, 10, 12 }, prs: [{ type, entry, w, r, vol }] newest first }
  // The estimate is MC_LOG.e1rm (one estimator app-wide) from sets of 12 reps
  // or fewer, its own rep cap; a session with none has e1rm 0 and no point.
  // repMax[N] is the heaviest weight lifted for N reps or more. A record held
  // twice is dated to the FIRST time (sessions are walked newest first, so a
  // tie replaces), the same date the PR timeline gives it.
  var REP_COUNTS = [1, 3, 5, 8, 10, 12];
  function liftReport(entries, name, L) {
    L = L || (typeof window !== 'undefined' ? window.MC_LOG : null);
    var k = lc(name);
    if (!k) return null;
    var keyOf = (L && L.workoutKey) ? L.workoutKey : function (e) { return e.id || (e.pageId + '|' + e.date); };
    var ann = annotate(entries, L);
    var list = (entries || []).filter(function (e) { return e && typeof e === 'object'; })
      .slice().sort(function (a, b) { return tsOf(b) - tsOf(a); });
    var out = { name: name, sessions: [], heaviest: null, mostReps: null, bestVol: null, repMax: {}, prs: [] };
    REP_COUNTS.forEach(function (n) { out.repMax[n] = null; });
    list.forEach(function (e) {
      var sets = setsOf(e, L).filter(function (s) { return lc(s.name || 'Exercise') === k; });
      if (!sets.length) return;
      var g = liftsIn(sets).by[k], est = 0;
      if (out.name === name && sets[0].name) out.name = sets[0].name;
      g.pairs.forEach(function (p) {
        var w = p[0], r = p[1];
        if (r >= 1 && r <= 12 && L && L.e1rm) est = Math.max(est, L.e1rm(w, r, name));
        if (!out.heaviest || w > out.heaviest.w || (w === out.heaviest.w && r >= out.heaviest.r)) out.heaviest = { w: w, r: r, entry: e };
        if (!out.mostReps || r > out.mostReps.r || (r === out.mostReps.r && w >= out.mostReps.w)) out.mostReps = { r: r, w: w, entry: e };
        REP_COUNTS.forEach(function (n) { if (r >= n && w > 0 && (out.repMax[n] === null || w > out.repMax[n])) out.repMax[n] = w; });
      });
      if (g.vol > 0 && (!out.bestVol || g.vol >= out.bestVol.vol)) out.bestVol = { vol: g.vol, entry: e };
      var a = (ann[keyOf(e)] || { lifts: {} }).lifts[k] || {};
      var prs = a.prs || [];
      out.sessions.push({ entry: e, top: g.top, n: g.n, vol: g.vol, e1rm: est, prs: prs, dir: a.dir || null });
      prs.forEach(function (t) {
        // a rep PR names the set that set it, not the top set
        var set = (t === 'reps' && a.repSet) ? a.repSet : g.top;
        out.prs.push({ type: t, entry: e, w: set.w, r: set.r, vol: g.vol });
      });
    });
    return out.sessions.length ? out : null;
  }

  // ---- one program week, planned vs done (H6, the Active header) ------------
  // programWeek({ entries, prog, week, days, dayDefs, classify }) where
  //   days     = MC_PROGRAM_PROGRESS.week(prog, week, def): [{ day, position, rest, workoutId }]
  //   dayDefs  = the schedule's own days: [{ id, title, sets }]
  //   classify = name -> muscle label (MC_MUSCLES.classify(name).label), optional
  // A workout counts toward a day only when it saved that program, week and
  // day at Finish (H1). Planned sets are the schedule's listed figure for the
  // day; nothing here splits them across muscles, so muscles are done sets only.
  function programWeek(o) {
    o = o || {};
    var L = o.L || (typeof window !== 'undefined' ? window.MC_LOG : null);
    var prog = lc(o.prog), week = parseInt(o.week, 10) || 0;
    var defs = {};
    (o.dayDefs || []).forEach(function (d) { if (d && d.id != null) defs[d.id] = d; });
    var mine = (o.entries || []).filter(function (e) {
      return e && typeof e === 'object' && lc(e.prog) === prog && parseInt(e.week, 10) === week;
    });
    var out = { days: [], liftDays: 0, liftDaysDone: 0, plannedSets: 0, doneSets: 0, muscles: [] };
    var mus = {};
    (o.days || []).forEach(function (info) {
      if (!info) return;
      var def = defs[info.workoutId] || null;
      var planned = def ? (parseInt(def.sets, 10) || 0) : 0;
      var done = 0, hit = false;
      mine.forEach(function (e) {
        if (parseInt(e.day, 10) !== info.day) return;
        hit = true; done += setsOf(e, L).length;
      });
      var row = { day: info.day, position: info.position, rest: !!info.rest,
                  title: info.rest ? 'Rest' : (def ? def.title : ''), planned: planned, done: done, logged: hit };
      out.days.push(row);
      if (!row.rest && planned > 0) {
        out.liftDays++; out.plannedSets += planned;
        if (hit) out.liftDaysDone++;
      }
      out.doneSets += done;
    });
    mine.forEach(function (e) {
      setsOf(e, L).forEach(function (s) {
        var m = o.classify ? (o.classify(s.name || '') || 'Other') : 'Other';
        mus[m] = (mus[m] || 0) + 1;
      });
    });
    out.muscles = Object.keys(mus).map(function (k) { return { label: k, sets: mus[k] }; })
      .sort(function (a, b) { return b.sets - a.sets || (a.label < b.label ? -1 : 1); });
    return out;
  }

  var api = { programWeek: programWeek, annotate: annotate, workoutVolume: workoutVolume, dayKeyOf: dayKeyOf, liftsIn: liftsIn,
              liftReport: liftReport, REP_COUNTS: REP_COUNTS };
  if (typeof window !== 'undefined') window.MC_LIFT_HISTORY = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
