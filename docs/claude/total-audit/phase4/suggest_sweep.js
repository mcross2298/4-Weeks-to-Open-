const path=require('path'),T=path.resolve(process.argv[2]);const I=require('../inventory.json');
let log={};global.location={pathname:'/p.html'};global.localStorage={getItem:k=>k==='mc_setlog_v1'?JSON.stringify(log):null,setItem(){}};
const S=require(T+'/mc-suggest.js');
global.window={MC_LOG:require(T+'/mc-log-read.js'),MCSetlogUtil:require(T+'/mc-setlog.js')};
const c={};const add=(s,w)=>{s=String(s||'').trim();if(s){(c[s]=c[s]||{n:0,w}).n++}};
I.lifts.forEach(l=>add(l[1],l[0]));const lic=x=>{if(Array.isArray(x))x.forEach(lic);else if(x&&typeof x==='object'){if(x.sets&&typeof x.sets==='string')add(x.sets,x.name);Object.values(x).forEach(lic)}};lic(I.licensed);
// my own reading of a prescription: returns rep tops per set, or null when it is not a counted-reps scheme
function read(s){let t=s.replace(/×/g,'x').replace(/–/g,'-').replace(/@.*$/,'').replace(/\s*(,?\s*(last|then|\+|→|with|drop|w\/|·|\().*)$/i,'').trim().toLowerCase();
 const top=x=>{const m=x.trim().match(/^(\d+)(?:-(\d+))?( reps?)?$/);return m?+(m[2]||m[1]):NaN};
 let m=t.match(/^(\d+)\s*x\s*(.+)$/);let n=null,rest=t;if(m){n=+m[1];rest=m[2]}
 const parts=rest.split(/\s*[\/,]\s*/).map(top);if(parts.some(isNaN))return null;
 if(n==null)return parts.length>1?parts:null;if(parts.length===1)return Array(n).fill(parts[0]);return parts.length===n?parts:null}
const mk=(tops,d)=>({d:'2026-12-20',sets:Object.fromEntries(tops.map((r,i)=>[i+1,{w:'100',r:String(Math.max(1,r+(i===tops.length-1?d:0)))}]))});
const ask=(s,tops,d)=>{log={'p|x':[mk(tops,d)]};const g=S.suggestFor('x','Barbell Curl',s);return g?g.status+' '+g.w:'nothing'};
let ok=0,un=[],bad=[];for(const[s,{n,w}]of Object.entries(c)){const t=read(s);if(!t){un.push([n,s]);continue}
 const a=ask(s,t,0),b=t[t.length-1]>1?ask(s,t,-1):'repeat 100';if(a==='progress 105'&&b==='repeat 100')ok+=1;else bad.push([n,s,t.join(','),a,b,w])}
console.log(Object.keys(c).length,'distinct schemes;',ok,'right;',bad.length,'wrong;',un.length,'not counted-reps by my reader');
bad.sort((a,b)=>b[0]-a[0]).slice(0,40).forEach(x=>console.log('  ✗',x.join(' | ')));console.log(un.sort((a,b)=>b[0]-a[0]).slice(0,70).map(x=>x[1]+' ('+x[0]+')').join(' ; '));
