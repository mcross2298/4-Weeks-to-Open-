// Hand-worked answers. Each expected value is written out by hand from the rule or formula named beside it, never read from the app.
const path=require('path'),T=path.resolve(process.argv[2]);const req=f=>{delete require.cache[path.join(T,f)];return require(path.join(T,f))};
let log={},body=[],wl=[];global.location={pathname:'/p.html'};
global.localStorage={getItem:k=>k==='mc_setlog_v1'?JSON.stringify(log):k==='mc_body_v1'?JSON.stringify(body):k==='mc_workout_log_v1'?JSON.stringify(wl):null,setItem(){}};
const L=req('mc-log-read.js');const S=req('mc-suggest.js'),X=req('mc-maxout.js'),N=req('mc-strain.js'),K=req('mc-streak.js');
global.window={MC_LOG:L,EXERCISES:null};
let n=0,bad=0;const eq=(g,name,got,want)=>{n++;const a=JSON.stringify(got),b=JSON.stringify(want);if(a!==b){bad++;console.log('  ✗',g,'|',name,'| got',a,'want',b)}};
const sess=(...r)=>({d:'2026-12-20',sets:Object.fromEntries(r.map((x,i)=>[i+1,{w:x[0]===''?'':String(x[0]),r:x[1]===''?'':String(x[1]),...(x[2]?{rpe:x[2]}:{})}]))});
const sug=(name,scheme,...ss)=>{log={'p|x':ss};const s=S.suggestFor('x',name,scheme);return s&&[s.w,s.status]};
const five=[1,2,3,4,5];
// --- suggested weight: rule in mc-suggest.js header + R4 decisions D-21/D-22 + board R-1
eq('suggest','5x5 squat all hit: +10',sug('Barbell Back Squat','5×5',sess(...five.map(()=>[225,5]))),[235,'progress']);
eq('suggest','barbell curl +5',sug('Barbell Curl','3×10',sess([60,10],[60,10],[60,10])),[65,'progress']);
eq('suggest','DB bench +5 per hand, not 10',sug('DB Bench Press','3×10',sess([50,10],[50,10],[50,10])),[55,'progress']);
eq('suggest','leg press machine +5',sug('Leg Press','3×10',sess([300,10],[300,10],[300,10])),[305,'progress']);
eq('suggest','cable +2.5',sug('Cable Face Pull','3×12',sess([40,12],[40,12],[40,12])),[42.5,'progress']);
eq('suggest','half pounds kept',sug('Cable Face Pull','3×12',sess([42.5,12],[42.5,12],[42.5,12])),[45,'progress']);
eq('suggest','one rep short: same weight',sug('Barbell Curl','3×10',sess([60,10],[60,10],[60,9])),[60,'repeat']);
eq('suggest','two of five sets: same weight',sug('Barbell Back Squat','5×5',sess([225,5],[225,5])),[225,'repeat']);
eq('suggest','last set to failure: hold',sug('Barbell Curl','3×10',sess([60,10],[60,10],[60,10,'F'])),[60,'hold']);
eq('suggest','no history: nothing',sug('Barbell Curl','3×10'),null);
eq('suggest','bodyweight: nothing',sug('Push-Ups','3×15',sess(['',15],['',15],['',15])),null);
eq('suggest','range short of top: same weight',sug('Barbell Curl','3×8-12',sess([60,9],[60,9],[60,8])),[60,'repeat']);
eq('suggest','range top on all: up',sug('Barbell Curl','3×8-12',sess([60,12],[60,12],[60,12])),[65,'progress']);
eq('suggest','pyramid 12/10/8/6 top set 100 all hit',sug('Barbell Row','4×12,10,8,6',sess([70,12],[80,10],[90,8],[100,6])),[105,'progress']);
eq('suggest','cluster 5+5+5 is 15',S.repsOf('5+5+5'),15);
eq('suggest','cluster 4x15 mini-sets hit',sug('Barbell Curl','3×15',sess([60,'5+5+5'],[60,'5+5+5'],[60,'5+5+5'])),[65,'progress']);
eq('suggest','weight typed 18500 is ignored',sug('Barbell Curl','3×10',sess([18500,10],[18500,10],[18500,10])),null);
eq('suggest','negative weight ignored',sug('Barbell Curl','3×10',sess([-60,10],[-60,10],[-60,10])),null);
eq('suggest','deload 100 lb barbell -10%',S.deloadWeight(100,'Barbell Curl'),90);
eq('suggest','deload 45 lb cable = 40',S.deloadWeight(45,'Cable Face Pull'),40);
eq('suggest','no reps written down: must not add weight',sug('Barbell Curl','3×10',sess([60,10],[60,''],[60,''])),[60,'repeat']);
eq('suggest','a set with no weight that fell short: must not add weight',sug('Barbell Curl','3×10',sess([60,10],['',4],[60,10])),[60,'repeat']);
// --- 1RM: Epley w*(1+r/30); a single is itself; x0.85 on cable/machine (CLAUDE.md 3.3); reps capped at 12
const e=L.e1rm;
eq('1RM','225x5 = 262.5 -> 263',e(225,5,'Barbell Back Squat'),263);eq('1RM','315x1 = 315',e(315,1,'Barbell Deadlift'),315);
eq('1RM','100x10 = 133',e(100,10,'Barbell Curl'),133);eq('1RM','200x10 leg press = 266.7*.85 = 226 or 227',[226,227].includes(e(200,10,'Leg Press')),true);
eq('1RM','DB 50x10 = 67',e(50,10,'DB Bench Press'),67);eq('1RM','0 lb = 0',e(0,10,'Push-Ups'),0);eq('1RM','100x30 no higher than 100x12 = 140',e(100,30,'Barbell Curl'),140);
eq('1RM','a harder set never estimates lower: 100x2 >= 105x1',e(105,1,'Barbell Curl')<=e(100,2,'Barbell Curl'),true);
// --- volume and calories: tonnage is sum(w*r); kcal = MET*kg*h (Compendium 02050 vigorous lifting 6.0)
const E=(min,sets)=>({duration:min+' min',sets});const w=(k,W,R)=>Array.from({length:k},()=>({name:'Barbell Row',weight:String(W),reps:String(R)}));
eq('volume','10 sets 100x10 = 10,000',N.session(E(60,w(10,100,10)),180).tonnage,10000);
eq('volume','cluster 5+5+5 at 100 = 1,500',N.session(E(60,[{weight:'100',reps:'5+5+5'}]),180).tonnage,1500);
eq('volume','sum of 3 mixed sets 135x12+155x10+175x8 = 4,570',N.session(E(30,[{weight:'135',reps:'12'},{weight:'155',reps:'10'},{weight:'175',reps:'8'}]),180).tonnage,4570);
for(const[min,W,R,k,t]of[[60,100,10,30,'30 sets of 10 at 100 lb in 60 min'],[75,60,12,34,'34 sets of 12 at 60 lb in 75 min'],[60,30,12,30,'30 sets of 12 at 30 lb in 60 min'],[60,200,5,25,'25 sets of 5 at 200 lb in 60 min']]){const r=N.session(E(min,w(k,W,R)),180);const met=r.kcal/(180/2.20462)/(min/60);console.log('   calories:',t,'->',r.kcal,'kcal =',met.toFixed(1),'MET; published 6.0 MET =',Math.round(6*180/2.20462*min/60))}
// --- strain: 21*(1-e^-ratio)
// --- streak
const day=(d)=>`2026-12-${String(d).padStart(2,'0')}`,now=+new Date('2026-12-30T12:00:00');
eq('streak','trained 28,29,30 = 3',K.compute({days:{[day(28)]:true,[day(29)]:true,[day(30)]:true},now}).n,3);
eq('streak','not yet today, 28,29 = 2',K.compute({days:{[day(28)]:true,[day(29)]:true},now}).n,2);
eq('streak','missed yesterday and today = 0',K.compute({days:{[day(28)]:true},now}).n,0);
eq('streak','Mon/Wed/Fri athlete, Wed 30: 25(Fri) 28(Mon) 30(Wed) = 3',K.compute({days:{[day(25)]:true,[day(28)]:true,[day(30)]:true},pattern:{Mon:true,Wed:true,Fri:true},now}).n,3);
eq('streak','program: days 1,2,3 done, 4 rest, 5 done = 4',K.compute({rec:{weeks:1,perWeek:7,completed:{1:{ts:now},2:{ts:now},3:{ts:now},5:{ts:now}}},isRest:d=>d===4||d===7,now}).n,4);
// --- macros: Mifflin-St Jeor, Atwater 4/4/9
global.window={};req('mc-macrocalc.js');const M=window.MCMacroCalc;
eq('macros','man 80 kg 180 cm 30 y BMR = 800+1125-150+5 = 1780',Math.round(M.bmr({sex:'male',weightLb:176.37,heightCm:180,age:30})),1780);
eq('macros','woman 60 kg 165 cm 40 y = 600+1031.25-200-161 = 1270',Math.round(M.bmr({sex:'female',weightLb:132.277,heightCm:165,age:40})),1270);
eq('macros','150p 60f 200c = 600+540+800 = 1940',M.kcalFromMacros(150,60,200),1940);
const r=M.recommend({sex:'male',weightLb:176.37,heightCm:180,age:30,activity:'moderate',goal:'maintain'});eq('macros','maintain moderate 1780*1.55 = 2759 -> 2760',r.kcal,2760);
eq('macros','the three macros add to the goal within 5 kcal',Math.abs(M.kcalFromMacros(r.p,r.f,r.c)-r.kcal)<=5,true);
console.log(n,'hand-worked answers,',bad,'differ');
