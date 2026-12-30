#!/usr/bin/env node
'use strict';
/* ==========================================================================
   test-mc-sync-runtime.js — regression coverage for findings S1 and S2
   against mc-sync.js's REAL pull()/push()/maybeReload() flow (not a copy).

   Same vm-sandbox technique as tools/test-mc-sync-merge.js, one level
   further: that file only needs the merge functions (pure, hoisted before
   the early-return guards, so they work even when MC_SB is null). This test
   needs the actual runtime cycle — pull() -> push() -> maybeReload() — which
   only exists once MC_SB.configured is true and the module runs past those
   guards, so this sandbox provides a minimal but real MC_SB (a fake Supabase
   client resolving fixed rows) and a controllable localStorage whose
   setItem() can throw QuotaExceededError for a chosen key. The module's own
   bottom-of-file bootstrap (MC_SB.ready -> currentUser() -> start()) then
   runs its real pull/push/maybeReload cycle automatically, same as in a
   real page — nothing here calls those functions directly except where a
   test needs to re-trigger the drain listeners a real focus event would.

   S1: a local write that fails (quota) must not let push() re-upload the
       stale, still-unmerged local value over what the server holds.
   S2: (a) a reload must never fire while workoutInProgress() is true — it
       must defer and fire once the drain listener (focus) sees the workout
       end; (b) push() must complete before any reload.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.resolve(__dirname, '../mc-sync.js'), 'utf8');

let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; } else { fail++; console.error('  ✗ ' + name); } }
// One setImmediate is enough: Node drains the ENTIRE microtask queue —
// including microtasks newly scheduled by other microtasks — before running
// the next macrotask, and every chain here (MC_SB.ready -> currentUser() ->
// start() -> pull() -> push() -> maybeReload()) is promise-only, no real timers.
const flush = () => new Promise(r => setImmediate(r));

// throwOnKeys: Set of localStorage keys whose setItem() throws (simulates
// QuotaExceededError). log: ordered array of side-effect tags ('upsert:<key>',
// 'reload'), used to assert S2's push-before-reload ordering.
function loadModule(throwOnKeys, wip, log, pullRows, opts) {
    opts = opts || {};
    const store = {};
    const upserted = [];
    const fetchCalls = [];
    const windowListeners = {}, docListeners = {};
    let authChangeCb = null;

    const localStorage = {
        getItem: k => (k in store ? store[k] : null),
        setItem: (k, v) => {
            if (throwOnKeys.has(k)) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; }
            store[k] = v;
        },
        removeItem: k => { delete store[k]; },
        get length() { return Object.keys(store).length; },
        key: i => Object.keys(store)[i] || null,
    };
    const sessionStorage = { getItem: () => null, setItem: () => {} };

    const client = {
        supabaseUrl: 'https://fake.supabase.co',
        supabaseKey: 'fake-anon-key',
        auth: { onAuthStateChange: cb => { authChangeCb = cb; } },
        from: () => ({
            select: () => ({ eq: () => Promise.resolve({ data: pullRows || [], error: null }) }),
            // PATCH ... where updated_at is still what this device read (putRow()).
            update: (patch) => {
                const f = {};
                const q = { eq: (k, v) => { f[k] = v; return q; }, select: () => {
                    log.push('update:' + f.store_key + '@' + f.updated_at);
                    if (opts.upsertShouldFail && opts.upsertShouldFail(f.store_key)) return Promise.resolve({ error: { message: opts.failMessage ? opts.failMessage(f.store_key) : 'simulated network failure' } });
                    const lost = opts.moved && opts.moved(f, patch);
                    if (!lost) upserted.push(f.store_key);
                    return Promise.resolve({ data: lost ? [] : [{ store_key: f.store_key }], error: null });
                } };
                return q;
            },
            upsert: (row, how) => ({ select: () => {
                upserted.push(row.store_key);
                if (opts.upsertShouldFail && opts.upsertShouldFail(row.store_key)) {
                    log.push('upsert-fail:' + row.store_key);
                    return Promise.resolve({ error: { message: opts.failMessage ? opts.failMessage(row.store_key) : 'simulated failure' } });
                }
                log.push('upsert:' + row.store_key);
                return Promise.resolve({ data: [{ store_key: row.store_key }], error: null });
            } }),
        }),
    };
    const MC_SB = {
        configured: true,
        ready: Promise.resolve(client),
        currentUser: () => Promise.resolve(opts.user || { id: 'u1' }),
    };

    const doc = {
        visibilityState: 'visible',
        addEventListener(type, cb) { (docListeners[type] = docListeners[type] || []).push(cb); },
        getElementById(id) {
            if (id === 'timerFloat' && wip.timerVisible) return { classList: { contains: c => c === 'visible' } };
            return null;
        },
        querySelector() { return wip.checked ? {} : null; },
    };
    const win = { addEventListener(type, cb) { (windowListeners[type] = windowListeners[type] || []).push(cb); } };
    if (opts.MC_SESSION_LIVE) win.MC_SESSION_LIVE = opts.MC_SESSION_LIVE;
    const location = { reload() { log.push('reload'); } };
    // S3: keepaliveFlush() calls the bare global fetch(), not client.from() —
    // separate mock, tracking calls so tests can assert keepalive:true and
    // the request shape without a real network (unavailable in this sandbox).
    const fetchMock = (url, init) => { fetchCalls.push({ url, init }); return Promise.resolve({ ok: true }); };

    const sandbox = {
        module: { exports: {} },
        window: win, document: doc, location,
        localStorage, sessionStorage,
        fetch: fetchMock,
        navigator: { onLine: true },
        setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout,
        console,
    };
    if (opts.answers) win.MC_SHEET = { confirm: () => Promise.resolve(opts.answers.shift()) };
    if (opts.preStore) Object.assign(store, opts.preStore);
    if (opts.errlog) win.MC_ERRLOG = { rec: (k, m, x) => opts.errlog.push({ k, m, x }) };
    win.MC_SB = MC_SB;        // module reads window.MC_SB in the early-return guard...
    sandbox.MC_SB = MC_SB;    // ...and bare MC_SB everywhere else (both resolve to `window` in a real page)
    vm.createContext(sandbox);
    vm.runInContext(SRC, sandbox, { filename: 'mc-sync.js' });
    return {
        M: sandbox.module.exports,
        store, upserted, fetchCalls, doc,
        fireFocus: () => (windowListeners.focus || []).forEach(cb => cb()),
        firePagehide: () => (windowListeners.pagehide || []).forEach(cb => cb()),
        fireOnline: () => (windowListeners.online || []).forEach(cb => cb()),
        fireAuthChange: (event, session) => { if (authChangeCb) authChangeCb(event, session); },
    };
}

(async () => {
    // ---- S1: a failed local write must block that key from being re-uploaded ----
    {
        const log = [];
        const { M, store, upserted } = loadModule(new Set(['mc_active_prog']), {}, log,
            [{ store_key: 'mc_active_prog', data: 'remoteNew' }]);
        store['mc_active_prog'] = JSON.stringify('localOld');   // pre-existing local value
        await flush();   // module's own MC_SB.ready->currentUser()->start()->pull()->push() runs automatically
        ok('S1: a write that throws leaves quotaBlocked set for that key', !!M.getQuotaBlocked()['mc_active_prog']);
        ok('S1: the failed write did not corrupt or clear the existing local value',
            store['mc_active_prog'] === JSON.stringify('localOld'));
        ok('S1: snapshot was NOT advanced to the remote value on a failed write',
            M.getSnapshot()['mc_active_prog'] !== JSON.stringify('remoteNew'));
        ok('S1: push() never uploaded the quota-blocked key (would overwrite the server\'s newer data)',
            upserted.indexOf('mc_active_prog') === -1);
    }

    // ---- S1 (control): once the write succeeds, the key is not blocked ----
    {
        const log = [];
        const { M, store } = loadModule(new Set(), {}, log,
            [{ store_key: 'mc_active_prog', data: 'remoteNew' }]);
        store['mc_active_prog'] = JSON.stringify('localOld');
        await flush();
        ok('S1 control: a successful write is not blocked', !M.getQuotaBlocked()['mc_active_prog']);
    }

    // ---- S2a: a reload must not fire while workoutInProgress(), and must
    // fire once the drain listener sees the workout end ----
    {
        const log = [];
        const wip = { checked: true };   // mid-workout: a set is checked
        const { fireFocus } = loadModule(new Set(), wip, log,
            [{ store_key: 'mc_active_prog', data: 'remoteNew' }]);   // a real pulled change, so pulledChange=true
        await flush();
        ok('S2a: no reload while mid-workout, even with a pulled change pending', log.indexOf('reload') === -1);
        wip.checked = false;   // workout ends
        fireFocus();           // the drain listener wired in start() (mirrors mc-sw-update.js's applyIfIdle)
        ok('S2a: the deferred reload fires once idle', log.indexOf('reload') !== -1);
    }
    // #554: a conditioning page has no checked set; it answers for itself.
    {
        const log = [], live = { on: true };
        const { fireFocus } = loadModule(new Set(), {}, log,
            [{ store_key: 'mc_active_prog', data: 'remoteNew' }], { MC_SESSION_LIVE: () => live.on });
        await flush();
        ok('#554: no sync reload while a page says its session is live', log.indexOf('reload') === -1);
        live.on = false; fireFocus();
        ok('#554: the held sync reload fires once it is not', log.indexOf('reload') !== -1);
    }

    // ---- S2b: push() must complete before a reload can fire (ordering) ----
    {
        const log = [];
        const { store } = loadModule(new Set(), {}, log,   // idle: no workout in progress
            [{ store_key: 'mc_active_prog', data: 'remoteNew' }]);
        // A second, unrelated store with a genuinely unsynced local value, so
        // push() has something real to upload regardless of what the pull
        // above already reconciled — isolates the ORDERING assertion from
        // the merge-equality details of the pulled key.
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1, note: 'x' }]);
        await flush();
        const upsertIdx = log.indexOf('upsert:mc_workout_log_v1');
        const reloadIdx = log.indexOf('reload');
        ok('S2b: the pushed key\'s upsert happened', upsertIdx !== -1);
        ok('S2b: reload fired', reloadIdx !== -1);
        ok('S2b: push completed before reload (upload is not abandoned by an unload)', upsertIdx < reloadIdx);
    }

    // ---- S3: pendingRows() mirrors exactly what push() would upload ----
    {
        const log = [];
        const { M, store } = loadModule(new Set(), {}, log, []);
        await flush();   // let the initial bootstrap push settle first
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        const rows = M.pendingRows();
        ok('S3: pendingRows() includes a genuinely unsynced local store', rows.some(r => r.store_key === 'mc_workout_log_v1'));
        ok('S3: pendingRows() row carries the right user/device shape', rows.every(r => r.user_id === 'u1' && r.device_id));
    }

    // ---- S3: keepaliveFlush() sends a real keepalive fetch with pending rows ----
    {
        const log = [];
        const { M, fetchCalls, store } = loadModule(new Set(), {}, log, []);
        await flush();
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        M.setAccessToken('fake-token');
        M.keepaliveFlush();
        ok('S3: keepaliveFlush() issues a fetch when there is pending data and a token', fetchCalls.length === 1);
        ok('S3: the fetch is keepalive:true (the whole point — survives real unload)',
            fetchCalls[0] && fetchCalls[0].init && fetchCalls[0].init.keepalive === true);
        ok('S3: the fetch carries an Authorization bearer header',
            fetchCalls[0] && fetchCalls[0].init.headers.Authorization === 'Bearer fake-token');
        const body = fetchCalls[0] && JSON.parse(fetchCalls[0].init.body);
        ok('S3: the fetch body contains the pending row', Array.isArray(body) && body.some(r => r.store_key === 'mc_workout_log_v1'));
    }

    // ---- S3: keepaliveFlush() is a safe no-op with no access token yet ----
    {
        const log = [];
        const { M, fetchCalls, store } = loadModule(new Set(), {}, log, []);
        await flush();
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        let threw = false;
        try { M.keepaliveFlush(); } catch (e) { threw = true; }
        ok('S3: keepaliveFlush() does not throw with no access token yet', !threw);
        ok('S3: ...and does not fetch either', fetchCalls.length === 0);
    }

    // ---- S3: pagehide triggers the keepalive beacon ----
    {
        const log = [];
        const { M, fetchCalls, store, firePagehide } = loadModule(new Set(), {}, log, []);
        await flush();
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        M.setAccessToken('fake-token');
        firePagehide();
        ok('S3: pagehide fires the keepalive beacon', fetchCalls.length === 1);
    }

    // ---- S4: TOKEN_REFRESHED retries a pending push ----
    {
        const log = [];
        const { M, fireAuthChange, store } = loadModule(new Set(), {}, log, []);
        await flush();   // initial bootstrap push runs first, with nothing pending yet
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        fireAuthChange('TOKEN_REFRESHED', { access_token: 'tok2', user: { id: 'u1' } });
        await flush();
        ok('S4: TOKEN_REFRESHED retries a push for anything pending', log.indexOf('upsert:mc_workout_log_v1') !== -1);
        ok('S4: accessToken is updated from the auth event', M.getAccessToken() === 'tok2');
    }

    // ---- S4: SIGNED_OUT clears user; push()/pull() no-op safely afterward ----
    {
        const log = [];
        const { M, fireAuthChange } = loadModule(new Set(), {}, log, []);
        await flush();
        fireAuthChange('SIGNED_OUT', null);
        let threw = false;
        try { await M.push(); await M.pull(); } catch (e) { threw = true; }
        ok('S4: push()/pull() after SIGNED_OUT resolve without throwing', !threw);
    }

    // ---- S4: a failed upsert surfaces on getLastError() instead of vanishing ----
    {
        const log = [];
        const { M, store } = loadModule(new Set(), {}, log, [], { upsertShouldFail: k => k === 'mc_workout_log_v1' });
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        await flush();
        const err = M.getLastError();
        ok('S4: a failed push is recorded on getLastError() instead of silently discarded',
            !!(err && err.op === 'push' && err.key === 'mc_workout_log_v1'));
    }

    // ---- #416: one lost connection is one diagnostics entry, not one per store ----
    {
        const log = [], errlog = [];
        const { M, store, upserted } = loadModule(new Set(), {}, log, [],
            { upsertShouldFail: () => true, errlog });
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        store['mc_body_v1'] = JSON.stringify([{ id: 'b1' }]);
        store['mc_macros_v1'] = JSON.stringify({ goals: {} });
        store['mc_setlog_v1'] = JSON.stringify({ 'p|bench': [{ d: '2026-11-01', sets: {} }], 'q|row': [{ d: '2026-11-01', sets: {} }] });
        await flush();
        ok('#416: the push really did fail on several stores (fixture check)', upserted.length >= 4);
        ok('#416: a push that fails on every store records exactly 1 entry', errlog.length === 1);
        ok('#416: the entry is kind network', errlog[0] && errlog[0].k === 'network');
        ok('#416: the message names no store key, so the fingerprint is stable',
            errlog[0] && errlog[0].m === 'Sync push failed: simulated failure');
        ok('#416: the store keys stay available in the stack field',
            !!(errlog[0] && /mc_workout_log_v1/.test(errlog[0].x) && /mc_body_v1/.test(errlog[0].x)));
        ok('#416: the stack field says how many stores failed',
            !!(errlog[0] && errlog[0].x.indexOf(upserted.length + ' stores: ') === 0));
        ok('#416: getLastError() still names a store', !!(M.getLastError() && M.getLastError().key));
        await M.push();
        ok('#416: a retry inside 30 minutes records nothing new', errlog.length === 1);
    }

    // ---- #416: a different failure in the same cycle is its own entry ----
    {
        const errlog = [];
        const { store } = loadModule(new Set(), {}, [], [], {
            upsertShouldFail: k => k === 'mc_workout_log_v1' || k === 'mc_body_v1', errlog,
            failMessage: k => (k === 'mc_body_v1' ? 'permission denied' : 'server error')
        });
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        store['mc_body_v1'] = JSON.stringify([{ id: 'b1' }]);
        await flush();
        ok('#416: two distinct messages stay two entries', errlog.length === 2);
    }

    // ---- field-error #388-#407, #418: a push cut off by backgrounding the
    // app is not a crash. iOS rejects a suspended fetch with `Load failed`. ----
    {
        const errlog = [];
        const { M, store, doc } = loadModule(new Set(), {}, [], [],
            { upsertShouldFail: () => true, errlog, failMessage: () => 'TypeError: Load failed' });
        doc.visibilityState = 'hidden';
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        await flush();
        ok('hidden: a push failing while the page is hidden records no diagnostics entry', errlog.length === 0);
        ok('hidden: getLastError() still records it', !!(M.getLastError() && M.getLastError().op === 'push'));
        doc.visibilityState = 'visible';
        await M.push();
        ok('hidden: a hidden failure does not count toward #458\'s two-in-a-row', errlog.length === 0);
        await M.push();
        ok('hidden: the change is retried, and a second foreground failure IS recorded', errlog.length === 1);
    }

    // ---- #458: one foreground `Load failed` right after resume is not a
    // fault; a second in a row is. A server refusal is reported at once. ----
    {
        const errlog = [];
        const { M, store } = loadModule(new Set(), {}, [], [],
            { upsertShouldFail: () => true, errlog, failMessage: () => 'TypeError: Load failed' });
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        await flush();
        ok('#458: a single foreground network failure records no diagnostics entry', errlog.length === 0);
        ok('#458: getLastError() still records it', !!(M.getLastError() && M.getLastError().op === 'push'));
        await M.push();
        ok('#458: a second network failure in a row IS recorded', errlog.length === 1);
        ok('#458: the entry is kind network', errlog[0] && errlog[0].k === 'network');
    }
    {
        let fail = true;
        const errlog = [];
        const { M, store } = loadModule(new Set(), {}, [], [],
            { upsertShouldFail: () => fail, errlog, failMessage: () => 'Failed to fetch' });
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        await flush();
        fail = false;
        await M.push();
        fail = true;
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 2 }]);
        await M.push();
        ok('#458: a successful push in between resets the streak', errlog.length === 0);
    }
    {
        // #458 recurrence: resume fails, the app is backgrounded and the
        // hidden flush gets through, then the next resume fails again. The
        // hidden success proved the network works, so the streak is over.
        let fail = true;
        const errlog = [];
        const { M, store, doc } = loadModule(new Set(), {}, [], [],
            { upsertShouldFail: () => fail, errlog, failMessage: () => 'TypeError: Load failed' });
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        await flush();
        fail = false;
        doc.visibilityState = 'hidden';
        await M.push();
        doc.visibilityState = 'visible';
        fail = true;
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 2 }]);
        await M.push();
        ok('#458: a successful push made while hidden also resets the streak', errlog.length === 0);
        await M.push();
        ok('#458: after that reset, a second foreground failure in a row is still recorded', errlog.length === 1);
    }
    {
        const errlog = [];
        const { store } = loadModule(new Set(), {}, [], [],
            { upsertShouldFail: () => true, errlog, failMessage: () => 'new row violates row-level security policy' });
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        await flush();
        ok('#458: a server refusal is still recorded on its first failure', errlog.length === 1);
    }
    {
        // started hidden, rejected after the app came back to the foreground
        const errlog = [];
        const { M, store, doc } = loadModule(new Set(), {}, [], [],
            { upsertShouldFail: () => true, errlog, failMessage: () => 'TypeError: Load failed' });
        await flush();
        errlog.length = 0;
        store['mc_body_v1'] = JSON.stringify([{ id: 'b1' }]);
        doc.visibilityState = 'hidden';
        const p = M.push();
        doc.visibilityState = 'visible';
        await p;
        ok('hidden: a push STARTED hidden records nothing even if it fails after resume', errlog.length === 0);
    }

    // ---- S5 (partial): reconnecting retries immediately, not on the next
    // periodic timer, when sync already started ----
    {
        const log = [];
        const { store, fireOnline } = loadModule(new Set(), {}, log, []);
        await flush();
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'w1', ts: 1 }]);
        fireOnline();
        await flush();
        ok('S5: an online event retries sync immediately for a pending change',
            log.indexOf('upsert:mc_workout_log_v1') !== -1);
    }

    // ---- fleet audit B-SEC-005: whose data is on this phone ----
    // Athlete A synced here and signed out; athlete B signs in on the same phone.
    {
        const A = { mc_sync_owner_v1: 'userA', mc_workout_log_v1: JSON.stringify([{ id: 'wA', ts: 1 }]),
                    mc_body_v1: JSON.stringify([{ id: 'bA', ts: 1 }]), mc_theme_mode: 'dark' };
        // B chooses "Remove them": A's data leaves the phone, nothing of A's is uploaded.
        {
            const log = [];
            const { store, upserted } = loadModule(new Set(), {}, log, [], { user: { id: 'userB' }, preStore: Object.assign({}, A), answers: [true] });
            await flush(); await flush();
            ok('B-SEC-005: removing clears the other account\'s workouts from the phone', !store.mc_workout_log_v1 && !store.mc_body_v1);
            ok('B-SEC-005: removing keeps device settings', store.mc_theme_mode === 'dark');
            ok('B-SEC-005: the phone now belongs to B', store.mc_sync_owner_v1 === 'userB');
            ok('B-SEC-005: nothing of A\'s was uploaded under B', upserted.indexOf('mc_workout_log_v1') < 0 && upserted.indexOf('mc_body_v1') < 0);
        }
        // B answers "Not now" twice: no sync at all this visit.
        {
            const log = [];
            const { store, upserted } = loadModule(new Set(), {}, log, [], { user: { id: 'userB' }, preStore: Object.assign({}, A), answers: [false, false] });
            await flush(); await flush();
            ok('B-SEC-005: declining both keeps the data and uploads nothing', upserted.length === 0 && !!store.mc_workout_log_v1 && store.mc_sync_owner_v1 === 'userA');
        }
        // B chooses "Add them": the old behaviour, by choice.
        {
            const log = [];
            const { store, upserted } = loadModule(new Set(), {}, log, [], { user: { id: 'userB' }, preStore: Object.assign({}, A), answers: [false, true] });
            await flush(); await flush();
            ok('B-SEC-005: adopting uploads the phone\'s data under B', upserted.indexOf('mc_workout_log_v1') >= 0 && store.mc_sync_owner_v1 === 'userB');
        }
        // The same account again: no question.
        {
            const log = [];
            const answers = [];
            const { upserted } = loadModule(new Set(), {}, log, [], { user: { id: 'userA' }, preStore: Object.assign({}, A), answers });
            await flush(); await flush();
            ok('B-SEC-005: the owning account syncs without being asked', upserted.indexOf('mc_workout_log_v1') >= 0);
        }
        // No owner recorded yet (first sync after this change): it is adopted.
        {
            const pre = Object.assign({}, A); delete pre.mc_sync_owner_v1;
            const { store, upserted } = loadModule(new Set(), {}, [], [], { user: { id: 'userB' }, preStore: pre });
            await flush(); await flush();
            ok('B-SEC-005: a phone with no recorded owner is adopted by the first sync', store.mc_sync_owner_v1 === 'userB' && upserted.indexOf('mc_workout_log_v1') >= 0);
        }
    }

    // fleet audit B-TRUTH-004: mc-backup-status.js reads MC_SYNC.status()'s
    // lastError and blocked, so a failing backup does not read as in progress.
    {
        const bsSrc = fs.readFileSync(path.join(__dirname, '..', 'mc-backup-status.js'), 'utf8');
        const show = (st, online = true, acct = true) => {
            const el = { style: { cssText: '' }, dataset: {}, setAttribute() {}, removeAttribute() {} };
            const c = { document: { getElementById: () => el, addEventListener() {}, visibilityState: 'visible' },
                        setInterval() {}, navigator: { onLine: online }, Date, Math };
            c.window = c; c.MC_SYNC = { status: () => st };
            if (acct) c.MC_ACCOUNT = { openDiagnostics() {} };
            vm.createContext(c); vm.runInContext(bsSrc, c);
            return { text: el.textContent, tap: !!el.dataset.diag };
        };
        const now = Date.now(), d3 = now - 3 * 864e5;
        const a = show({ signedIn: true, pending: 2, lastPush: d3, lastPull: d3, lastError: { op: 'push', at: now }, blocked: [] });
        ok('B-TRUTH-004: a push failing since the last good one reads as failing, with when it last worked', /Backup failing/.test(a.text) && /3d ago/.test(a.text) && a.tap);
        ok('B-TRUTH-004: offline with changes waiting reads as waiting, not failing',
           /Offline/.test(show({ signedIn: true, pending: 2, lastPush: d3, lastPull: 0, lastError: { op: 'push', at: now }, blocked: [] }, false).text));
        ok('B-TRUTH-004: an old error behind a newer good push reads as backed up',
           /Backed up/.test(show({ signedIn: true, pending: 0, lastPush: now, lastPull: 0, lastError: { op: 'push', at: d3 }, blocked: [] }).text));
        ok('B-TRUTH-004: a store this device cannot write is said',
           /Storage full/.test(show({ signedIn: true, pending: 0, lastPush: now, lastPull: now, lastError: null, blocked: ['mc_setlog_v1'] }).text));
        ok('B-TRUTH-004: an app without Diagnostics shows the state without a tap target',
           show({ signedIn: true, pending: 1, lastPush: 0, lastPull: 0, lastError: { op: 'push', at: now }, blocked: [] }, true, false).tap === false);
    }

    // ---- the rehearsal: an upload never replaces a row another device wrote ----
    {
        const log = [], rows = [{ store_key: 'mc_workout_log_v1', data: [{ id: 'a', ts: 1 }], updated_at: 'T1' }];
        const sent = [];
        const { M, store } = loadModule(new Set(), {}, log, rows, { moved: (f, patch) => {
            sent.push({ at: f.updated_at, ids: patch.data.map(x => x.id).sort().join() });
            return f.updated_at !== rows[0].updated_at;
        } });
        await flush();
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'a', ts: 1 }, { id: 'mine', ts: 2 }]);
        rows[0] = { store_key: 'mc_workout_log_v1', data: [{ id: 'a', ts: 1 }, { id: 'theirs', ts: 3 }], updated_at: 'T2' };
        await M.push(); await flush();
        ok('CAS: the upload names the copy it was made from', sent[0] && sent[0].at === 'T1');
        ok('CAS: refused, it reads the newer copy and sends both devices\' workouts', !!sent[1] && sent[1].at === 'T2' && sent[1].ids === 'a,mine,theirs');
        ok('CAS: and stops there', sent.length === 2);
    }
    {
        const rows = [{ store_key: 'mc_workout_log_v1', data: [{ id: 'a', ts: 1 }], updated_at: '2026-11-02T18:00:00+00:00' }];
        const { M, fetchCalls, store } = loadModule(new Set(), {}, [], rows);
        await flush();
        store['mc_workout_log_v1'] = JSON.stringify([{ id: 'a', ts: 1 }, { id: 'b', ts: 2 }]);
        M.setAccessToken('t'); fetchCalls.length = 0; M.keepaliveFlush();
        const c = fetchCalls.find(x => /store_key=eq.mc_workout_log_v1/.test(x.url));
        ok('CAS: the goodbye upload is conditional too', !!c && c.init.method === 'PATCH' && c.init.keepalive === true && c.url.indexOf('updated_at=eq.2026-11-02T18%3A00%3A00%2B00%3A00') > 0);
    }
    {   // A choice changed on another phone reaches a page opened fresh, and this
        // phone's own unsent choice still wins. The base used to live in memory only.
        const K = 'mc_program_style_v1', L = 'mc_program_level_v1', B = 'mc_sync_base_v1';
        const run = async (mine, base, theirs, more) => {
            const r = loadModule(new Set(), {}, [], [{ store_key: K, data: theirs, updated_at: 'T1' }],
                { preStore: Object.assign({ mc_sync_owner_v1: 'u1', [K]: JSON.stringify(mine) }, base ? { [B]: JSON.stringify({ [K]: JSON.stringify(base) }) } : {}, more) });
            await flush();
            return { got: JSON.parse(r.store[K] || 'null'), sent: r.upserted.indexOf(K) >= 0, base: JSON.parse(r.store[B] || '{}')[K], r };
        };
        let x = await run({ mc: 'tempo' }, { mc: 'tempo' }, { mc: 'written' });
        ok('BASE: the other phone\'s change is taken', x.got.mc === 'written' && !x.sent);
        ok('BASE: and becomes what both agree on', x.base === '{"mc":"written"}');
        x = await run({ mc: 'low' }, { mc: 'tempo' }, { mc: 'tempo' });
        ok('BASE: this phone\'s unsent change is kept and sent', x.got.mc === 'low' && x.sent && x.base === '{"mc":"low"}');
        x = await run({ mc: 'low', ss: 'tempo' }, { mc: 'tempo', ss: 'tempo' }, { mc: 'tempo', ss: 'pyramid' });
        ok('BASE: a change on each phone, both kept', x.got.mc === 'low' && x.got.ss === 'pyramid');
        x = await run({ mc: 'tempo' }, null, { mc: 'written' });
        ok('BASE: with nothing agreed yet, this phone keeps its own, as before', x.got.mc === 'tempo');
        x = await run({ mc: 'tempo' }, { mc: 'tempo' }, { mc: 'written' }, { mc_sync_owner_v1: 'someone-else' });
        ok('BASE: another account\'s agreement is never used', x.got.mc === 'tempo');
        const f = loadModule(new Set(), {}, [], [{ store_key: 'mc_ex_favs', data: ['Row', 'Press'], updated_at: 'T1' }],
            { preStore: { mc_sync_owner_v1: 'u1', [B]: JSON.stringify({ mc_ex_favs: '["Row","Press"]' }) } });
        await flush();
        ok('BASE: a store cleared from this phone comes back from the cloud', JSON.parse(f.store.mc_ex_favs || '[]').length === 2);
        ok('BASE: other stores are not copied', (await run({ mc: 'low' }, null, { mc: 'low' }, { mc_body_v1: '[]' })).r.store[B].indexOf('mc_body_v1') < 0);
    }
    {   // jsonb hands keys back in its own order: the same data is not news.
        const log = [];
        const { M, upserted } = loadModule(new Set(), {}, log,
            [{ store_key: 'mc_body_v1', data: [{ id: 'a', ts: 1, w: 180 }], updated_at: 'T1' }],
            { preStore: { mc_sync_owner_v1: 'u1', mc_body_v1: '[{"w":180,"ts":1,"id":"a"}]' } });
        await flush();
        ok('ORDER: a reordered copy is neither uploaded nor reloaded for', log.indexOf('reload') < 0 && upserted.indexOf('mc_body_v1') < 0);
    }

    console.log(fail ? `\ntest-mc-sync-runtime: ${fail} FAILED of ${pass + fail}` : `test-mc-sync-runtime: all ${pass} assertions passed`);
    process.exit(fail ? 1 : 0);
})();
