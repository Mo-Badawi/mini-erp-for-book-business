// The engine: run with  node test/core.test.js
const assert = require('assert'), dir = require('path').join(__dirname, '..') + '/';
require(dir + 'core.js'); require(dir + 'demo.js');
const C = Core, near = (a, b, m) => assert(Math.abs(a - b) < .005, `${m || ''} ${a} is not ${b}`);
/* the balance: what was put in plus profit must equal what the business holds */
const balance = (items, entries, label, slack = .005) => {
  const b = C.replay(items, entries), r = C.profit(b), put = b.opening + b.own + r.net, hold = b.cashAll + b.stockValue + b.owed - b.owing - b.taxDue;
  assert(Math.abs(put - hold) < slack, `${label}: ${put} against ${hold}`); return b;
};
const T = '2026-03-01', items = new Map([['a', { id: 'a', cat: 'x', price: 10 }], ['b', { id: 'b', cat: 'x', price: 4 }], ['c', { id: 'c', cat: 'y', price: 20 }]]);
const line = (p, q, tax = 0) => ({ p, n: p, t: 'gift', q, price: items.get(p).price, tax });
const price = (lines, offers, x = {}) => C.priceOrder({ lines, items, offers, date: T, ...x });
const O = x => ({ id: x.kind + (x.code || ''), name: 'n', scope: 'all', ...x });

// offers
near(price([line('a', 2)], []).total, 20);
near(price([line('a', 2), line('c', 1)], [O({ kind: 'percent', value: 10, scope: 'cats', cats: ['x'] })]).total, 38, 'category');
near(price([line('a', 1), line('b', 2)], [O({ kind: 'bxgy', buy: 2, get: 1, scope: 'cats', cats: ['x'] })]).total, 14, 'cheapest one free');
near(price([line('a', 1), line('b', 5)], [O({ kind: 'bxgy', buy: 2, get: 1, scope: 'cats', cats: ['x'] })]).total, 22, 'two free of six');
let r = price([line('a', 2)], [O({ kind: 'percent', value: 10 }), O({ kind: 'amount', value: 5 })]); near(r.total, 15, 'best one wins'); assert.equal(r.offs.length, 1);
r = price([line('a', 2)], [O({ kind: 'percent', value: 10, code: 'HI' }), O({ kind: 'amount', value: 5 })], { code: 'hi' }); near(r.total, 18, 'code first'); assert.equal(r.codeMsg, 'ok');
assert.match(price([line('a', 1)], [O({ kind: 'percent', value: 10, code: 'HI', min: 50 })], { code: 'HI' }).codeMsg, /bigger/);
assert.match(price([line('a', 1)], [O({ kind: 'percent', value: 10, code: 'HI', to: '2026-02-01' })], { code: 'HI' }).codeMsg, /ended/);
assert.match(price([line('a', 1)], [], { code: 'NO' }).codeMsg, /No offer/);
near(price([line('a', 1)], [O({ kind: 'percent', value: 50, group: 'VIP' })]).total, 10); near(price([line('a', 1)], [O({ kind: 'percent', value: 50, group: 'VIP' })], { group: 'VIP' }).total, 5);
near(price([line('a', 1)], [O({ kind: 'percent', value: 50, id: 'z', limit: 2 })], { uses: { z: 2 } }).total, 10, 'limit reached');
r = price([line('c', 2)], [O({ kind: 'delivery', min: 40 })], { ship: 3 }); near(r.total, 40); assert.equal(r.ship, 0);
r = price([line('a', 1, 10), line('b', 1, 10), line('c', 1)], [O({ kind: 'percent', value: 7 })], { disc: 1.11, ship: 2 }); near(C.sum(r.lines, l => l.amt) + r.ship, r.total, 'lines add up'); near(r.total, 34 * .93 - 1.11 + 2);
near(price([line('a', 1)], [], { disc: 999 }).total, 0, 'never below zero');

// one order through every step, by hand
let t = 0; const e = o => ({ id: 'e' + (++t), at: t, date: T, ...o });
const stock = [{ id: 'a', type: 'gift', oq: 10, oc: 5, cost: 5 }, { id: 'g', type: 'gift', oq: 0, cost: 4 }, { id: 'x', type: 'set', parts: [{ p: 'a', q: 1 }, { p: 'g', q: 2 }] }];
const E = [e({ kind: 'own', dir: 'in', amt: 500, acc: 'bank' })];
r = price([line('a', 3, 10)], [], { disc: 3, ship: 2 }); const so = e({ kind: 'so', no: 'SO-1', status: 'draft', ...r }); E.push(so);
let b = balance(stock, E, 'draft'); assert.equal(C.levels(b, stock[0]).free, 10, 'a draft reserves nothing');
so.status = 'confirmed'; b = balance(stock, E, 'confirmed'); assert.deepEqual([C.levels(b, stock[0]).hand, C.levels(b, stock[0]).free], [10, 7]);
const s1 = e({ kind: 'shp', no: 'S1', ref: so.id, status: 'packing', lines: [{ i: 0, q: 2 }] }); E.push(s1); b = balance(stock, E, 'packing'); assert.equal(b.stock.get('a').q, 10); assert.equal(b.orders.get(so.id).toPack, 1); assert.equal(b.orders.get(so.id).stage, 'Packing');
s1.status = 'shipped'; b = balance(stock, E, 'part shipped'); assert.equal(b.stock.get('a').q, 8); assert.equal(C.levels(b, stock[0]).free, 7); assert.equal(b.orders.get(so.id).stage, 'Part shipped');
so.status = 'closed'; b = C.replay(stock, E); let bill = C.buildInvoice(b.orders.get(so.id)); assert.equal(bill.lines[0].q, 2); near(bill.total, 20, '2 of 3 plus delivery'); so.status = 'confirmed';
b = C.replay(stock, E); bill = C.buildInvoice(b.orders.get(so.id)); near(bill.total, 29); near(bill.tax, 2.45);
const inv = e({ kind: 'inv', no: 'I1', ref: so.id, ...bill, due: '2026-02-20' }); E.push(inv); b = C.replay(stock, E, 2, T); assert.equal(b.invoices.get(inv.id).state, 'Overdue'); assert.equal(b.invoices.get(inv.id).late, 9); balance(stock, E, 'invoiced');
E.push(e({ kind: 'pay', ref: inv.id, amt: 20, acc: 'cash' })); b = balance(stock, E, 'part paid'); near(b.owed, 9);
let cn = C.buildCredit(b.invoices.get(inv.id), [{ k: 0, q: 3 }]); near(cn.value, 27); near(cn.refund, 18);        // 2 were shipped, 1 never left
const ret = e({ kind: 'ret', no: 'C1', ref: inv.id, ...cn, restock: true, acc: 'cash' }); E.push(ret); b = balance(stock, E, 'credited'); assert.equal(b.stock.get('a').q, 10); assert.equal(b.orders.get(so.id).open, 0); near(b.owed, 0);
E.push(e({ kind: 'po', no: 'P1', status: 'received', recv: T, recvAt: ++t, ship: 10, lines: [{ p: 'a', q: 10, cost: 6 }, { p: 'g', q: 10, cost: 4 }] })); const po = E.at(-1); E.push(e({ kind: 'spay', ref: po.id, amt: 50, acc: 'bank' }));
b = balance(stock, E, 'purchase with shipping'); near(b.owing, 60); near(b.stock.get('a').avg, 5.8);
const s2 = e({ kind: 'so', no: 'SO-2', status: 'confirmed', ...C.priceOrder({ lines: [{ p: 'x', n: 'x', t: 'set', q: 2, price: 30, tax: 0, parts: stock[2].parts }], items: new Map(stock.map(i => [i.id, i])), date: T }) }); E.push(s2);
b = C.replay(stock, E); assert.equal(C.levels(b, stock[1]).reserved, 4, 'box parts reserved'); E.push(e({ kind: 'shp', no: 'S2', ref: s2.id, status: 'delivered', lines: [{ i: 0, q: 2 }] })); b = balance(stock, E, 'box shipped'); assert.equal(b.stock.get('g').q, 6);
E.push(e({ kind: 'adj', p: 'g', q: -9, reason: 'Lost' }), e({ kind: 'po', no: 'P2', status: 'received', recv: T, recvAt: ++t, lines: [{ p: 'g', q: 5, cost: 7 }] }), e({ kind: 'till', acc: 'cash', diff: -.5 }), e({ kind: 'exp', cat: 'Rent', amt: 20, acc: 'bank' }), e({ kind: 'exp', cat: C.TAXCAT, amt: 1, acc: 'bank' }), e({ kind: 'move', from: 'bank', to: 'cash', amt: 30 })); balance(stock, E, 'below zero, then restocked');
inv.void = true; b = balance(stock, E, 'void invoice takes its payment and credit with it'); assert.equal(b.cash.cash, 29.5); so.void = true; b = balance(stock, E, 'void order'); assert.equal(b.orders.get(so.id).stage, 'Cancelled');

// thirds never lose a cent
{ const l = price([{ ...line('a', 3, 7), price: 3.33 }], [], { disc: 1 }), o = e({ kind: 'so', no: 'S', status: 'closed', ...l }), F = [o]; let got = 0;
  for (let i = 0; i < 3; i++) { F.push(e({ kind: 'shp', no: 'x', ref: o.id, status: 'delivered', lines: [{ i: 0, q: 1 }] })); const v = C.buildInvoice(C.replay(stock, F).orders.get(o.id)); got += v.total; F.push(e({ kind: 'inv', no: 'v', ref: o.id, ...v })); } near(got, o.total, 'three part invoices'); balance(stock, F, 'thirds'); }

const D = makeDemo(); b = balance(D.items, D.entries, 'example shop', .05);
assert(![...b.stock.values()].some(s => s.q < 0), 'example shop never oversells');
if (process.argv[2]) console.log(D.entries.length, b.cash, C.profit(b), 'owed', b.owed, 'owing', b.owing, [...b.orders.values()].reduce((m, o) => (m[o.stage] = (m[o.stage] || 0) + 1, m), {}), [...b.invoices.values()].reduce((m, o) => (m[o.state] = (m[o.state] || 0) + 1, m), {}), b.usesOf, D.items.filter(p => { const l = C.levels(b, p); return p.min && l.free + l.incoming <= p.min; }).map(p => p.name));
assert.deepEqual(C.parseRows('a, "b, ""c""",3\n\nx,y,z'), [['a', 'b, "c"', '3'], ['x', 'y', 'z']]);
console.log('OK: offers, orders, stock and money all balance');
