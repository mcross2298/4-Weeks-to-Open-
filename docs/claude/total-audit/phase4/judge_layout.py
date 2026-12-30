"""judge_layout.py <lay.jsonl>: sideways overflow, text off the edge, cut-off text, controls under 48px, controls on top of each other; at 320 light, 390 dark+light, 430 dark"""
import json,sys,collections,re
n=collections.Counter();K=collections.defaultdict(lambda:collections.defaultdict(set))
for l in open(sys.argv[1]):
    r=json.loads(l);n['versions']+=1;p=r['key'].split('|')[0]
    if r['errs']:n['errors']+=1;print('ERR',r['key'],r['errs'][:1]);continue
    for s,c in r['cards'].items():
        n['screens']+=1
        if c['over']>0:K['sideways'][s+' '+p].add(r['key'])
        for f in('off','cut','small','hit'):
            for x in c[f]:K[f][s+' '+p+' '+re.sub(r'\d+-\d+$','',re.sub(r'"[^"]*"','',x)).strip()].add(r['key']+' '+x)
print(dict(n))
for f in K:
    print('\n##',f,len(K[f]))
    for k,v in sorted(K[f].items(),key=lambda x:-len(x[1]))[:16]:print('  ',len(v),k,'| e.g.',sorted(v)[0][:170])
