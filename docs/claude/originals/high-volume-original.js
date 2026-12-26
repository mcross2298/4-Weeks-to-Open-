/* The High-Volume Training Template exactly as authored, errors included: WEEKS
   from hv-block.html at 071f6b6. A record (high-volume-revision-roadmap.md).
   Nothing loads it. */
const WEEKS = [

  /* ════════════════════════ WEEK 1 — COMPOUND DOMINANT ════════════════════════ */
  {
    days: [
      { type: "training", label: "Day 1", session: "Chest", icon: "🏋️", color: "#ef4444", exCount: 6, meta: "3 Pyramids · 1 Static · 1 Drop · 1 Cluster", exercises: [
        { name: "Barbell Bench Press", tag: null, sets: "25, 20, 20, 15, 12", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · flat bench · controlled descent, drive through mid-chest" },
        { name: "Incline Barbell Bench Press", tag: null, sets: "20, 20, 15, 15", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · 30–45° incline · upper-chest emphasis" },
        { name: "Flat DB Bench Flies", tag: "SUPERSET", sets: "15, 15, 20, 20, 25", rest: "120 sec after superset", note: "SUPERSET · Archetype A (DB/Bench) · reverse pyramid, paired with the static 5×20 press · same flat bench · big stretch, squeeze at the top" },
        { name: "Flat Bench DB Press (hands touching)", tag: "SUPERSET", sets: "5×20", rest: "120 sec after superset", note: "SUPERSET · Archetype A · static 5×20 · same dumbbells, same bench, straight into the press" },
        { name: "Cable Crossover", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "90 sec", note: "DROP · single cable column · 4 low-volume sets then strip the pin ~30% · AMRAP to failure" },
        { name: "Dip Machine", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "90 sec", note: "CLUSTER · single-station machine · 3 mini-clusters of 6, ~15 sec between" },
      ]},
      { type: "training", label: "Day 2", session: "Arms", icon: "💪", color: "#8b5cf6", exCount: 6, meta: "3 Pyramids · 1 Static · 1 Drop · 1 Cluster", exercises: [
        { name: "Barbell Curl", tag: null, sets: "25, 25, 20, 20, 15, 15", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · strict, no swing" },
        { name: "Close-Grip Bench Press", tag: null, sets: "15, 15, 15, 12, 12, 12", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · elbows tucked, tricep drive" },
        { name: "Skull Crushers (EZ bar)", tag: "SUPERSET", sets: "12, 12, 15, 20, 25", rest: "120 sec after superset", note: "SUPERSET · Archetype B (EZ-Bar + DB, same bench) · reverse pyramid, paired with the static hammer curl · elbows stacked, controlled lower" },
        { name: "2 Arm DB Hammer Curl", tag: "SUPERSET", sets: "5×15", rest: "120 sec after superset", note: "SUPERSET · Archetype B · static 5×15 · seated at the same bench right after the skull crushers" },
        { name: "Tricep Pushdown (Rope)", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "90 sec", note: "DROP · single cable column · strip the pin ~30% · AMRAP to failure" },
        { name: "Machine Preacher Curl", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "90 sec", note: "CLUSTER · single-station machine · 3 mini-clusters of 6" },
      ]},
      { type: "rest", label: "Day 3", session: "Rest Day" },
      { type: "training", label: "Day 4", session: "Legs", icon: "🦵", color: "#22c55e", exCount: 6, meta: "3 Pyramids · 1 Static · 1 Drop · 1 Cluster", exercises: [
        { name: "Barbell Back Squat", tag: null, sets: "25, 20, 20, 15, 12", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · full depth, brace hard" },
        { name: "Leg Press", tag: null, sets: "20, 20, 15, 15", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · full ROM, controlled tempo" },
        { name: "Leg Extension", tag: "SUPERSET", sets: "15, 15, 20, 20, 25", rest: "120 sec after superset", note: "SUPERSET · Archetype C (Machine + DB pre-staged) · reverse pyramid, paired with the static goblet squat · dumbbells brought to the leg extension" },
        { name: "DB Goblet Squat (heels elevated, feet together)", tag: "SUPERSET", sets: "5×20", rest: "120 sec after superset", note: "SUPERSET · Archetype C · static 5×20 · same footprint as the leg extension, no walking" },
        { name: "Leg Curl (Lying)", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "90 sec", note: "DROP · single-station machine · strip the pin ~30% · AMRAP to failure" },
        { name: "Hack Squat", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "90 sec", note: "CLUSTER · single-station plate-loaded machine · 3 mini-clusters of 6" },
      ]},
      { type: "training", label: "Day 5", session: "Shoulders", icon: "🎯", color: "#eab308", exCount: 6, meta: "3 Pyramids · 1 Static · 1 Drop · 1 Cluster", exercises: [
        { name: "Standing Overhead Barbell Press", tag: null, sets: "25, 25, 20, 20, 15, 15", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · strict press, no leg drive" },
        { name: "DB Shoulder Press", tag: null, sets: "15, 15, 15, 12, 12, 12", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · full lockout each rep" },
        { name: "Seated DB Lateral Raise", tag: "SUPERSET", sets: "12, 12, 15, 20, 25", rest: "120 sec after superset", note: "SUPERSET · Archetype A (DB/Bench) · reverse pyramid, paired with the static seated press · same seated station, raise straight into the press" },
        { name: "DB Seated Shoulder Press", tag: "SUPERSET", sets: "5×20", rest: "120 sec after superset", note: "SUPERSET · Archetype A · static 5×20 · same dumbbells, same seat, mechanical drop-set feel" },
        { name: "Side Lateral Raise (Cable, Single Arm)", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "90 sec", note: "DROP · single cable column · strip the pin ~30% · AMRAP to failure" },
        { name: "Machine Shoulder Press", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "90 sec", note: "CLUSTER · single-station machine · 3 mini-clusters of 6" },
      ]},
      { type: "rest", label: "Day 6", session: "Rest Day" },
      { type: "training", label: "Day 7", session: "Back", icon: "🔙", color: "#0891b2", exCount: 6, meta: "3 Pyramids · 1 Static · 1 Drop · 1 Cluster", exercises: [
        { name: "Barbell Row (Bent Over)", tag: null, sets: "25, 20, 20, 15, 12", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · hinge at hips, flat back" },
        { name: "Wide-Grip Lat Pulldown", tag: null, sets: "20, 20, 15, 15", rest: "90 sec", note: "Standalone compound · ascending-weight pyramid · full stretch at top, drive elbows down" },
        { name: "Machine Row (Machine)", tag: "SUPERSET", sets: "15, 15, 20, 20, 25", rest: "120 sec after superset", note: "SUPERSET · Archetype C (Machine + DB pre-staged) · reverse pyramid, paired with the static DB row · dumbbell brought to the row machine" },
        { name: "Single Arm DB Row", tag: "SUPERSET", sets: "5×18 each", rest: "120 sec after superset", note: "SUPERSET · Archetype C · static 5×18 · braced on the same machine's chest pad, no walking" },
        { name: "Straight Arm Pulldown", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "90 sec", note: "DROP · single cable column · strip the pin ~30% · AMRAP to failure" },
        { name: "Wide-Grip Barbell Shrug", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "90 sec", note: "CLUSTER · single-station barbell · 3 mini-clusters of 6" },
      ]},
    ]
  },

  /* ════════════════════════ WEEK 2 — FULLY SUPERSETTED ════════════════════════ */
  {
    days: [
      { type: "training", label: "Day 1", session: "Chest & Biceps", icon: "🏋️", color: "#ef4444", exCount: 8, meta: "3 Pyramids · 4 Supersets · 120 sec Rest", exercises: [
        { name: "Flat DB Bench Flies", tag: "SUPERSET", sets: "25, 20, 20, 15, 12", rest: "120 sec", note: "SUPERSET 1 · ascending-weight pyramid, paired with the static 5×20 press" },
        { name: "Flat Bench DB Press (hands touching)", tag: "SUPERSET", sets: "5×20", rest: "120 sec", note: "SUPERSET 1 · Archetype A (DB/Bench) · static 5×20" },
        { name: "EZ Bar Curl (EZ Bar)", tag: "SUPERSET", sets: "12, 12, 15, 20, 25", rest: "120 sec", note: "SUPERSET 2 · reverse pyramid, paired with the static 5×20 curl" },
        { name: "Incline DB Curl (Incline, Alternating)", tag: "SUPERSET", sets: "5×20", rest: "120 sec", note: "SUPERSET 2 · Archetype B (EZ-Bar + DB, same bench) · static 5×20" },
        { name: "Cable Crossover", tag: "SUPERSET", sets: "20, 20, 15, 15", rest: "120 sec", note: "SUPERSET 3 · ascending-weight pyramid, paired with the drop set" },
        { name: "Cable Curl (Cable)", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "120 sec", note: "SUPERSET 3 · Archetype D (single cable column) · 2nd exercise carries the drop set — strip ~30% · AMRAP" },
        { name: "Flat Chest Press Machine", tag: "SUPERSET", sets: "5×20", rest: "120 sec" },
        { name: "2 Arm DB Hammer Curl", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "120 sec", note: "SUPERSET 4 · Archetype C (Machine + DB pre-staged) · 2nd exercise carries the cluster set" },
      ]},
      { type: "training", label: "Day 2", session: "Shoulders & Triceps", icon: "🎯", color: "#eab308", exCount: 8, meta: "3 Pyramids · 4 Supersets · 120 sec Rest", exercises: [
        { name: "Seated DB Lateral Raise", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec", note: "SUPERSET 1 · ascending-weight pyramid, paired with the static 5×20 press" },
        { name: "DB Seated Shoulder Press", tag: "SUPERSET", sets: "5×20", rest: "120 sec", note: "SUPERSET 1 · Archetype A · static 5×20" },
        { name: "Skull Crushers (EZ bar)", tag: "SUPERSET", sets: "15, 15, 20, 20, 25", rest: "120 sec", note: "SUPERSET 2 · reverse pyramid, paired with the static 5×20 extension" },
        { name: "Overhead DB Extension (two hands)", tag: "SUPERSET", sets: "5×20", rest: "120 sec", note: "SUPERSET 2 · Archetype B · static 5×20" },
        { name: "Side Lateral Raise (Cable, Single Arm)", tag: "SUPERSET", sets: "15, 15, 15, 12, 12, 12", rest: "120 sec", note: "SUPERSET 3 · ascending-weight pyramid, paired with the drop set" },
        { name: "Tricep Pushdown (Rope)", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "120 sec", note: "SUPERSET 3 · Archetype D · 2nd exercise carries the drop set" },
        { name: "Machine Shoulder Press", tag: "SUPERSET", sets: "5×20", rest: "120 sec" },
        { name: "DB Front Raises", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "120 sec", note: "SUPERSET 4 · Archetype C · 2nd exercise carries the cluster set" },
      ]},
      { type: "training", label: "Day 3", session: "Legs", icon: "🦵", color: "#22c55e", exCount: 8, meta: "3 Pyramids · 4 Supersets · 120 sec Rest", exercises: [
        { name: "Leg Press", tag: "SUPERSET", sets: "25, 20, 20, 15, 12", rest: "120 sec", note: "SUPERSET 1 · ascending-weight pyramid, paired with the static 5×20 calf raise" },
        { name: "Calf Raises", tag: "SUPERSET", sets: "5×20", rest: "120 sec", note: "SUPERSET 1 · Archetype C — bodyweight calf raises right on the leg press platform · static 5×20" },
        { name: "Leg Extension", tag: "SUPERSET", sets: "12, 12, 15, 20, 25", rest: "120 sec", note: "SUPERSET 2 · reverse pyramid, paired with the static 5×20 goblet squat" },
        { name: "DB Goblet Squat (heels elevated, feet together)", tag: "SUPERSET", sets: "5×20", rest: "120 sec", note: "SUPERSET 2 · Archetype C — dumbbell staged next to the leg extension · static 5×20" },
        { name: "DB Walking Lunges", tag: "SUPERSET", sets: "20, 20, 15, 15", rest: "120 sec", note: "SUPERSET 3 · ascending-weight pyramid, paired with the drop set" },
        { name: "Hack Squat", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "120 sec", note: "SUPERSET 3 · Archetype C · 2nd exercise (Hack Squat) carries the drop set" },
        { name: "Glute Bridge", tag: "SUPERSET", sets: "5×20", rest: "120 sec" },
        { name: "Leg Curl (Seated)", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "120 sec", note: "SUPERSET 4 · Archetype C · 2nd exercise (Leg Curl) carries the cluster set" },
      ]},
      { type: "training", label: "Day 4", session: "Back", icon: "🔙", color: "#0891b2", exCount: 8, meta: "3 Pyramids · 4 Supersets · 120 sec Rest", exercises: [
        { name: "Machine Row (Machine)", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec", note: "SUPERSET 1 · ascending-weight pyramid, paired with the static DB row" },
        { name: "Single Arm DB Row", tag: "SUPERSET", sets: "5×20 each", rest: "120 sec", note: "SUPERSET 1 · Archetype C · static 5×20 each" },
        { name: "Wide-Grip Lat Pulldown", tag: "SUPERSET", sets: "15, 15, 20, 20, 25", rest: "120 sec", note: "SUPERSET 2 · reverse pyramid, paired with the static 5×20 pulldown" },
        { name: "Straight Arm Pulldown", tag: "SUPERSET", sets: "5×20", rest: "120 sec", note: "SUPERSET 2 · Archetype D — same cable tower, swap attachment · static 5×20" },
        { name: "Seated Cable Row (Cable, Wide)", tag: "SUPERSET", sets: "15, 15, 15, 12, 12, 12", rest: "120 sec", note: "SUPERSET 3 · ascending-weight pyramid, paired with the drop set" },
        { name: "Seated Cable Row (Cable, Seated, Close)", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "120 sec", note: "SUPERSET 3 · Archetype D · 2nd exercise carries the drop set" },
        { name: "DB Row (Slight Incline)", tag: "SUPERSET", sets: "5×20", rest: "120 sec" },
        { name: "DB Row (Incline)", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "120 sec", note: "SUPERSET 4 · Archetype A · 2nd exercise carries the cluster set" },
      ]},
      { type: "training", label: "Day 5", session: "Rear Delts & Traps", icon: "🔺", color: "#ec4899", exCount: 8, meta: "3 Pyramids · 4 Supersets · 120 sec Rest", exercises: [
        { name: "Seated Bent Over Rear Delt DB Fly", tag: "SUPERSET", sets: "25, 20, 20, 15, 12", rest: "120 sec", note: "SUPERSET 1 · ascending-weight pyramid, paired with the static 5×20 shrug" },
        { name: "DB Shrug", tag: "SUPERSET", sets: "5×20", rest: "120 sec", note: "SUPERSET 1 · Archetype A · static 5×20" },
        { name: "Rear Delt Fly (Cable)", tag: "SUPERSET", sets: "12, 12, 15, 20, 25", rest: "120 sec", note: "SUPERSET 2 · reverse pyramid, paired with the static 5×20 shrug" },
        { name: "Cable Shrug (close V grip)", tag: "SUPERSET", sets: "5×20", rest: "120 sec", note: "SUPERSET 2 · Archetype D — same cable tower · static 5×20" },
        { name: "Reverse Incline Face Pulls", tag: "SUPERSET", sets: "20, 20, 15, 15", rest: "120 sec", note: "SUPERSET 3 · ascending-weight pyramid, paired with the drop set" },
        { name: "Face Pull (Rope)", tag: "DROP", sets: "4×8, Drop AMRAP", rest: "120 sec", note: "SUPERSET 3 · Archetype D · 2nd exercise carries the drop set" },
        { name: "Reverse Pec Deck Fly", tag: "SUPERSET", sets: "5×20", rest: "120 sec" },
        { name: "DB Shrug", tag: "CLUSTER", sets: "4×6, + Cluster 6/6/6", rest: "120 sec", note: "SUPERSET 4 · Archetype C · dumbbell brought to the pec deck · 2nd exercise carries the cluster set" },
      ]},
      { type: "rest", label: "Day 6", session: "Rest Day" },
      { type: "rest", label: "Day 7", session: "Rest Day" },
    ]
  },

  /* ════════════════════════ WEEK 3 — HIGH-VOLUME PYRAMIDS ════════════════════════ */
  {
    days: [
      { type: "training", label: "Day 1", session: "Chest & Shoulders", icon: "🏋️", color: "#f97316", exCount: 8, meta: "Pyramid/Reverse-Pyramid · 1 Superset · 1 Drop · 1 Cluster", exercises: [
        { name: "Barbell Bench Press", tag: null, sets: "25, 20, 20, 15, 12", rest: "90 sec", note: "Ascending-weight pyramid · reps drop as load climbs each set" },
        { name: "Standing Overhead Barbell Press", tag: null, sets: "15, 15, 15, 12, 12, 12", rest: "90 sec", note: "6-set pyramid · hold reps in pairs, add load every 2 sets" },
        { name: "Slight Incline Dumbbell Press (neutral grip)", tag: null, sets: "12, 12, 15, 20, 25", rest: "90 sec", note: "Reverse pyramid · start heavy/low-rep, unload weight as reps climb" },
        { name: "DB Lateral Raise", tag: null, sets: "15, 15, 20, 20, 25", rest: "90 sec", note: "Reverse pyramid · light throughout, reps climb late" },
        { name: "Flat Chest Press Machine", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype C (Machine + DB pre-staged) · pyramid scheme on both" },
        { name: "DB Front Raises", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype C · dumbbells staged at the machine" },
        { name: "Cable Crossover", tag: "DROP", sets: "4×10, Drop AMRAP", rest: "90 sec", note: "DROP · single cable column · low-volume 6–10 reps · strip the pin ~30% · AMRAP" },
        { name: "Machine Shoulder Press", tag: "CLUSTER", sets: "4×8, + Cluster 8/8/8", rest: "90 sec", note: "CLUSTER · single-station machine · low-volume 6–10 reps · 3 mini-clusters of 8" },
      ]},
      { type: "training", label: "Day 2", session: "Arms", icon: "💪", color: "#8b5cf6", exCount: 8, meta: "Pyramid/Reverse-Pyramid · 1 Superset · 1 Drop · 1 Cluster", exercises: [
        { name: "Barbell Curl", tag: null, sets: "25, 20, 20, 15, 12", rest: "90 sec", note: "Ascending-weight pyramid" },
        { name: "Close-Grip Bench Press", tag: null, sets: "15, 15, 15, 12, 12, 12", rest: "90 sec", note: "6-set pyramid" },
        { name: "Incline DB Curl (Incline, Alternating)", tag: null, sets: "12, 12, 15, 20, 25", rest: "90 sec", note: "Reverse pyramid" },
        { name: "Tricep Pushdown (Cable)", tag: null, sets: "15, 15, 20, 20, 25", rest: "90 sec", note: "Reverse pyramid" },
        { name: "Skull Crushers (EZ bar)", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype B (EZ-Bar + DB, same bench) · pyramid scheme on both" },
        { name: "2 Arm DB Hammer Curl", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype B · same bench, right after the skull crushers" },
        { name: "Cable Curl (Cable)", tag: "DROP", sets: "4×10, Drop AMRAP", rest: "90 sec", note: "DROP · single cable column · low-volume 6–10 reps · strip the pin ~30% · AMRAP" },
        { name: "Machine Preacher Curl", tag: "CLUSTER", sets: "4×8, + Cluster 8/8/8", rest: "90 sec", note: "CLUSTER · single-station machine · low-volume 6–10 reps · 3 mini-clusters of 8" },
      ]},
      { type: "rest", label: "Day 3", session: "Rest Day" },
      { type: "training", label: "Day 4", session: "Back & Traps", icon: "🔙", color: "#0891b2", exCount: 8, meta: "Pyramid/Reverse-Pyramid · 1 Superset · 1 Drop · 1 Cluster", exercises: [
        { name: "Barbell Row (Bent Over)", tag: null, sets: "25, 20, 20, 15, 12", rest: "90 sec", note: "Ascending-weight pyramid" },
        { name: "Wide-Grip Lat Pulldown", tag: null, sets: "15, 15, 15, 12, 12, 12", rest: "90 sec", note: "6-set pyramid" },
        { name: "DB Row (Incline)", tag: null, sets: "12, 12, 15, 20, 25", rest: "90 sec", note: "Reverse pyramid" },
        { name: "Wide-Grip Barbell Shrug", tag: null, sets: "15, 15, 20, 20, 25", rest: "90 sec", note: "Reverse pyramid" },
        { name: "Straight Arm Pulldown", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype D (single cable column) · pyramid scheme on both" },
        { name: "Seated Cable Row (Cable, Seated, Close)", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype D · same tower, swap attachment" },
        { name: "Machine Row (Machine)", tag: "DROP", sets: "4×10, Drop AMRAP", rest: "90 sec", note: "DROP · single-station machine · low-volume 6–10 reps · strip the pin ~30% · AMRAP" },
        { name: "Cable Shrug (close V grip)", tag: "CLUSTER", sets: "4×8, + Cluster 8/8/8", rest: "90 sec", note: "CLUSTER · single cable column · low-volume 6–10 reps · 3 mini-clusters of 8" },
      ]},
      { type: "training", label: "Day 5", session: "Legs", icon: "🦵", color: "#22c55e", exCount: 8, meta: "Pyramid/Reverse-Pyramid · 1 Superset · 1 Drop · 1 Cluster", exercises: [
        { name: "Barbell Back Squat", tag: null, sets: "25, 20, 20, 15, 12", rest: "90 sec", note: "Ascending-weight pyramid" },
        { name: "Leg Press", tag: null, sets: "15, 15, 15, 12, 12, 12", rest: "90 sec", note: "6-set pyramid" },
        { name: "Hack Squat", tag: null, sets: "12, 12, 15, 20, 25", rest: "90 sec", note: "Reverse pyramid" },
        { name: "Leg Curl (Lying)", tag: null, sets: "15, 15, 20, 20, 25", rest: "90 sec", note: "Reverse pyramid" },
        { name: "Leg Extension", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype C (Machine + DB pre-staged) · pyramid scheme on both" },
        { name: "DB Goblet Squat (heels elevated, feet together)", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype C · dumbbell staged at the leg extension" },
        { name: "Leg Curl (Seated)", tag: "DROP", sets: "4×10, Drop AMRAP", rest: "90 sec", note: "DROP · single-station machine · low-volume 6–10 reps · strip the pin ~30% · AMRAP" },
        { name: "Neutral Stance Leg Press", tag: "CLUSTER", sets: "4×8, + Cluster 8/8/8", rest: "90 sec", note: "CLUSTER · single-station machine · low-volume 6–10 reps · 3 mini-clusters of 8" },
      ]},
      { type: "training", label: "Day 6", session: "Rear Delts + Arms", icon: "🔺", color: "#ec4899", exCount: 8, meta: "Pyramid/Reverse-Pyramid · 1 Superset · 1 Drop · 1 Cluster", exercises: [
        { name: "Seated Bent Over Rear Delt DB Fly", tag: null, sets: "25, 20, 20, 15, 12", rest: "90 sec", note: "Ascending-weight pyramid" },
        { name: "EZ Bar Curl (EZ Bar)", tag: null, sets: "15, 15, 15, 12, 12, 12", rest: "90 sec", note: "6-set pyramid" },
        { name: "Rear Delt Fly (Cable)", tag: null, sets: "12, 12, 15, 20, 25", rest: "90 sec", note: "Reverse pyramid" },
        { name: "Overhead DB Extension (two hands)", tag: null, sets: "15, 15, 20, 20, 25", rest: "90 sec", note: "Reverse pyramid" },
        { name: "DB Spider Curls", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype A (DB/Bench) · pyramid scheme on both" },
        { name: "2 Arm DB Hammer Curl", tag: "SUPERSET", sets: "25, 25, 20, 20, 15, 15", rest: "120 sec after superset", note: "SUPERSET · Archetype A · same bench, right after the spider curls" },
        { name: "Face Pull (Rope)", tag: "DROP", sets: "4×10, Drop AMRAP", rest: "90 sec", note: "DROP · single cable column · low-volume 6–10 reps · strip the pin ~30% · AMRAP" },
        { name: "Reverse Pec Deck Fly", tag: "CLUSTER", sets: "4×8, + Cluster 8/8/8", rest: "90 sec", note: "CLUSTER · single-station machine · low-volume 6–10 reps · 3 mini-clusters of 8" },
      ]},
      { type: "rest", label: "Day 7", session: "Rest Day" },
    ]
  },

  /* ════════════════════════ WEEK 4 — BODYWEIGHT & ACCESSORY VOLUME ════════════════════════ */
  {
    days: [
      { type: "training", label: "Day 1", session: "Full Body (Circuit Format)", icon: "🔁", color: "#f97316", exCount: 8, meta: "Continuous Circuit · 45–60 sec Rest", exercises: [
        { name: "Weighted Push-ups", tag: "CIRCUIT", sets: "5×15", rest: "45 sec", note: "CIRCUIT · straight into the next exercise · rest only between full rounds" },
        { name: "Plate Shoulder Front Raise", tag: "CIRCUIT", sets: "5×15", rest: "45 sec", note: "CIRCUIT · single weight plate, arms straight" },
        { name: "Plate Press", tag: "CIRCUIT", sets: "5×15", rest: "45 sec", note: "CIRCUIT · plate pressed straight overhead or out from chest" },
        { name: "Alternating Kettlebell Swings", tag: "CIRCUIT", sets: "5×20", rest: "45 sec", note: "CIRCUIT · hip-hinge drive, alternate arms each rep" },
        { name: "Double Arm Kettlebell Swings", tag: "CIRCUIT", sets: "5×20", rest: "45 sec", note: "CIRCUIT · both hands on the bell, full hip extension" },
        { name: "Bodyweight Squats", tag: "CIRCUIT", sets: "5×25", rest: "45 sec", note: "CIRCUIT · full depth, brisk tempo" },
        { name: "Walking Lunges", tag: "CIRCUIT", sets: "5×20 each", rest: "45 sec", note: "CIRCUIT · bodyweight, continuous steps" },
        { name: "Spider Crawl", tag: "CIRCUIT", sets: "5×20 (10 each side)", rest: "60 sec", note: "CIRCUIT · finisher · rest 60 sec before repeating the round" },
      ]},
      { type: "training", label: "Day 2", session: "Core (Circuit Format)", icon: "🎯", color: "#eab308", exCount: 8, meta: "Continuous Circuit · 45–60 sec Rest", exercises: [
        { name: "Hanging Leg Raises", tag: "CIRCUIT", sets: "5×15", rest: "45 sec" },
        { name: "Ab Wheel Rollout", tag: "CIRCUIT", sets: "5×15", rest: "45 sec" },
        { name: "Plank", tag: "CIRCUIT", sets: "5×45 sec hold", rest: "45 sec" },
        { name: "Side Plank", tag: "CIRCUIT", sets: "5×30 sec each side", rest: "45 sec" },
        { name: "Sit-Ups (AMRAP)", tag: "CIRCUIT", sets: "5×AMRAP", rest: "45 sec" },
        { name: "USA Twists", tag: "CIRCUIT", sets: "5×20", rest: "45 sec" },
        { name: "V-Sit", tag: "CIRCUIT", sets: "5×15", rest: "45 sec" },
        { name: "In & Outs", tag: "CIRCUIT", sets: "5×20", rest: "60 sec", note: "CIRCUIT · finisher · rest 60 sec before repeating the round" },
      ]},
      { type: "training", label: "Day 3", session: "Calves & Forearms", icon: "🦶", color: "#0891b2", exCount: 8, meta: "3 Pyramids · 1 Static · 2 Supersets · 45–60 sec Rest", exercises: [
        { name: "Standing Calf Raise (feet neutral)", tag: null, sets: "25, 20, 20, 15, 12", rest: "60 sec", note: "Standalone · single-station machine · ascending-weight pyramid" },
        { name: "Seated Calf Raise (feet neutral)", tag: null, sets: "15, 15, 20, 20, 25", rest: "60 sec", note: "Standalone · single-station machine · reverse pyramid" },
        { name: "Leg Press Calf Raise", tag: "SUPERSET", sets: "5×20", rest: "60 sec", note: "SUPERSET · Archetype C — bodyweight calf raises right on the same platform" },
        { name: "Calf Raises", tag: "SUPERSET", sets: "5×20", rest: "60 sec", note: "SUPERSET · Archetype C · bodyweight, same leg press platform" },
        { name: "Barbell Wrist Curl", tag: null, sets: "20, 20, 15, 15", rest: "60 sec", note: "Standalone · ascending-weight pyramid" },
        { name: "Wrist Rolls", tag: null, sets: "5×20", rest: "60 sec", note: "Standalone · static 5×20" },
        { name: "DB Wrist Curl", tag: "SUPERSET", sets: "5×20", rest: "60 sec", note: "SUPERSET · Archetype A (DB/Bench) — same bench" },
        { name: "Kneeling Single-Arm DB Forearm Curl", tag: "SUPERSET", sets: "5×20 each", rest: "60 sec", note: "SUPERSET · Archetype A · same bench, right after the wrist curls" },
      ]},
      { type: "rest", label: "Day 4", session: "Rest Day" },
      { type: "training", label: "Day 5", session: "Full Body (Circuit Format)", icon: "🔁", color: "#f97316", exCount: 8, meta: "Continuous Circuit · 45–60 sec Rest", exercises: [
        { name: "Weighted Push-ups", tag: "CIRCUIT", sets: "5×15", rest: "45 sec", note: "CIRCUIT · straight into the next exercise · rest only between full rounds" },
        { name: "Plate Shoulder Front Raise", tag: "CIRCUIT", sets: "5×15", rest: "45 sec", note: "CIRCUIT · single weight plate, arms straight" },
        { name: "Plate Press", tag: "CIRCUIT", sets: "5×15", rest: "45 sec", note: "CIRCUIT · plate pressed straight overhead or out from chest" },
        { name: "Alternating Kettlebell Swings", tag: "CIRCUIT", sets: "5×20", rest: "45 sec", note: "CIRCUIT · hip-hinge drive, alternate arms each rep" },
        { name: "Double Arm Kettlebell Swings", tag: "CIRCUIT", sets: "5×20", rest: "45 sec", note: "CIRCUIT · both hands on the bell, full hip extension" },
        { name: "Bodyweight Squats", tag: "CIRCUIT", sets: "5×25", rest: "45 sec", note: "CIRCUIT · full depth, brisk tempo" },
        { name: "Walking Lunges", tag: "CIRCUIT", sets: "5×20 each", rest: "45 sec", note: "CIRCUIT · bodyweight, continuous steps" },
        { name: "Spider Crawl", tag: "CIRCUIT", sets: "5×20 (10 each side)", rest: "60 sec", note: "CIRCUIT · finisher · rest 60 sec before repeating the round" },
      ]},
      { type: "training", label: "Day 6", session: "Core (Circuit Format)", icon: "🎯", color: "#eab308", exCount: 8, meta: "Continuous Circuit · 45–60 sec Rest", exercises: [
        { name: "Hanging Leg Raises", tag: "CIRCUIT", sets: "5×15", rest: "45 sec" },
        { name: "Ab Wheel Rollout", tag: "CIRCUIT", sets: "5×15", rest: "45 sec" },
        { name: "Plank", tag: "CIRCUIT", sets: "5×45 sec hold", rest: "45 sec" },
        { name: "Side Plank", tag: "CIRCUIT", sets: "5×30 sec each side", rest: "45 sec" },
        { name: "Sit-Ups (AMRAP)", tag: "CIRCUIT", sets: "5×AMRAP", rest: "45 sec" },
        { name: "USA Twists", tag: "CIRCUIT", sets: "5×20", rest: "45 sec" },
        { name: "V-Sit", tag: "CIRCUIT", sets: "5×15", rest: "45 sec" },
        { name: "In & Outs", tag: "CIRCUIT", sets: "5×20", rest: "60 sec", note: "CIRCUIT · finisher · rest 60 sec before repeating the round" },
      ]},
      { type: "training", label: "Day 7", session: "Calves & Forearms", icon: "🦶", color: "#0891b2", exCount: 8, meta: "3 Pyramids · 1 Static · 2 Supersets · 45–60 sec Rest", exercises: [
        { name: "Standing Calf Raise (feet neutral)", tag: null, sets: "25, 20, 20, 15, 12", rest: "60 sec", note: "Standalone · single-station machine · ascending-weight pyramid" },
        { name: "Seated Calf Raise (feet neutral)", tag: null, sets: "15, 15, 20, 20, 25", rest: "60 sec", note: "Standalone · single-station machine · reverse pyramid" },
        { name: "Leg Press Calf Raise", tag: "SUPERSET", sets: "5×20", rest: "60 sec", note: "SUPERSET · Archetype C — bodyweight calf raises right on the same platform" },
        { name: "Calf Raises", tag: "SUPERSET", sets: "5×20", rest: "60 sec", note: "SUPERSET · Archetype C · bodyweight, same leg press platform" },
        { name: "Barbell Wrist Curl", tag: null, sets: "20, 20, 15, 15", rest: "60 sec", note: "Standalone · ascending-weight pyramid" },
        { name: "Wrist Rolls", tag: null, sets: "5×20", rest: "60 sec", note: "Standalone · static 5×20" },
        { name: "DB Wrist Curl", tag: "SUPERSET", sets: "5×20", rest: "60 sec", note: "SUPERSET · Archetype A (DB/Bench) — same bench" },
        { name: "Kneeling Single-Arm DB Forearm Curl", tag: "SUPERSET", sets: "5×20 each", rest: "60 sec", note: "SUPERSET · Archetype A · same bench, right after the wrist curls" },
      ]},
    ]
  },

];
