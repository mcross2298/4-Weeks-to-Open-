"""judge_lic.py <programs.json> <lic.jsonl>: every lift of every licensed list, with its own sets, must be on the opened day.
A grouped entry (A x B, 'sA / sB') is checked part by part, because the app draws one card per part."""
import json,re,collections,sys
P=json.load(open(sys.argv[1]));R=[json.loads(l) for l in open(sys.argv[2])]
nz=lambda s:re.sub(r'[^a-z0-9]','',str(s).lower())
by=collections.defaultdict(list)
for r in R:by[r['page']].append(r)
n=ok=lifts=0;bad=[]
for w in P['licensed']:
    parts=[]
    for s in w['sections']:
        for l in s['lifts']:
            N=re.split(r'\s×\s',l['name']);S=re.split(r'\s/\s',str(l.get('sets')or''))
            for i,x in enumerate(N):parts.append((x,S[i] if len(S)==len(N) else S[0] if len(S)==1 else '?'))
    if not parts:continue
    n+=1;lifts+=len(parts);best=None
    for r in by[w['page']]:
        cards=[nz(x['text']) for x in r.get('cards')or[]]
        miss=[p for p in parts if not any(nz(p[0]) in t and (p[1]=='?' or nz(p[1]) in t) for t in cards)]
        if best is None or len(miss)<len(best[0]):best=(miss,r.get('path'))
    if best and not best[0]:ok+=1
    else:bad.append((w['page'],w['name'],len(parts),best))
print('lists',n,'complete',ok,'lift parts',lifts,'missing',sum(len(b[3][0]) if b[3] else b[2] for b in bad))
for b in bad:print(' ',str(b)[:330])
