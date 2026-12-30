// How the rep and set badges stand against R-030 to R-036: node docs/claude/total-audit/badge_rules.js
const I=JSON.parse(require('fs').readFileSync(__dirname+'/inventory.json')),SL=require('../../../mc-setlog.js');
const R={'tb-lowrep':(r,n)=>r.length&&Math.max(...r)<=8,'tb-midset':(r,n)=>n<=4,'tb-highset':(r,n)=>n>=5,'tb-highrep12':r=>r.every(x=>x>=12&&x<=15),'tb-highrep20':r=>r.every(x=>x>=20&&x<=30),'tb-pyramid':r=>new Set(r).size>1};
const by={};
for(const v of I.versions){const kind=v[1]==='original'?'original':v[2]==='written'?'revised':'styled';for(const g of I.workouts[v[7]])for(const i of g[3]){const l=I.lifts[i];for(const b of l[3]||[]){if(!R[b])continue;const main=String(l[1]).split(/ drop /)[0].replace(/ @.*/,'');const n=SL.setCount(main);const r=[];for(let j=0;j<n;j++){const x=parseInt(SL.repFor(main,j));if(x>0)r.push(x)}
const k=b+' '+kind+' '+v[0];const o=by[k]=by[k]||{all:new Set,bad:new Set,cards:0,badc:0,ex:''};const id=l[0]+'|'+l[1];o.all.add(id);o.cards++;if(!R[b](r,n)){o.bad.add(id);o.badc++;o.ex=o.ex||id}}}}
for(const k of Object.keys(by).sort()){const o=by[k];if(o.bad.size)console.log(k.padEnd(32),'cards',o.badc+'/'+o.cards,'lifts',o.bad.size+'/'+o.all.size,'eg',o.ex)}
console.log('clean:',Object.keys(by).filter(k=>!by[k].bad.size).join('; '));
