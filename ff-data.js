/* ==========================================================================
   ff-data.js — Foundational Fitness, a 10-week program (window.MC_FF)
   --------------------------------------------------------------------------
   Licensed content (content-manifest.json -> licensed.ff): never ships to the
   Rolodex build. The program is the owner's own 10-week plan, built on a
   published protocol; foundational-fitness-roadmap.md records the decisions.

   SHAPE
     weeks       10
     blockOf     week (1-based) -> block id. W9-10 reuse Block 1's lifts, so a
                 retest week's history lines up with W1-4 by exercise name.
     blocks      block id -> { name, short, text }
     cardio      per-week targets, index 0 = week 1
     days        the 7 positions of a week, in order. `kind` decides the card:
                   'z2' / 'mod'  cardio with target minutes
                   'hiit'        interval rounds, opens the guided timer
                   'recovery'    the week's rest day (info card only)
                   'lift'        lifts[<day id>][<block id>]
     lifts       a lift is { name, group, type, sets, rest, hold?, optional?,
                 note? }. `sets` is the logger's prescription string ("2×8–12"),
                 `rest` is display text and `restSecs` the timer's value.

   Edit the data here, then run `node tools/test-ff-data.js`.
   ========================================================================== */
window.MC_FF = (function () {
  'use strict';

  var B1_REST = { rest: '90 sec', restSecs: 90 };
  var B2_REST = { rest: '2–3 min', restSecs: 150 };
  var NECK_REST = { rest: '60 sec', restSecs: 60 };

  function L(name, group, type, sets, rest, extra) {
    var o = { name: name, group: group, type: type, sets: sets, rest: rest.rest, restSecs: rest.restSecs };
    if (extra) for (var k in extra) if (extra.hasOwnProperty(k)) o[k] = extra[k];
    return o;
  }

  // The neck pairs are the same in both blocks and always optional.
  var NECK_TORSO = [
    L('Neck: Front Isometric Hold', 'Neck', 'Optional', '2×3–4 holds', NECK_REST,
      { optional: true, note: '3–4 holds × 10 sec per set. Fists under the jaw, tongue on the roof of the mouth.' }),
    L('Neck: Side-Lying Lateral Raise', 'Neck', 'Optional', '2×10–15', NECK_REST,
      { optional: true, note: 'Towel-wrapped plate, each side. Slow reps.' })
  ];
  var NECK_ARMS = [
    L('Neck: Lying Neck Flexion', 'Neck', 'Optional', '2×10–15', NECK_REST,
      { optional: true, note: 'Face up, towel-wrapped plate. Slow reps.' }),
    L('Neck: Lying Neck Extension', 'Neck', 'Optional', '2×10–15', NECK_REST,
      { optional: true, note: 'Face down, towel-wrapped plate. Slow reps.' })
  ];
  var HOLD_NOTE = 'Log seconds in the reps box and leave weight blank.';

  return {
    weeks: 10,
    blockOf: [1, 1, 1, 1, 2, 2, 2, 2, 3, 3],
    blocks: {
      1: { name: 'Build', short: 'Build', lifts: 1,
           text: 'Moderate weight, 8–12 reps, ~90 sec rest. Same lifts all 4 weeks: beat last week.' },
      2: { name: 'Strength', short: 'Strength', lifts: 2,
           text: 'Heavier: compounds 5–8 reps, isolations 8–12, 2–3 min rest. New exercise variations for variety.' },
      3: { name: 'Retest', short: 'Retest', lifts: 1,
           text: 'Back to the Block 1 lifts at 8–12 reps. Compare against Weeks 1–4.' }
    },
    cardio: {
      z2:   [45, 50, 55, 60, 60, 65, 70, 70, 70, 70],
      mod:  [25, 25, 25, 30, 30, 30, 30, 30, 30, 30],
      hiit: [6, 7, 8, 8, 9, 10, 10, 11, 12, 12]
    },
    hiitWork: 30,
    hiitRest: 10,
    warmup: '5 min general warm-up (stationary bike or incline walk), then 1–3 lighter warm-up sets per exercise.',
    rules: [
      '2 work sets per exercise, taken to failure (3 allowed). Log both sets.',
      '4–8 work sets per muscle from 2–3 exercises: at least 1 compound + 1 isolation.',
      'Pair a lengthened-position move with a shortened-position move per muscle (e.g. RDL + hamstring curl).',
      'Hit the top of the rep range on both work sets → add weight next week (~5 lb upper, ~10 lb lower).'
    ],
    // The plan's Progress Summary: Set 1 weight by week for these lifts.
    // Names must match the lift lists exactly (tools/gen-ff-schedule.js
    // checks), because History is matched by name.
    keyLifts: [
      'Barbell Back Squat', 'Romanian Deadlift (RDL)', 'Flat Barbell Bench Press',
      'Barbell Bent-Over Row', 'Pull-Up (assisted if needed)', 'Barbell Overhead Press',
      'Barbell Curl', 'Close-Stance Squat', 'Incline Barbell Bench Press',
      'Lat Pulldown', 'Seated Dumbbell Overhead Press'
    ],
    habits: [
      'Walk as much as possible; 5 min after each meal.',
      'Creatine and protein every day.',
      '180–200 min of Zone 2 per week across the long cardio day and walking.',
      'Take 5 days fully off every 4 months.'
    ],
    days: [
      { pos: 1, wd: 'Fri', id: 'z2', kind: 'z2', name: 'Long Zone 2 Cardio', icon: '🚶', color: '#0891b2',
        options: 'Easy bike ride, incline treadmill walk, golf (walking the course), brisk outdoor walk or hike, rucking with a weighted vest or backpack, rowing, swimming, light jog, elliptical.',
        cue: 'Nasal breathing; conversational pace — breathing faster but you can still talk.' },
      { pos: 2, wd: 'Sat', id: 'legs', kind: 'lift', name: 'Legs', icon: '🦵', color: '#16a34a' },
      { pos: 3, wd: 'Sun', id: 'recovery', kind: 'recovery', name: 'Rest / Recovery', icon: '🧖', color: '#334155',
        items: [
          { icon: '🔥', name: 'Sauna + cold (optional)', text: 'Sauna ~20 min, then cold shower or plunge ~5 min. Repeat up to 3×; start slowly.' },
          { icon: '🧘', name: 'Mobility / stretching', text: 'Easy range-of-motion work for hips, shoulders and spine.' },
          { icon: '🚶', name: 'Easy walk', text: 'Counts toward the weekly 180–200 min Zone 2 target.' }
        ] },
      { pos: 4, wd: 'Mon', id: 'torso', kind: 'lift', name: 'Chest, Back, Core', icon: '🏋️', color: '#0369a1' },
      { pos: 5, wd: 'Tue', id: 'mod', kind: 'mod', name: 'Moderate Cardio', icon: '🏃', color: '#d97706',
        options: 'Run or treadmill jog, rowing machine, stationary or road bike, stair climber, jump rope, jumping jacks / burpee circuit, elliptical.',
        cue: '75–80% effort — faster than conversational. Ideally outside.' },
      { pos: 6, wd: 'Wed', id: 'hiit', kind: 'hiit', name: 'HIIT', icon: '⚡', color: '#e11d48',
        options: 'Assault/air bike, rower sprints, ski erg, treadmill or hill sprints, spin bike, sled push, sand sprints.',
        cue: 'Pick one you can do with perfect form. All-out sprint, then 10 sec rest.' },
      { pos: 7, wd: 'Thu', id: 'arms', kind: 'lift', name: 'Shoulders & Arms', icon: '💪', color: '#7c3aed' }
    ],
    lifts: {
      legs: {
        1: [
          L('Barbell Back Squat', 'Quads', 'Compound', '2×8–12', B1_REST),
          L('Leg Press', 'Quads', 'Compound', '2×8–12', B1_REST),
          L('Leg Extension', 'Quads', 'Isolation', '2×8–12', B1_REST),
          L('Romanian Deadlift (RDL)', 'Hamstrings', 'Compound', '2×8–12', B1_REST),
          L('Seated Hamstring Curl', 'Hamstrings', 'Isolation', '2×8–12', B1_REST),
          L('Standing Calf Raise', 'Calves', 'Isolation', '2×8–12', B1_REST),
          L('Seated Calf Raise', 'Calves', 'Isolation', '2×8–12', B1_REST)
        ],
        2: [
          L('Close-Stance Squat', 'Quads', 'Compound', '2×5–8', B2_REST),
          L('Hack Squat / Squat Press', 'Quads', 'Compound', '2×5–8', B2_REST),
          L('Leg Extension', 'Quads', 'Isolation', '2×8–12', B2_REST),
          L('Romanian Deadlift (RDL)', 'Hamstrings', 'Compound', '2×5–8', B2_REST),
          L('Standing Single-Leg Hamstring Curl', 'Hamstrings', 'Isolation', '2×8–12', B2_REST),
          L('Standing Calf Raise', 'Calves', 'Isolation', '2×8–12', B2_REST),
          L('Seated Calf Raise', 'Calves', 'Isolation', '2×8–12', B2_REST)
        ]
      },
      torso: {
        1: [
          L('Flat Barbell Bench Press', 'Chest', 'Compound', '2×8–12', B1_REST),
          L('Incline Dumbbell Press', 'Chest', 'Compound', '2×8–12', B1_REST),
          L('Cable / Dumbbell Chest Fly', 'Chest', 'Isolation', '2×8–12', B1_REST),
          L('Pull-Up (assisted if needed)', 'Back', 'Compound', '2×8–12', B1_REST),
          L('Barbell Bent-Over Row', 'Back', 'Compound', '2×8–12', B1_REST),
          L('Seated Cable Row', 'Back', 'Isolation', '2×8–12', B1_REST),
          L('Hanging Knee Raise', 'Core', 'Core', '2×10–15', B1_REST),
          L('Cable Crunch', 'Core', 'Core', '2×10–15', B1_REST)
        ].concat(NECK_TORSO),
        2: [
          L('Incline Barbell Bench Press', 'Chest', 'Compound', '2×5–8', B2_REST),
          L('Push-Up (weighted when easy)', 'Chest', 'Compound', '2×5–8', B2_REST),
          L('Cable Crossover', 'Chest', 'Isolation', '2×8–12', B2_REST),
          L('Lat Pulldown', 'Back', 'Compound', '2×5–8', B2_REST),
          L('One-Arm Dumbbell Row', 'Back', 'Compound', '2×5–8', B2_REST),
          L('Dumbbell / Cable Pullover', 'Back', 'Isolation', '2×8–12', B2_REST),
          L('L-Sit Hold (seconds)', 'Core', 'Core', '2×Max hold', B2_REST, { hold: true, note: HOLD_NOTE }),
          L('Weighted Sit-Up', 'Core', 'Core', '2×10–15', B2_REST)
        ].concat(NECK_TORSO)
      },
      arms: {
        1: [
          L('Barbell Overhead Press', 'Shoulders', 'Compound', '2×8–12', B1_REST),
          L('Dumbbell Lateral Raise', 'Shoulders', 'Isolation', '2×8–12', B1_REST),
          L('Face Pull', 'Shoulders', 'Isolation', '2×8–12', B1_REST),
          L('Barbell Curl', 'Biceps', 'Compound', '2×8–12', B1_REST),
          L('Hammer Curl', 'Biceps', 'Isolation', '2×8–12', B1_REST),
          L('Dips', 'Triceps', 'Compound', '2×8–12', B1_REST),
          L('Overhead Cable Triceps Extension', 'Triceps', 'Isolation', '2×8–12', B1_REST),
          L('Hanging Knee Raise', 'Core', 'Core', '2×10–15', B1_REST)
        ].concat(NECK_ARMS, [
          L('Wrist Curl', 'Forearms', 'Isolation', '2×8–12', B1_REST),
          L('Dead Hang (seconds)', 'Forearms', 'Isolation', '2×Max hold', B1_REST, { hold: true, note: HOLD_NOTE })
        ]),
        2: [
          L('Seated Dumbbell Overhead Press', 'Shoulders', 'Compound', '2×5–8', B2_REST),
          L('Dumbbell Lateral Raise', 'Shoulders', 'Isolation', '2×8–12', B2_REST),
          L('Bent-Over Rear Delt Raise', 'Shoulders', 'Isolation', '2×8–12', B2_REST),
          L('Front Raise', 'Shoulders', 'Isolation', '2×8–12', B2_REST),
          L('Incline Dumbbell Curl', 'Biceps', 'Compound', '2×5–8', B2_REST),
          L('Concentration Curl', 'Biceps', 'Isolation', '2×8–12', B2_REST),
          L('Close-Grip Bench Press', 'Triceps', 'Compound', '2×5–8', B2_REST),
          L('Overhead Dumbbell Triceps Extension', 'Triceps', 'Isolation', '2×8–12', B2_REST),
          L('L-Sit Hold (seconds)', 'Core', 'Core', '2×Max hold', B2_REST, { hold: true, note: HOLD_NOTE })
        ].concat(NECK_ARMS, [
          L('Reverse Wrist Curl', 'Forearms', 'Isolation', '2×8–12', B2_REST),
          L('Dead Hang (seconds)', 'Forearms', 'Isolation', '2×Max hold', B2_REST, { hold: true, note: HOLD_NOTE })
        ])
      }
    },

    // The lifts for one week's lift day: Block 3 (retest) reads Block 1.
    liftsFor: function (week, dayId) {
      var b = this.blocks[this.blockOf[week - 1]];
      var byBlock = this.lifts[dayId];
      return (byBlock && b) ? byBlock[b.lifts] : [];
    },
    blockFor: function (week) { return this.blocks[this.blockOf[week - 1]]; }
  };
})();
