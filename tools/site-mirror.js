'use strict';
/* site-mirror.js: a local copy of a site for tests that open it hundreds of times. Each file
   is fetched once and the browser may keep it. GitHub Pages answers 429 to a client that
   loads a thousand pages, and without a cache every page reads every script again.

     const m = await open('https://…/4-Weeks-to-Open-', (problem) => …);   m.url, m.close()  */
async function open(base, onError) {
  const site = new URL(base), files = new Map();
  const file = (u) => {
    if (!files.has(u)) files.set(u, (async () => {
      for (let i = 0; ; i++) {
        const r = await fetch(u).catch(() => ({ status: 0 }));
        if (r.status === 200) return { status: 200, type: r.headers.get('content-type') || '', body: Buffer.from(await r.arrayBuffer()) };
        if (r.status === 404) return { status: 404, type: '', body: '' };
        if (i >= 20) throw new Error(u + ' answered ' + r.status);
        await new Promise((f) => setTimeout(f, i ? 15000 : 1000));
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
