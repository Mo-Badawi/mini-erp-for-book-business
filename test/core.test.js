// The accounting: run with  node test/core.test.js
const d=require('path').join(__dirname,'..')+'/';require(d+'core.js');require(d+'demo.js');
const assert=require('assert');const C=Core;
const chk=(P,E,l)=>{const b=C.replay(P,E),r=C.profit(b);const L=b.opening+b.own+r.net,A=b.cashAll+b.stockValue+b.owed-b.owing-b.taxDue;
 console.log(l,'equity',L.toFixed(3),'assets',A.toFixed(3));assert(Math.abs(L-A)<0.02*Math.max(1,E.length/20));return [b,r]};
const D=makeDemo();const [b,r]=chk(D.products,D.entries,'demo');
console.log(D.entries.length,b.cash,'stock',b.stockValue.toFixed(2),'owed',b.owed,'owing',b.owing,r);
console.log('neg',[...b.stock].filter(([,s])=>s.q<0),'low',D.products.filter(p=>p.min&&b.stock.get(p.id).q<=p.min).map(p=>p.name+' '+b.stock.get(p.id).q));
console.log('open orders',[...b.sales.values()].filter(s=>s.stage!='done').length);
// hand-worked case: tax, discount, oversell, landed cost, return, set, void, deposit
const P=[{id:'a',type:'book',oq:2,oc:5,cost:5},{id:'g',type:'gift',oq:0,cost:4},{id:'x',type:'set',parts:[{p:'a',q:1},{p:'g',q:2}]}];
let t=0;const e=(o)=>({id:'e'+(++t),at:t,date:'2026-01-0'+Math.min(9,t),...o});
const E=[e({kind:'own',dir:'in',amt:500,acc:'bank'}),
 e({kind:'sale',no:'S-1',lines:[{p:'a',n:'A',t:'book',q:3,price:10,tax:10}],disc:3,ship:2,paid:20,acc:'cash'}), // total 29, tax 27*10/110=2.45, oversold by 1
 e({kind:'po',no:'P-1',status:'received',recv:'2026-01-03',recvAt:3,lines:[{p:'a',n:'A',q:10,cost:6},{p:'g',n:'G',q:10,cost:4}],ship:10}),
 e({kind:'spay',ref:'e3',amt:50,acc:'bank'}),
 e({kind:'sale',no:'S-2',lines:[{p:'x',n:'X',t:'set',q:2,price:30,tax:0,parts:P[2].parts}],paid:60,acc:'bank'})];
let [b2]=chk(P,E,'mix');const s=b2.sales.get('e2');
assert.equal(s.total,29);assert.equal(s.tax,2.45);assert.equal(s.due,9);
assert.equal(b2.stock.get('a').q,7);assert.equal(b2.stock.get('g').q,6);assert(Math.abs(b2.stock.get('a').avg-6.6)<1e-9);assert.equal(b2.pos.get('e3').due,60);
const rv=C.returnValue(s,[{i:0,q:1}]);assert.equal(rv.value,9);
E.push(e({kind:'ret',ref:'e2',lines:[{i:0,q:1}],restock:true,...rv,refund:0,acc:'cash'}));[b2]=chk(P,E,'return');assert.equal(b2.sales.get('e2').due,0);assert.equal(b2.stock.get('a').q,8);
E.push(e({kind:'adj',p:'g',q:-2,reason:'Damaged'}),e({kind:'adj',p:'a',q:1,reason:'Count'}),e({kind:'exp',cat:C.TAXCAT,amt:1,acc:'cash'}),e({kind:'till',acc:'cash',diff:-.5}),e({kind:'exp',cat:'Rent',amt:20,acc:'bank'}));chk(P,E,'all');
E[4].void=true;[b2]=chk(P,E,'void');assert.equal(b2.stock.get('g').q,8);
E[1].void=true;[b2]=chk(P,E,'void sale with return');assert.equal(b2.sales.get('e2').due,0);
console.log(C.parseRows('a,"b, ""c""",3\n\nx,y,z'));console.log('OK');
