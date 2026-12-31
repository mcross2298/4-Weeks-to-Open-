const { chromium } = require('playwright');const { FakeCloud } = require(process.cwd()+'/tools/fake-cloud');const base=process.env.B,sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const br=await chromium.launch();
for(const [prog,U] of [['mc','mc-s1-back.html?w=1'],['mm','mm-p1.html?day=1']]){
const c=new FakeCloud(),seed={mc_prefs_v1:JSON.stringify({autoRest:false,autoMoveLog:false})};const mk=()=>c.device(br,{base,at:'2026-11-10T18:00:00-05:00',seed});const A=await mk(),B=await mk();
const set=(d,n,w,on)=>d.page.evaluate(async([n,w,on])=>{const c=[...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter(c=>c.querySelector('.mcl-strip'))[0];MCSetlogUtil.ensureRowsBuilt(c);const r=[...c.querySelectorAll('.mcl-row')].filter(r=>r.querySelector('.mcl-ck'))[n],k=r.querySelector('.mcl-ck');if(k.classList.contains('done')){k.click();await new Promise(z=>setTimeout(z,300))}const i=r.querySelector('.mcl-w');i.value=w;i.dispatchEvent(new Event('input',{bubbles:true}));k.click();await new Promise(z=>setTimeout(z,300))},[n,w,on]);
const look=async d=>[await d.page.evaluate(()=>[...document.querySelectorAll('.mcl-row')].filter(r=>r.querySelector('.mcl-ck.done')).map(r=>r.querySelector('.mcl-w').value)),Object.values(await d.get('mc_setlog_v1')||{}).map(b=>Object.values(b[0].sets).map(s=>s.w))];
const home=async d=>{await d.page.evaluate(()=>MC_SYNC.push());await sleep(400);await d.open('dashboard.html',1300);await d.open(U,1900)};
await A.open('dashboard.html');await A.page.evaluate(p=>{openProgSelect();selectProg(p);confirmProg()},prog);await sleep(300);await A.page.evaluate(()=>MC_SYNC.push());
await A.open(U,1700);await set(A,0,'100');await set(A,1,'100');await home(A);await B.open('dashboard.html',1300);await B.open(U,1900);console.log(prog,'B sees',JSON.stringify(await look(B)));
await set(B,0,'110');await home(B);console.log('  B corrected set 1 to 110:',JSON.stringify(await look(B)),'cloud',JSON.stringify(c.rows.map(r=>r.weight_lbs)));
await home(A);console.log('  A after Home and back:',JSON.stringify(await look(A)));await A.page.evaluate(()=>_FW.confirm());await sleep(1200);const l=await A.get('mc_workout_log_v1')||[];console.log('  A finishes: History',l.map(x=>x.sets.map(s=>s.weight||s.w)),'(done: 110, 100)');await A.ctx.close();await B.ctx.close()}
await br.close()})()
