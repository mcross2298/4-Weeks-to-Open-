'use strict';
/* fake-cloud.js — a stand-in Supabase for browser gates, answered at the
   NETWORK level, so the app runs its real mc-supabase.js, mc-sync.js and the
   vendored supabase-js. It keeps user_sync, workout_logs and user_programs in memory with the
   live tables' keys (supabase/phase12-launch-hardening.sql), and several
   devices can share one cloud. Every other table reads as empty and every
   function call is swallowed: nothing leaves the machine.

     const cloud = new FakeCloud();
     const phone = await cloud.device(browser, { base, at: '2026-11-02T18:00:00-05:00' });
     await phone.at('2026-11-03T18:00:00-05:00');   // the next page load is on this day
     phone.signal = false;                          // Wi-Fi that goes nowhere
     cloud.rows, cloud.sync                         // what the cloud holds            */
// The app's scripts are served with this name in place of the live project's. A
// .localhost name never leaves the machine, even for a request the browser sends
// after the page has gone, which no route handler sees.
const LIVE = /[a-z0-9]{20}\.supabase\.co\b/g;
const HOST = 'fakecloud.supabase.co.localhost';
const USER = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'athlete@example.test' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };

// jsonb keeps no key order: shortest first, then alphabetical.
const jsonb = (v) => Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => [k, jsonb(v[k])])) : v;

class FakeCloud {
  constructor() { this.sync = {}; this.rows = []; this.calls = []; this.n = 0; this.scripts = {}; }

  // Every store as a device would read it back: the set log's per-page rows joined.
  store(key) {
    if (key !== 'mc_setlog_v1') return this.sync[key] ? this.sync[key].data : null;
    const out = {};
    Object.keys(this.sync).filter((k) => k.startsWith(key + '|')).forEach((k) => Object.assign(out, this.sync[k].data));
    return out;
  }

  answer(req, now) {
    const u = new URL(req.url()), m = req.method(), q = u.searchParams;
    const send = (status, body) => ({ status, headers: Object.assign({ 'content-type': 'application/json' }, CORS), body: body === undefined ? '' : JSON.stringify(body) });
    if (m === 'OPTIONS') return send(200, {});
    if (u.pathname.startsWith('/auth/v1/user')) return send(200, USER);
    if (u.pathname.startsWith('/auth/')) return send(200, {});
    const table = u.pathname.split('/').pop();
    let body = null;
    try { body = JSON.parse(req.postData() || 'null'); } catch (e) {}
    const list = body == null ? [] : Array.isArray(body) ? body : [body];
    this.calls.push({ m, table, n: list.length });
    if (table === 'user_sync') {
      const put = (r) => { this.sync[r.store_key] = Object.assign({}, this.sync[r.store_key], r, { data: jsonb(r.data), updated_at: r.updated_at.replace('Z', '+00:00') }); return { store_key: r.store_key }; };
      const eq = (k) => (q.get(k) || '').replace(/^eq\./, '');
      if (m === 'POST') {
        const once = /ignore-duplicates/.test(req.headers().prefer || '');
        return send(201, list.filter((r) => !once || !this.sync[r.store_key]).map(put));
      }
      if (m === 'PATCH') {
        const row = this.sync[eq('store_key')];
        const hit = row && (!q.get('updated_at') || Date.parse(row.updated_at) === Date.parse(eq('updated_at')));
        return send(200, hit ? [put(Object.assign({}, row, body))] : []);
      }
      return send(200, Object.values(this.sync).map((r) => ({ store_key: r.store_key, data: r.data, updated_at: r.updated_at })));
    }
    if (table === 'workout_logs') {
      const hit = (r) => [...q].every(([k, v]) => {
        const op = /^(eq|gte)\.(.*)$/.exec(v);
        if (!op || k === 'select') return true;
        return op[1] === 'eq' ? String(r[k]) === op[2] : Date.parse(r[k]) >= Date.parse(op[2]);
      });
      if (m === 'POST') {
        list.forEach((r) => {
          const same = this.rows.find((x) => ['user_id', 'session_id', 'exercise', 'set_number'].every((k) => String(x[k]) === String(r[k])));
          if (same) Object.assign(same, r);
          else this.rows.push(Object.assign({ id: ++this.n, logged_at: new Date(now).toISOString() }, r));
        });
        return send(201);
      }
      if (m === 'DELETE') { this.rows = this.rows.filter((r) => !hit(r)); return send(204); }
      let out = this.rows.filter(hit);
      const ord = /^(\w+)\.(asc|desc)/.exec(q.get('order') || '');
      if (ord) out = out.slice().sort((a, b) => (a[ord[1]] > b[ord[1]] ? 1 : a[ord[1]] < b[ord[1]] ? -1 : 0) * (ord[2] === 'desc' ? -1 : 1));
      if (q.get('limit')) out = out.slice(0, +q.get('limit'));
      return send(200, out);
    }
    if (table === 'user_programs') {
      if (m === 'POST') { this.program = list[0]; return send(201); }
      return send(200, this.program ? [this.program] : []);
    }
    return send(200, []);
  }

  async device(browser, o) {
    const cloud = this;
    const ctx = await browser.newContext({ hasTouch: !!o.touch, viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/New_York', locale: 'en-US' });
    const dev = { ctx, signal: true, now: Date.parse(o.at), since: Date.now(), errors: [] };
    const base = new URL(o.base);
    await ctx.route((u) => u.host === base.host && u.pathname.endsWith('.js'), async (route) => {
      const url = route.request().url().split('?')[0];
      // One at a time: python's http.server drops a burst of connections.
      if (!this.scripts[url]) this.scripts[url] = this.last = (this.last || Promise.resolve()).then(() => fetch(url)).then(async (r) => ({ status: r.status, body: (await r.text()).replace(LIVE, HOST) }));
      const r = await this.scripts[url];
      return route.fulfill({ status: r.status, contentType: 'text/javascript', body: r.body }).catch(() => {});
    });
    // route() does not see sockets; an unanswered one goes nowhere either.
    await ctx.routeWebSocket(/./, () => {});
    await ctx.route((u) => !o.base.includes(u.host), (route) => {
      if (new URL(route.request().url()).host !== HOST || !dev.signal) return route.abort('internetdisconnected').catch(() => {});
      return route.fulfill(cloud.answer(route.request(), dev.now + Date.now() - dev.since)).catch(() => {});
    });
    await ctx.addInitScript((d) => {
      if (!/^http/.test(location.protocol)) return;
      // The device's clock: at() stores where it stood and when, so time runs
      // on from there through every reload.
      const Real = Date;
      if (!localStorage.getItem('__clock')) localStorage.setItem('__clock', JSON.stringify([d.now, Real.now()]));
      const c = JSON.parse(localStorage.getItem('__clock'));
      const now = () => c[0] + Real.now() - c[1];
      window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };
      sessionStorage.setItem('mc_launched', '1');
      const seed = Object.assign({ mc_onboarded: '1', mc_tour_done_v1: '1' }, d.seed);
      if (d.signedIn) seed['sb-' + d.ref + '-auth-token'] = JSON.stringify({ access_token: 'fake', refresh_token: 'fake', token_type: 'bearer', expires_in: 1e9, expires_at: 4e9, user: d.user });
      if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); Object.keys(seed).forEach((k) => localStorage.setItem(k, seed[k])); }
    }, { now: dev.now, seed: o.seed || {}, signedIn: o.signedIn !== false, user: USER, ref: HOST.split('.')[0] });
    ctx.on('page', (p) => { p.on('pageerror', (e) => dev.errors.push(p.url().split('/').pop() + ': ' + e.message)); });

    dev.page = await ctx.newPage();
    dev.page.setDefaultTimeout(10000);
    dev.open = async (path, wait) => {
      // The live site can refuse files at first, and the mirror asks again (site-mirror.js).
      await dev.page.goto(o.base + '/' + path, { waitUntil: 'load', timeout: 90000 });
      await dev.page.waitForTimeout(wait || 1200);
      return dev.page;
    };
    // Leaving first lets the page write what it writes on the way out, at the old time.
    dev.at = async (iso) => {
      await dev.page.goto(o.base + '/manifest.json');
      dev.now = Date.parse(iso); dev.since = Date.now();
      await dev.page.evaluate((c) => localStorage.setItem('__clock', c), JSON.stringify([dev.now, dev.since]));
    };
    dev.get = (key) => dev.page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
    // A dead app: the page goes, and the next one starts cold.
    dev.kill = async () => {
      const cdp = await ctx.newCDPSession(dev.page);
      const gone = dev.page.waitForEvent('crash').catch(() => {});
      cdp.send('Page.crash').catch(() => {});
      await gone;
      await dev.page.close().catch(() => {});
      dev.page = await ctx.newPage();
      dev.page.setDefaultTimeout(10000);
    };
    return dev;
  }
}
module.exports = { FakeCloud, USER };
