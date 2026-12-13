#!/usr/bin/env node
// upsert-health's healthRow() (fleet audit B-DB-001), run from the function's
// own source: health-row.mjs is plain JavaScript, so this test executes the
// code that deploys, and checks index.ts still uses it.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = path.join(__dirname, '..', 'supabase/functions/upsert-health');
const index = fs.readFileSync(path.join(dir, 'index.ts'), 'utf8');
if (!/import \{ healthRow \} from '\.\/health-row\.mjs'/.test(index) || !/healthRow\(body, user\.id/.test(index)) {
  console.error('FAIL: upsert-health/index.ts no longer builds its row with health-row.mjs'); process.exit(1);
}
const src = fs.readFileSync(path.join(dir, 'health-row.mjs'), 'utf8').replace(/^export function /m, 'function ');
const ctx = { Intl, Date };
vm.createContext(ctx);
vm.runInContext(src + '\n;this.healthRow = healthRow;', ctx, { filename: 'health-row.mjs' });
const { healthRow } = ctx;

let fails = 0;
const t = (name, ok, extra) => { if (ok) console.log('  ok  ' + name); else { fails++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const NOW = '2026-12-13T12:00:00.000Z';
const j = v => JSON.stringify(v);

const partial = healthRow({ date: '2026-12-10', steps: 8234 }, 'u1', NOW);
t('an upload with steps alone writes steps and nothing else (no NULL over the rest)',
  partial.row && partial.row.steps === 8234 && !('resting_heart_rate' in partial.row) && !('hrv_ms' in partial.row)
  && !('sleep_hours' in partial.row) && !('active_calories' in partial.row), j(partial));
t('the user id comes from the caller, never the body',
  healthRow({ date: '2026-12-10', steps: 1, user_id: 'someone-else' }, 'u1', NOW).row.user_id === 'u1');
t('"8,234" is read as 8234', healthRow({ date: '2026-12-10', steps: '8,234' }, 'u1', NOW).row.steps === 8234);
t('fractional steps are rounded to a whole number', healthRow({ date: '2026-12-10', steps: 8234.6 }, 'u1', NOW).row.steps === 8235);
t('sleep keeps its fraction', healthRow({ date: '2026-12-10', sleep_hours: 7.25 }, 'u1', NOW).row.sleep_hours === 7.25);
t('a non-number is a 400 that names the field', /steps/.test(healthRow({ date: '2026-12-10', steps: 'lots' }, 'u1', NOW).error || ''));
t('a negative value is refused', !!healthRow({ date: '2026-12-10', hrv_ms: -4 }, 'u1', NOW).error);
t('an upload with no values is refused', !!healthRow({ date: '2026-12-10' }, 'u1', NOW).error);
t('a missing date is refused', !!healthRow({ steps: 5 }, 'u1', NOW).error);
t('a nonsense date is refused', !!healthRow({ date: 'yesterday', steps: 5 }, 'u1', NOW).error);
t('11:30 PM ET sent as UTC is the New York evening, not the next day',
  healthRow({ date: '2026-12-11T04:30:00Z', steps: 5 }, 'u1', NOW).row.date === '2026-12-10');
t('a timestamp with its own offset lands on that New York day',
  healthRow({ date: '2026-07-04T23:00:00-04:00', steps: 5 }, 'u1', NOW).row.date === '2026-07-04');
t('a plain date is kept as sent', healthRow({ date: '2026-12-10', steps: 5 }, 'u1', NOW).row.date === '2026-12-10');

if (fails) { console.error(`\n${fails} upsert-health check(s) failed`); process.exit(1); }
console.log('\nupsert-health: healthRow writes only what an upload carries, validated, on a New York day');
