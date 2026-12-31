const T=process.argv[2]+'/';const fs=require('fs'),vm=require('vm');const D=864e5;
global.window=global;require(T+'mc-streak.js');const S=global.MC_STREAK;
const now=Date.now();const rec={weeks:4,perWeek:7,completed:{}};for(let d=1;d<=5;d++)rec.completed[d]={ts:now-60*D+d*D};
console.log('L24 streak before layoff ends',S.compute({rec,isRest:d=>d%7===6||d%7===0,now}));rec.completed[8]={ts:now-1000};console.log('L24 after one workout 55 days later',S.compute({rec,isRest:d=>d%7===6||d%7===0,now}));
const c={window:{},console};vm.createContext(c);vm.runInContext(fs.readFileSync(T+'conditioning-data.js','utf8')+';this.C=CONDITIONING',c);const all=c.C.subcategories.flatMap(s=>s.routines||[]);console.log('L25',all.map(r=>[r.id,r.kind,!!r.legs].join(' ')).join(' | '));
