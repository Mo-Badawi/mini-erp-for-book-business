// The pages in a browser (needs Playwright): run with  node test/ui.test.js desk|phone|mid|live
// 'live' uses a stand-in for the saved database. Screenshots go to a temporary folder.
const {chromium}=require('playwright');const path=require('path');const S=require('fs').mkdtempSync(path.join(require('os').tmpdir(),'erp-'))+'/';const assert=require('assert');
const mock=()=>{const store=window.__s={};const L=[];const fz=o=>JSON.parse(JSON.stringify(o));
 const mg=(a,b)=>{for(const k in b){if(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&a[k]&&typeof a[k]==='object')mg(a[k],b[k]);else a[k]=b[k]}return a};
 const snap=c=>{const ds=Object.keys(store).filter(k=>k.startsWith(c+'/')).map(k=>({id:k.split('/')[1],exists:true,data:()=>Object.freeze(fz(store[k]))}));return{docs:ds,size:ds.length,empty:!ds.length,metadata:{fromCache:false}}};
 const fire=p=>{const c=p.split('/')[0];L.filter(l=>l.c===c&&!l.off).forEach(l=>setTimeout(()=>!l.off&&l.f(snap(c)),2))};
 const db={collection:c=>({onSnapshot(f){const l={c,f};L.push(l);setTimeout(()=>f(snap(c)),5);return()=>{l.off=1}}}),doc:p=>({get:async()=>({exists:!!store[p],metadata:{fromCache:false},data:()=>store[p]}),set:async d=>{store[p]=fz(d);fire(p)},update:async d=>{if(!store[p])throw{code:'invalid_argument'};mg(store[p],fz(d));fire(p)}})};
 window.claude={use:async n=>n==='db'?db:n==='downloads'?{save:async x=>{window.__f=x}}:null}};
(async()=>{const br=await chromium.launch();const errs=[];
 const mk=async(o,live)=>{const p=await br.newPage(o);p.setDefaultTimeout(4000);p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/ERR_|Failed to load/.test(m.text())&&errs.push(m.text()));if(live)await p.addInitScript(mock);await p.goto(require('url').pathToFileURL(path.join(__dirname,'..','index.html')).href);await p.waitForTimeout(400);return p};
 const wide=async(p,t)=>{const w=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);if(w[0]>w[1])errs.push('overflow '+t+' '+w)};
 const W=process.argv[2];const go=async(p,h)=>{await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(120)};
 if(W==='desk'){const p=await mk({viewport:{width:1280,height:860}});
 await p.click('[data-do=demo]');
 for(const h of['home','sell','orders','stock','buying','people','money','reports','guide','shop']){await go(p,h);await p.screenshot({path:S+'d-'+h+'.png'})}
 }else if(W==='phone'){const m=await mk({viewport:{width:390,height:800}});await m.screenshot({path:S+'m-welcome.png'});await m.click('[data-do=demo]');
 for(const h of['home','sell','orders','stock','buying','people','money','reports','guide','shop']){await go(m,h);await wide(m,h);if(h==='sell'){await m.click('.item >> nth=0');assert(await m.isVisible('#jump'));await m.screenshot({path:S+'m-jump.png'});await m.click('#jump');await m.waitForTimeout(150);assert(!await m.isVisible('#jump'));await m.screenshot({path:S+'m-basket.png'})}if(['home','sell','stock'].includes(h))await m.screenshot({path:S+'m-'+h+'.png'})}
 }else if(W==='mid'){const mid=await mk({viewport:{width:720,height:800},colorScheme:'dark'});await mid.click('[data-do=demo]');for(const h of['home','sell','orders','reports']){await go(mid,h);await wide(mid,'mid '+h);await mid.screenshot({path:S+'k-'+h+'.png'})}
 }else{
 const l=await mk({viewport:{width:1280,height:860}},true);const save=async()=>{await l.click('#form .foot .main');await l.waitForTimeout(80)};
 await l.screenshot({path:S+'l-welcome.png'});
 await l.fill('#wname','<b>Nour & Co</b>');await l.selectOption('#wcur','JOD');await l.click('[data-do=createShop]');await l.waitForTimeout(100);
 await go(l,'buying');await l.click('.head [data-name=contact]');await l.fill('#d-name','Wholesaler');await save();
 await go(l,'stock');await l.click('.head [data-name=product]');await l.fill('#d-name','Emma');await l.fill('#d-code','978');await l.fill('#d-price','10');await l.fill('#d-cost','4');await l.fill('#d-oq','5');await l.fill('#d-min','3');await l.selectOption('#d-sup',{index:1});await save();
 await l.click('.head [data-name=import]');await l.fill('#d-rows','Name\tType\tAuthor\tCode\tCategory\tCost\tPrice\tQuantity\tReorder at\nMug\tgift\t\tM1\tHome\t3\t8\t6\t1\nCard\tgift\t\t\tHome\t0.5\t2\t20\t5');await save();
 await l.click('.head [data-name=product]');await l.selectOption('#d-type','set');await l.fill('#d-name','Box');await l.fill('#d-price','20');await l.click('[data-do=addLine]');await l.selectOption('#d-lp0',{label:'Emma'});await l.selectOption('#d-lp1',{label:'Mug'});await l.fill('#d-lq1','2');await l.click('[data-do=addLine]');await l.click('[data-do=dropLine][data-n="2"]');await l.screenshot({path:S+'l-set.png'});await save();
 await go(l,'money');await l.click('[data-name=owner]');await l.fill('#d-amt','100');await save();
 await l.click('[data-name=contact]').catch(()=>{});
 await go(l,'people');await l.click('.head [data-name=contact]');await l.fill('#d-name','Lina');await l.fill('#d-addr','Road 1');await save();
 await go(l,'sell');await l.fill('#sellq','978');await l.press('#sellq','Enter');await l.click('.item:has-text("Box")');await l.fill('#bdisc','10%');await l.selectOption('#bcust',{label:'Lina'});assert(!await l.isVisible('#bship'));await l.check('#bdel');await l.fill('#bship','3');await l.fill('#bpaid','10');
 await l.screenshot({path:S+'l-sell.png'});await l.click('#bgo');await l.waitForTimeout(150);await l.screenshot({path:S+'l-receipt.png'});
 let r=await l.evaluate(()=>({t:[...B.sales.values()][0].total,due:B.owed,st:S.products.map(p=>[p.name,qtyOf(p)])}));console.log(JSON.stringify(r));assert.equal(r.t,30);assert.equal(r.due,20);
 await l.click('[data-do=shut]');await go(l,'orders');await l.click('[data-do=nextStage]');await l.waitForTimeout(80);
 await l.click('tr.go');await l.click('[data-name=collect]');await l.fill('#d-amt','5');await save();
 await l.click('tr.go');await l.click('[data-name=ret]');await l.fill('#d-r1','1');await save();console.log(await l.textContent('#toast'));
 await go(l,'stock');await l.click('[data-name=countAll]');await l.locator('[aria-label="Counted Emma"]').fill('2');await save();
 await go(l,'buying');await l.click('[data-v=reorder]');await l.click('[data-do=reorder]');await l.fill('#d-ship','2');await l.screenshot({path:S+'l-po.png'});await save();
 await l.click('[data-name=receive]');await save();await l.click('td [data-name=pay]');await save();
 await go(l,'money');await l.click('[data-name=expense]');await l.fill('#d-amt','7.5');await save();await l.click('[data-name=till]');await l.fill('#d-n','100');await save();
 const inv=()=>l.evaluate(()=>{const p=Core.profit(B);return{L:B.opening+B.own+p.net,A:B.cashAll+B.stockValue+B.owed-B.owing-B.taxDue,docs:Object.keys(__s),cash:B.cash,st:S.products.map(p=>[p.name,qtyOf(p)])}});
 r=await inv();console.log(JSON.stringify(r));assert(Math.abs(r.L-r.A)<.01);
 await go(l,'shop');await l.click('[data-do=backup]');const bk=await l.evaluate(()=>__f.data);
 await go(l,'reports');await l.screenshot({path:S+'l-rep.png',fullPage:true});await l.click('[data-do=csv][data-v=sales]');console.log(await l.evaluate(()=>__f.data));
 // restore into a new shop
 const l2=await mk({viewport:{width:1100,height:800}},true);await l2.fill('#wname','X');await l2.click('[data-do=createShop]');await l2.waitForTimeout(80);await go(l2,'shop');require('fs').writeFileSync(S+'bk.json',bk);await l2.setInputFiles('#restore',S+'bk.json');await l2.waitForTimeout(400);
 const a=await l2.evaluate(()=>[B.cashAll,B.stockValue,B.owed]),b=await l.evaluate(()=>[B.cashAll,B.stockValue,B.owed]);console.log(a,b);assert.deepEqual(a,b);
 // demo round trip from a live shop leaves it intact
 await l2.evaluate(()=>enterDemo());await l2.waitForTimeout(80);await l2.click('[data-do=leaveDemo]');await l2.waitForTimeout(150);assert.equal(await l2.evaluate(()=>mode+S.products.length),'live4');
 // cancel sale
 await go(l,'orders');await l.click('[data-v=all]');await l.click('tr.go');await l.click('[data-name=cancelSale]');await l.click('[data-do=voidSale]');await l.waitForTimeout(80);r=await inv();console.log(JSON.stringify(r));assert(Math.abs(r.L-r.A)<.01);
 }
 console.log(W,'errors',errs);if(errs.length)process.exitCode=1;await br.close()})().catch(e=>{console.error(e);process.exit(1)});
