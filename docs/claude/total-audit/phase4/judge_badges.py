"""judge_badges.py <badges.json>: readable (WCAG AA), one colour per badge, key matches cards, set-type colours follow the owner's rule, and which different badges share a colour"""
import json,sys,collections,colorsys
R=json.load(open(sys.argv[1]));low=collections.defaultdict(list);col=collections.defaultdict(lambda:collections.defaultdict(set));key=collections.defaultdict(dict);n=0
hue=lambda c:round(colorsys.rgb_to_hls(*[int(x)/255 for x in c.split(',')])[0]*360)
import re
for r in R:
    for t,c,f,b,ra,sz,g in r['b']:
        n+=1;m=re.search(r'(tb|lb)-[a-z0-9]+',c);k=m.group(0) if m else c.split(' ')[0]+':'+re.sub(r'\d+','#',re.sub(r'[·—–-].*','',t)).strip()[:22]
        if r['key'].startswith('KEY'):key[r['look']].setdefault((r['key'][4:],t),(f,ra,k));
        else:col[k][r['look']].add(f)
        if ra<4.5 and not g:low[(k,r['look'])].append((ra,t,r['key'],f,b))
print(n,'labels measured on',len(R),'screens')
print('\nunder 4.5:1');[print('  ',k,len(v),min(v)[:3],min(v)[3:]) for k,v in sorted(low.items(),key=lambda x:min(x[1]))]
print('\ncolour per badge (dark / light), hue')
for k in sorted(col):print('  ',k,{l:[f'{c} h{hue(c)}' for c in v] for l,v in col[k].items() if l in('dark/','light/')})
print('\nkey rows');[print('  ',l,k,v) for l in('dark/','light/') for k,v in key[l].items()]
