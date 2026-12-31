"""judge_menu.py <menu.jsonl>: each row must change only the lift it was opened on, survive a reload, and leave nothing behind when undone"""
import json,collections,sys
R=[json.loads(l) for l in open(sys.argv[1])];c=collections.Counter()
for r in R:
    st='stop' if r.get('stop') else 'skip: '+r['skip'] if r.get('skip') else 'ran';c[st]+=1;e=[];i=r.get('i');w=r['row']
    if st=='ran':
        if w in('replace','notes','tempo','int-drop','int-cluster'):
            for k in('now','reload'):
                if [x[0] for x in r[k]]!=[i]:e.append(k+' '+json.dumps(r[k],ensure_ascii=False)[:200])
            for k in('undo','undoReload'):
                if r.get(k):e.append(k+' '+json.dumps(r[k],ensure_ascii=False)[:200])
        if w=='int-ss':
            for k,b in(('nothing paired',not r['now']),('undo left '+json.dumps(r['undo'],ensure_ascii=False)[:200],r['undo']),('undo+reload '+json.dumps(r['undoReload'],ensure_ascii=False)[:160],r['undoReload']),('reload differs',r['now']!=r['reload'])):
                if b:e.append(k)
        if w=='reorder':
            if not r['same'] or r['order']==r['was']:e.append('did not move')
            if r['order']!=r['orderReload']:e.append('ORDER CHANGED BY RELOAD')
        if w=='rows' and (not r['closed'] or r['rows'][0]!=r['lift']):e.append('title '+r['rows'][0])
        if w=='trends' and (not r['sheet'] or r['now'] or r['lift'] not in r['sheet']):e.append('trends '+str(r['sheet'])[:80])
    if r.get('errs'):e.append(str(r['errs']))
    if st=='stop' or e:print(r['page'],'|',r['kind'],'|',w,'|',r.get('lift'),i,r.get('stop','')[:260],'; '.join(e)[:420])
print(len(R),dict(c))
