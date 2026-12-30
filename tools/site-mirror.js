'use strict';
/* site-mirror.js: a local copy of a site for tests that open it hundreds of times. Each file
   is fetched once and the browser may keep it. GitHub Pages answers 429 to a client that
   loads a thousand pages, and without a cache every page reads every script again. A page's
   scripts are fetched as soon as the page is, six at a time: fake-cloud.js asks for them one
   by one, so each file refused once would hold up all the ones after it.

     const m = await open('https://…/4-Weeks-to-Open-', (problem) => …);   m.url, m.close()  */
async function open(base, onError) {
  const site = new URL(base), files = new Map();
  let busy = 0; const line = [];
  const turn = () => (busy < 6 ? (busy++, Promise.resolve()) : new Promise((f) => line.push(f)));
  const next = () => { const f = line.shift(); if (f) f(); else busy--; };
  const file = (u) => {
    if (!files.has(u)) files.set(u, (async () => {
      for (let i = 0; ; i++) {
        await turn();
        const r = await fetch(u).then(async (x) => ({ status: x.status, type: x.headers.get('content-type') || '', body: Buffer.from(await x.arrayBuffer()) })).catch(() => ({ status: 0 }));
        next();
        if (r.status === 200) {
          if (/html/.test(r.type)) for (const m of r.body.toString().matchAll(/<script[^>]+src="([^":?]+\.js)/g)) file(new URL(m[1], u).href).catch(() => {});
          return r;
        }
        if (r.status === 404) return { status: 404, type: '', body: '' };
        if (i >= 20) throw new Error(u + ' answered ' + r.status);
        await new Promise((f) => setTimeout(f, Math.min(15000, 1000 * 2 ** i)));
      }
    })());
    return files.get(u);
  };
  const server = require('http').createServer((q, r) => {
    const u = site.origin + q.url.split('?')[0];
    file(u).then((f) => {
      if (f.status !== 200 && /\.(js|html|css)$/.test(u)) onError(u + ' is missing');
      r.writeHead(f.status, { 'content-type': f.type, 'cache-control': 'max-age=3600' }); r.end(f.body);
    }, (e) => { onError(e.message); r.writeHead(502); r.end(); });
  });
  await new Promise((f) => server.listen(0, '127.0.0.1', f));
  return { url: 'http://127.0.0.1:' + server.address().port + site.pathname.replace(/\/$/, ''), close: () => { server.close(); server.closeAllConnections(); } };
}
module.exports = { open };
