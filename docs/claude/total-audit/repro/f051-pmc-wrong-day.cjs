const { chromium } = require('playwright');const { FakeCloud } = require(process.cwd()+'/tools/fake-cloud');const base=process.env.B,sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const br=await chromium.launch();const c=new FakeCloud(),d=await c.device(br,{base,at:'2026-11-10T18:00:00-05:00',seed:{mc_prefs_v1:'{}'}});
const names=(t)=>d.page.evaluate(()=>[location.href.split('/').pop(),[...document.querySelectorAll('.ex-card,.ss-ex,.ex-item')].filter(c=>c.querySelector('.mcl-strip')).map(c=>c.querySelector('.mcl-strip-name').textContent).slice(0,3).join('; ')]).then(x=>console.log(t,x));
await d.open('pmc-home.html',900);
const links=await d.page.evaluate(()=>[...document.querySelectorAll('a[href*="pmc-workout"],[onclick*="pmc-workout"],[data-href*="pmc-workout"]')].slice(0,8).map(a=>[a.textContent.trim().replace(/\s+/g,' ').slice(0,40),a.getAttribute('href')||a.getAttribute('onclick')]));console.log(links);
await d.open('manifest.json',0);await d.open('pmc-workout.html#split1_chest-w1',1300);await names('chest link:');
await d.page.evaluate(()=>{const c=document.querySelector('.ex-card,.ss-ex,.ex-item');MCSetlogUtil.ensureRowsBuilt(c);const w=c.querySelector('.mcl-w');w.value='100';w.dispatchEvent(new Event('input',{bubbles:true}));c.querySelector('.mcl-ck').click()});await sleep(900);
await d.open('pmc-split1.html',900);console.log(await d.page.evaluate(()=>[...document.querySelectorAll('a')].map(a=>a.getAttribute('href')).filter(h=>/split1_/.test(h))));
await Promise.all([d.page.waitForNavigation({timeout:8000}).catch(()=>0),d.page.evaluate(()=>document.querySelector('a[href*="split1_legs"]').click())]);await sleep(2000);await names('tapped Legs on the Split 1 menu:');
await d.open('cat-pmc.html',1200);console.log(await d.page.evaluate(()=>document.body.innerText.slice(0,500)));
await br.close()})()