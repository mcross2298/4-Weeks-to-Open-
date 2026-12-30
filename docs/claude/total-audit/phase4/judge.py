#!/usr/bin/env python3
"""judge.py <programs.json> <crawl.jsonl>: does each card on screen say what the program data says?
Order, name, sets, reps in every set row, rest, note, badge and grouping. Prints counts and examples per kind of mismatch."""
import json,re,sys,collections
P=json.load(open(sys.argv[1]));C=P['contents'];LAB=P['badgeLabels']['card'];show=int(sys.argv[3]) if len(sys.argv)>3 else 4
want_n=len(P['versions']);seen={};
for l in open(sys.argv[2]):
    r=json.loads(l);seen[r['key']]=r
nz=lambda s:re.sub(r'[\s📝]+','',(s or '').replace('×','x').replace('–','-').lower())
def secs(t):
    t=t or '';m=re.search(r'([\d.]+)(?:\s*[-–]\s*[\d.]+)?\s*min',t)
    if m:return int(float(m[1])*60)
    m=re.search(r'(\d+)(?:\s*[-–]\s*\d+)?\s*s',t);return int(m[1]) if m else None
def reps(s):
    """working reps for each set row, or None when the prescription is not plain counts"""
    s=s.replace('×','x').strip();s=re.sub(r'\s*@\s*[\d-]+$','',s)
    m=re.fullmatch(r'(\d+)\s*x\s*(\d+)',s)
    if m:return [m[2]]*int(m[1])
    if re.fullmatch(r'\d+(\s*,\s*\d+)+',s):return re.split(r'\s*,\s*',s)
bad=collections.defaultdict(list);n=collections.Counter()
def B(k,key,*a):bad[k].append((key,)+a)
DL={p['id']:(p['schedule'] or {}).get('deloadWeeks') or [] for p in P['programs']}
def group_ok(key,g,i,c):
    # CLAUDE.md, Modality Matrix week 5: lift 3 stands alone, 4 and 5 pair as a superset
    if key.startswith('mm|') and key.endswith('|5') and g['kind']=='tri-set':return c['group'] is None if i==0 else bool(c['group']) and 'uperset' in c['group'][1]
    # Built to Last calls one of its supersets a short-rest block (btl-data.js, built-to-last-roadmap.md)
    if key.startswith('btl|') and c['group'] and 'Short-rest block' in c['group'][1]:return len(g['lifts'])==2
for key,r in seen.items():
    n['workouts']+=1
    if r['errs']:B('page error',key,r['errs'][:2])
    if r['cards'] is None:continue
    if r['over'] and r['over']>0:B('sideways scroll',key,r['over'])
    flat=[(g,i,l) for g in C[r['content']] for i,l in enumerate(g['lifts'])];S=r['cards']
    if len(flat)!=len(S):B('number of lifts',key,len(flat),len(S),[c['name'] for c in S][:12]);continue
    for (g,i,l),c in zip(flat,S):
        n['cards']+=1;t=l['name']
        if nz(l['name'])!=nz(c['name']):B('name/order',key,l['name'],c['name'])
        tm=re.search(r'\s*@\s*([\d-]+)$',l['sets'])
        if tm and key.startswith(('ks|','hv|')):
            if nz(l['sets'][:tm.start()])!=nz(c['sets']) or tm[1] not in c['tempo']:B('sets text',key,t,l['sets'],c['sets'],c['tempo'])
        elif nz(l['sets'])!=nz(c['sets']):B('sets text',key,t,l['sets'],c['sets'])
        w=reps(l['sets']);pr,wk=key.split('|')[0],int(key.split('|')[-1])
        if pr=='mm':wk+=5*(int(key.split('|')[3][1])-1)   # Modality Matrix numbers weeks 1-15 across three phases
        if w and wk in DL.get(pr,[]) and len(c['rows'])!=len(w):
            n['easy-week cards']+=1;w=w[:max(1,len(w)*2//3)]   # R6: an easy week keeps two thirds of the sets
        if w:
            n['rows checked']+=1;got=[x.split(':')[1] for x in c['rows']]
            if got!=w:B('set rows',key,t,l['sets'],c['rows'])
        else:n['rows not plain']+=1
        if nz(l['note']) not in nz(c['note']+c['tempo']):B('note missing',key,t,l['note'],c['note'],c['tempo'])
        elif nz(l['note'])!=nz(c['note']):n['note has extra text']+=1
        wb=sorted(b for b in l['badges'] if b);gb=sorted(b[1] for b in c['badges'])
        if wb!=gb:B('badges differ',key,t,wb,gb)
        for x in c['badges']:
            if not x[3]:B('badge hidden with card open',key,t,x[0])
        if group_ok(key,g,i,c):n['documented grouping exceptions']+=1
        elif (len(g['lifts'])>1)!=bool(c['group']):B('grouping',key,t,g['kind'],c['group'])
        elif c['group']:
            tri='tri' in g['kind'].lower() or 'tri' in c['group'][3]
            k='circuit' if g['kind']=='circuit' else 'giant' if len(g['lifts'])>3 else 'tri' if len(g['lifts'])==3 else 'super'
            if k not in c['group'][1].lower().replace('-',''):B('group label',key,t,g['kind'],len(g['lifts']),c['group'][1])
        ws=secs(g['rest']);gs=[x[0] for x in c['rest']]
        if ws and gs!=[ws]:B('rest',key,t,g['rest'],c['rest'])
print(dict(n),'of',want_n)
for k,v in sorted(bad.items(),key=lambda x:-len(x[1])):
    print(f'\n## {k}: {len(v)} cards, {len({x[0] for x in v})} workouts',dict(collections.Counter("|".join(x[0].split("|")[:2]) for x in v).most_common(8)))
    seen_=set()
    for x in v:
        s=str(x[1:])
        if s in seen_:continue
        seen_.add(s);print('  ',x[0],s[:330])
        if len(seen_)>=show:break
