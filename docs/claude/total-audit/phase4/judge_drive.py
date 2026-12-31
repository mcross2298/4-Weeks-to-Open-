#!/usr/bin/env python3
"""judge_drive.py <programs.json> <drive.jsonl>: what was tapped in, against the program data, the saved workout, History and the workout page."""
import json,re,sys,collections
P=json.load(open(sys.argv[1]));C=P['contents'];R=[json.loads(l) for l in open(sys.argv[2])];n=collections.Counter();bad=collections.defaultdict(list)
nz=lambda s:re.sub(r'\s+','',(s or '')).lower()
def tot(r):
    """reps typed over several little boxes (a cluster) are saved as one figure"""
    return [x for x in r.split('+')]
for r in R:
    n['workouts']+=1;k=r['key'];B=lambda a,*x:bad[a].append((k,)+x)
    if r['errs']:B('page error',r['errs'][:2])
    if r.get('stop') and 'has been closed' in r['stop']:n['rerun needed']+=1;continue
    if r.get('stop'):B('stopped',r['stop']);continue
    n['taps that needed a second try']+=sum(1 for x in r['lifts'] if not x[4]);r['lifts']=[x for x in r['lifts'] if x[4]]
    want=[l['name'] for g in C[r['content']] for l in g['lifts']]
    got=list(dict.fromkeys(x[0] for x in r['lifts']))
    if sorted(map(nz,set(want)))!=sorted(map(nz,got)):B('lifts trained',sorted(set(want)-set(got)),sorted(set(got)-set(want)))
    n['sets']+=len(r['lifts'])
    if any(not x[4] for x in r['lifts']):B('a set would not tick',[x for x in r['lifts'] if not x[4]][:2])
    if len(r['log'])!=1:B('workouts saved',len(r['log']));continue
    L=r['log'][0];typed=collections.Counter((nz(x[0]),str(x[2]).replace('.0','')) for x in r['lifts']);saved=collections.Counter((nz(s[0]),str(s[1] if s[1] is not None else '')) for s in L['sets'])
    if typed!=saved:B('saved sets differ from typed',list((typed-saved).items())[:3],list((saved-typed).items())[:3])
    tr=collections.defaultdict(list);sr=collections.defaultdict(list)
    for x in r['lifts']:tr[nz(x[0])].append(x[3])
    for s in L['sets']:sr[nz(s[0])].append(str(s[2]))
    timed={nz(l['name']) for g in C[r['content']] for l in g['lifts'] if re.search(r'\d\s*(sec|min|s\b)',str(l.get('sets',''))+' '+str(l.get('reps','')))}
    for a in tr:
        if a in timed and not any(sr[a]):n['timed lifts (saved as seconds)']+=1;continue
        if tr[a]!=sr[a] and sorted(tr[a])!=sorted(sr[a]):B('reps differ',a,tr[a],sr[a])
    if str(len(r['lifts']))!=str(r['doneSets']) or f"{len(r['lifts'])} sets" not in r['sheet']:B('sheet or recap count',len(r['lifts']),r['sheet'][130:200],r['doneSets'])
    if f"{len(r['lifts'])} sets" not in (r['history'] or ''):B('history count',len(r['lifts']),r['history'])
    if sum(1 for _ in re.finditer(r'\bSET\b|DROP|AMRAP SET',r['detail']))<len(r['lifts']):n['detail: fewer SET labels']+=1
    miss=[a for a in got if nz(a) not in nz(r['detail'])]
    if miss:B('lift missing on the workout page',miss[:3])
    if r['reopen'][1]:B('reopened page still shows ticks',r['reopen'])
    if r['reopen'][2]:B('resume banner after finish',r['reopen'])
    if r.get('asked'):B('asked the athlete something',r['asked'][:1])
print(dict(n))
for a,v in sorted(bad.items(),key=lambda x:-len(x[1])):
    print(f'\n## {a}: {len(v)}',dict(collections.Counter("|".join(x[0].split("|")[:2]) for x in v).most_common(6)))
    for x in v[:4]:print('  ',x[0],str(x[1:])[:420])
