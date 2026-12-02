#!/usr/bin/env node
/* Settings review, Phase 1: every switch on workout-settings.html says whose
   setting it is (the finance app's pattern), and the tag must be TRUE.

   A tag that says "This phone" on a store that syncs, or "Account" on one that
   doesn't, is worse than no tag, so this reads store-registry.json rather than
   trusting the page:
     - every GROUPS row (mc_prefs_v1) and NOTIFY row (mc_notify_v1) carries a
       scope, and that scope matches the store's `sync` flag;
     - the Look summary and Reduce motion are tagged This phone, and every
       store the Look card writes is unsynced;
     - the Notifications permission switch, the one control that does not wait
       for Save changes, is tagged Saves now;
     - the section chips each name a section id that exists. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(ROOT, 'workout-settings.html'), 'utf8');
const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'store-registry.json'), 'utf8'));
const stores = reg.stores || reg;

let fails = 0;
function check(name, ok, detail) {
  if (ok) console.log('  ok  ' + name);
  else { fails++; console.log('  FAIL ' + name + (detail ? ' -- ' + detail : '')); }
}
function scopeFor(key) {
  const s = stores[key];
  if (!s) return null;
  return s.sync ? 'account' : 'phone';
}
function block(name) {
  const at = page.indexOf('var ' + name + ' = [');
  if (at < 0) return '';
  let depth = 0, i = page.indexOf('[', at);
  for (let j = i; j < page.length; j++) {
    if (page[j] === '[') depth++;
    else if (page[j] === ']' && --depth === 0) return page.slice(i, j + 1);
  }
  return '';
}
function rows(src) {
  return (src.match(/\{\s*k:\s*'[^']+'[^}]*\}/g) || []).map(r => ({
    k: (r.match(/k:\s*'([^']+)'/) || [])[1],
    scope: (r.match(/scope:\s*'([^']+)'/) || [])[1]
  }));
}

const groups = rows(block('GROUPS'));
const notify = rows(block('NOTIFY'));
check('GROUPS found', groups.length >= 8, groups.length + ' rows');
check('NOTIFY found', notify.length >= 3, notify.length + ' rows');

const prefsScope = scopeFor('mc_prefs_v1');
const notifyScope = scopeFor('mc_notify_v1');
check('mc_prefs_v1 is in store-registry.json', !!prefsScope);
check('mc_notify_v1 is in store-registry.json', !!notifyScope);
groups.forEach(r => check('GROUPS ' + r.k + ' is tagged ' + prefsScope, r.scope === prefsScope, 'tagged ' + (r.scope || 'nothing')));
notify.forEach(r => check('NOTIFY ' + r.k + ' is tagged ' + notifyScope, r.scope === notifyScope, 'tagged ' + (r.scope || 'nothing')));

['mc_look_v1', 'mc_personal_theme_v1', 'mc_theme_mode'].forEach(k =>
  check(k + ' (the Look card) does not sync, so This phone is true', scopeFor(k) === 'phone', 'registry says ' + scopeFor(k)));
check('Look summary is tagged This phone', /id="wsLookName"><\/span><span class="ws-tag" data-scope="phone">This phone</.test(page));
check('Reduce motion is tagged This phone', /Reduce motion' \+ tagHtml\('phone'\)/.test(page));
check('the Notifications permission switch is tagged Saves now',
  /id="wsPush"[\s\S]{0,300}data-scope="now">Saves now</.test(page));
check('rows render their tag', (page.match(/tagHtml\(r\.scope\)/g) || []).length === 2);

const chips = [...page.matchAll(/class="ws-chip" href="#([a-z-]+)"/g)].map(m => m[1]);
check('section chips present', chips.length >= 5, chips.join(', '));
chips.forEach(id => check('chip #' + id + ' has a section',
  page.includes('id="' + id + '"') || (id === 'workout' && page.includes(`' id="workout"'`))));

if (fails) { console.log('\ncheck-settings-scope: ' + fails + ' failure(s)'); process.exit(1); }
console.log('\ncheck-settings-scope: all checks passed');
