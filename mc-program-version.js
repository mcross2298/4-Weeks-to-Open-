/* mc-program-version.js: the Original / Revised switch for one program
   (mike-cross-revision-roadmap.md, strength-supersets-revision-roadmap.md).
   --------------------------------------------------------------------------
   Revised, the default, is a program with its owner-approved updates laid over
   it. Original is the authored program with its errors fixed. Which cards
   change is the program page's own business; this module only holds the choice.

     MC_PROGRAM_VERSION.isRevised('ss')
     MC_PROGRAM_VERSION.mount(el, { prog, revised, original })   // the two notes

   Store: mc_program_version_v1 = { progId: 'original' | 'revised' }. */
(function () {
  'use strict';
  var KEY = 'mc_program_version_v1';

  function read() {
    try { var v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
    catch (e) { return {}; }
  }
  function isRevised(prog) { return read()[prog] !== 'original'; }

  var CSS =
    '.ver-card{padding:18px 20px;background:var(--surface,var(--card-bg));border:1px solid var(--border,var(--border-dim));border-radius:12px;}' +
    '.ver-title{margin:0;font-size:15px;font-weight:700;color:var(--text);}' +
    '.ver-seg{display:flex;gap:8px;margin:12px 0;}' +
    '.ver-opt{flex:1;min-height:48px;border-radius:10px;border:1px solid var(--muted);background:transparent;color:var(--text);font:inherit;font-size:15px;font-weight:500;cursor:pointer;}' +
    '.ver-opt[aria-checked="true"]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);background:rgba(var(--accent-rgb),0.1);font-weight:700;}' +
    '.ver-opt:focus-visible{outline:2px solid var(--accent);outline-offset:2px;}' +
    '.ver-note{margin:0;font-size:13px;line-height:1.5;color:var(--muted);}';

  function mount(el, cfg) {
    if (!el || !cfg || !cfg.prog) return;
    if (!document.getElementById('mcVerCss')) {
      var st = document.createElement('style'); st.id = 'mcVerCss'; st.textContent = CSS; document.head.appendChild(st);
    }
    el.innerHTML = '<section class="ver-card" aria-labelledby="verTitle"><h2 class="ver-title" id="verTitle">Program version</h2>' +
      '<div class="ver-seg" role="radiogroup" aria-labelledby="verTitle">' +
      '<button type="button" class="ver-opt" role="radio" data-ver="revised">Revised</button>' +
      '<button type="button" class="ver-opt" role="radio" data-ver="original">Original</button></div>' +
      '<p class="ver-note" role="status" aria-live="polite"></p></section>';
    var opts = [].slice.call(el.querySelectorAll('.ver-opt')), note = el.querySelector('.ver-note');
    function paint() {
      var cur = isRevised(cfg.prog) ? 'revised' : 'original';
      opts.forEach(function (b) {
        var on = b.dataset.ver === cur;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      });
      note.textContent = cfg[cur] + ' Your logged sets stay either way.';
    }
    function pick(b) {
      var v = read(); v[cfg.prog] = b.dataset.ver;
      window.MC_LOG.writeStore(KEY, JSON.stringify(v));
      paint();
    }
    opts.forEach(function (b, i) {
      b.addEventListener('click', function () { pick(b); });
      b.addEventListener('keydown', function (e) {
        if (!/^Arrow/.test(e.key)) return;
        e.preventDefault();
        var o = opts[1 - i]; pick(o); o.focus();
      });
    });
    paint();
  }

  window.MC_PROGRAM_VERSION = { isRevised: isRevised, mount: mount };
})();
