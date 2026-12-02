#!/usr/bin/env node
/* Settings review, Phase 2: the side menu (mc-drawer.js).

   Holds the three things the owner decided (2026-12-02) and the one lesson
   the app already paid for:
     1. The ☰ button is on the hub screens and nowhere else: Home's greeting
        row and its Programs / Conditioning / Nutrition top bars (4 on
        dashboard.html), History and Stats. A workout page must not carry it or
        load mc-drawer.js -- a floating top control there was retired once
        already (M4) because the session bar covered it.
     2. Every page that has a button loads mc-drawer.js, so no button is inert.
     3. The menu lists exactly the owner's items, in order, and every link
        opens a page that exists.
     4. The overlay keeps mc-sheet.js's contract: data-mc-sheet, a Close
        control, and a backdrop click that closes it.

   mc-drawer.js is executed in a vm, not grepped, so ITEMS is the list the
   phone actually renders. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');

let fails = 0;
function check(name, ok, detail) {
  if (ok) console.log('  ok  ' + name);
  else { fails++; console.log('  FAIL ' + name + (detail ? ' -- ' + detail : '')); }
}
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const BTN = /class="mc-drawer-btn"/g;
const LOADS = /<script src="mc-drawer\.js"><\/script>/;

const HUBS = { 'dashboard.html': 4, 'workout-logs.html': 1, 'stats.html': 1 };
Object.keys(HUBS).forEach(f => {
  const src = read(f);
  const n = (src.match(BTN) || []).length;
  check(f + ' carries ' + HUBS[f] + ' menu button(s)', n === HUBS[f], 'found ' + n);
  check(f + ' loads mc-drawer.js', LOADS.test(src));
});
check('Home no longer carries the Phase 1 Settings gear (option 1A)', !/dash-settings/.test(read('dashboard.html')));

const tracked = require('child_process').execSync('git ls-files "*.html"', { cwd: ROOT }).toString().trim().split('\n');
const strays = tracked.filter(f => !HUBS[f]).filter(f => {
  const s = read(f);
  return BTN.test(s) || LOADS.test(s);
});
BTN.lastIndex = 0;
check('no other page carries the menu button or loads mc-drawer.js', strays.length === 0, strays.join(', '));

// Execute the module to read ITEMS as rendered.
const win = { addEventListener() {} };
const ctx = { window: win, document: { addEventListener() {} }, location: { pathname: '/dashboard.html', search: '' } };
vm.createContext(ctx);
vm.runInContext(read('mc-drawer.js'), ctx);
const D = win.MC_DRAWER;
check('mc-drawer.js publishes MC_DRAWER', !!(D && D.open && D.close && D.ITEMS));
const items = D ? D.ITEMS : [];
const want = [
  ['', 'Home'],
  ['Train', 'Quick Pump'], ['Train', 'Max-Out Calculator'], ['Train', 'Bonus workouts'],
  ['Track', 'Stats'], ['Track', 'MC Wrapped'],
  ['System', 'Settings'], ['System', 'Account'], ['System', 'Quick Tour'], ['System', 'Program guide'], ['System', 'Report a problem']
];
check('the menu lists the owner\'s items, in order',
  JSON.stringify(items.map(i => [i.group, i.label])) === JSON.stringify(want),
  JSON.stringify(items.map(i => i.label)));
items.forEach(i => {
  if (i.href) {
    const file = i.href.split('?')[0];
    check('"' + i.label + '" opens ' + file + ', which exists', fs.existsSync(path.join(ROOT, file)));
  } else check('"' + i.label + '" has an action', !!i.action);
});
const tabs = ['workout-logs.html', 'dashboard.html?tab=programs', 'dashboard.html?tab=conditioning', 'dashboard.html?tab=nutrition'];
check('no bottom-tab destination is repeated in the menu (owner decision)',
  !items.some(i => i.href && tabs.includes(i.href)));

const src = read('mc-drawer.js');
check('the overlay is adopted by mc-sheet.js (data-mc-sheet)', /setAttribute\('data-mc-sheet', ''\)/.test(src));
check('the overlay has a Close control mc-sheet.js recognises', /aria-label="Close"/.test(src));
check('a click on the backdrop closes it', /e\.target === overlay/.test(src));

if (fails) { console.log('\ncheck-drawer: ' + fails + ' failure(s)'); process.exit(1); }
console.log('\ncheck-drawer: all checks passed');
