#!/usr/bin/env python3
"""Run every gate verify.yml runs, once, against a clean copy of a commit.

    python3 docs/claude/total-audit/run_gates.py <work dir> [static|browser]

Needs, in <work dir>:
  clean/  a clone at the commit under test, served on http://localhost:8090
  min/    the same tree through tools/minify-deploy.js, served on http://localhost:8091
  deps/   npm install --prefix deps pixelmatch@8.0.0 pngjs@7.0.0 @electric-sql/pglite@0.2.17 terser@5.36.0
Playwright must resolve through NODE_PATH. Results go to <work dir>/static-results.json and
browser-results.json, full output to <work dir>/logs/. Two browser gates run at a time; the
performance gates run last, alone. Never passes --update."""
import json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
import yaml

W = os.path.abspath(sys.argv[1]); what = sys.argv[2] if len(sys.argv) > 2 else 'all'
TREE = W + '/clean'; os.makedirs(W + '/logs', exist_ok=True)
ENV = dict(os.environ, NODE_PATH=os.pathsep.join(filter(None, [os.environ.get('NODE_PATH'), W + '/deps/node_modules'])))
ENV.pop('SUPABASE_DB_URL', None)

def static_gates():
    out = []
    for s in yaml.safe_load(open(TREE + '/.github/workflows/verify.yml'))['jobs']['checks']['steps']:
        run = s.get('run')
        if not run: continue
        lines = [l for l in run.strip().split('\n') if l.strip() and not l.strip().startswith('#')]
        plain = all(re.match(r'\s*(NODE_PATH=\S+ )?(node|python3) \S+', l) and not l.rstrip().endswith('\\') for l in lines)
        for c in ([c.strip() for l in lines for c in l.split('&&')] if plain else [run]):
            blocked = 'SUPABASE_DB_URL' in c or 'cookbook-mirror' in c
            if 'npm install' in c: c = 'node tools/test-ops-signals.js'
            out.append(('static', s['name'], ['bash', '-eo', 'pipefail', '-c', re.sub(r'NODE_PATH=\S+ ', '', c)], blocked))
    return out

def browser_gates():
    src = open(TREE + '/tools/ci-browser-gates.sh').read()
    src = re.sub(r'gate\(\) \{.*?\n\}\n', lambda m: 'gate() { local l="$1"; shift; printf "%s\\t%s\\n" "$l" "$*"; }\n', src, count=1, flags=re.S)
    out = []
    for shard in subprocess.run(['bash', '-c', src, 'x', '--list'], capture_output=True, text=True).stdout.split():
        url = 'http://localhost:%d' % (8091 if shard.startswith('min-') else 8090)
        for l in subprocess.run(['bash', '-c', src, 'x', shard, url], capture_output=True, text=True).stdout.splitlines():
            label, args = l.split('\t'); out.append((shard, label, ['node'] + args.split(' '), False))
    return out

def run_all(kind, gates, workers):
    res = {}
    def one(a):
        i, (group, label, cmd, blocked) = a
        r = dict(group=group, gate=label, cmd=cmd[-1] if kind == 'static' else ' '.join(cmd))
        if blocked: r['status'] = 'BLOCKED'
        else:
            t = time.time()
            try: p = subprocess.run(cmd, cwd=TREE, env=ENV, capture_output=True, text=True, timeout=1800); rc, o = p.returncode, p.stdout + p.stderr
            except subprocess.TimeoutExpired: rc, o = 124, 'timed out after 30 minutes'
            open(f'{W}/logs/{kind}-{i:03}.log', 'w').write(o)
            r.update(status='PASS' if rc == 0 else 'FAIL', exit=rc, secs=round(time.time() - t, 1), tail=([x for x in o.split('\n') if x.strip()] or [''])[-1][:300])
        res[i] = r; print(kind, i, r['status'], r.get('secs', ''), label, flush=True)
    todo = list(enumerate(gates)); alone = [a for a in todo if a[1][1].startswith('measure-session')]
    with ThreadPoolExecutor(workers) as ex: list(ex.map(one, [a for a in todo if a not in alone]))
    for a in alone: one(a)
    json.dump([res[i] for i in sorted(res)], open(f'{W}/{kind}-results.json', 'w'), indent=1)

if what in ('all', 'static'): run_all('static', static_gates(), 4)
if what in ('all', 'browser'): run_all('browser', browser_gates(), 2)
print('changed files in the copy:', subprocess.run(['git', 'status', '--porcelain'], cwd=TREE, capture_output=True, text=True).stdout or 'none')
