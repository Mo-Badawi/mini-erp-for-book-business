// The app in a browser (needs Playwright): run with  node test/ui.test.js looks|phone|dark|work|claude
// 'work' runs a business from start to finish in the browser's own storage. 'claude' uses a stand-in for Claude's database.
// Screenshots go to the folder in SHOTS, or a temporary one.
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '..'), shots = process.env.SHOTS || fs.mkdtempSync(path.join(require('os').tmpdir(), 'erp-')), part = process.argv[2];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const LISTS = ['home', 'pos', 'orders', 'shipments', 'invoices', 'customers', 'items', 'categories', 'movements', 'offers', 'purchases', 'suppliers', 'money', 'reports', 'setup', 'help', 'edit-new'];
const DIALOGS = ['item', 'import', 'category', 'count', 'offer', 'reorder', 'po', 'expense', 'owner', 'transfer', 'till'];
const claude = () => {
  const store = window.__store = {}, L = [], cp = o => JSON.parse(JSON.stringify(o)), mg = (a, b) => { for (const k in b) if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k]) mg(a[k], b[k]); else a[k] = b[k]; };
  const snap = c => { const docs = Object.keys(store).filter(k => k.startsWith(c + '/')).map(k => ({ id: k.split('/')[1], exists: true, data: () => Object.freeze(cp(store[k])) })); return { docs, size: docs.length, metadata: { fromCache: false } }; };
  const fire = p => L.filter(l => l.c === p.split('/')[0]).forEach(l => setTimeout(() => l.f(snap(l.c)), 3));
  const db = { collection: c => ({ onSnapshot(f) { const l = { c, f }; L.push(l); setTimeout(() => f(snap(c)), 5); return () => L.splice(L.indexOf(l), 1); } }), doc: p => ({ get: async () => ({ exists: !!store[p], metadata: { fromCache: false } }), set: async d => { store[p] = cp(d); fire(p); }, update: async d => { if (!store[p]) throw { code: 'invalid_argument' }; mg(store[p], cp(d)); fire(p); }, delete: async () => { delete store[p]; fire(p); } }) };
  window.claude = { use: async n => n === 'db' ? db : n === 'downloads' ? { save: async f => { window.__file = f; } } : null };
};
(async () => {
  const server = http.createServer((q, r) => { const f = path.join(root, path.normalize(q.url.split(/[?#]/)[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': mime[path.extname(f)] || 'text/plain' }); r.end(d); }); }).listen(0);
  await new Promise(r => server.on('listening', r)); const url = `http://localhost:${server.address().port}/`;
  const br = await chromium.launch(), errs = [];
  const open = async (opt, ctx) => { ctx ||= await br.newContext({ acceptDownloads: true, ...opt }); const p = await ctx.newPage(); p.setDefaultTimeout(4000); p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => m.type() === 'error' && !/ERR_|Failed to load/.test(m.text()) && errs.push(m.text())); if (part === 'claude') await p.addInitScript(claude); await p.goto(url); await p.waitForFunction(() => mode !== 'wait'); return p; };
  const go = async (p, h) => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(60); }, shot = (p, n, o) => p.screenshot({ path: path.join(shots, part + '-' + n + '.png'), ...o });
  const wide = async (p, n) => { const [a, b] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (a > b) errs.push(`${n} is ${a - b}px too wide`); };
  const ok = async p => { await p.click('#d-save'); await p.waitForTimeout(50); const e = await p.evaluate(() => $('d-err')?.textContent); assert(!e, 'dialog says: ' + e); };
  const pick = async (p, id, q) => { await p.fill('#' + id, q); await p.press('#' + id, 'Enter'); await p.waitForTimeout(20); };
  const sound = async (p, label) => { const [a, b] = await p.evaluate(() => { const r = Core.profit(B); return [B.opening + B.own + r.net, B.cashAll + B.stockValue + B.owed - B.owing - B.taxDue]; }); assert(Math.abs(a - b) < .01, `${label}: ${a} against ${b}`); };

  if (['looks', 'phone', 'dark'].includes(part)) {
    const p = await open({ looks: { viewport: { width: 1360, height: 900 } }, phone: { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true }, dark: { viewport: { width: 740, height: 900 }, colorScheme: 'dark' } }[part]);
    await shot(p, 'welcome'); await p.click('[data-do=demo]');
    const recs = await p.evaluate(() => { const o = [...B.orders.values()], f = (l, t) => [...l].find(t)?.id; return ['order-' + f(o, x => x.stage === 'To ship'), 'order-' + f(o, x => x.stage === 'Shipped'), 'shipment-' + f(B.shipments.values(), s => s.status === 'packing'), 'invoice-' + f(B.invoices.values(), v => v.late), 'invoice-' + f(B.invoices.values(), v => v.rets.length), 'customer-c6', 'item-p1', 'item-p23', 'item-p24', 'offer-o1', 'offer-o2', 'offer-o3', 'purchase-' + [...B.pos.keys()].at(-1), 'supplier-s1', 'order-nothing']; });
    for (const h of [...LISTS, ...recs]) { await go(p, h); await wide(p, h); await shot(p, h.replace(/-e\d+/, '')); }
    assert.equal(await p.evaluate(() => document.body.innerText.match(/undefined|NaN|\[object/)), null);
    for (const d of DIALOGS) { await p.evaluate(d => Open(d), d); await p.waitForTimeout(30); await wide(p, d); assert(await p.evaluate(() => dlg.scrollWidth <= dlg.clientWidth + 1), d + ' dialog too wide'); await shot(p, 'dlg-' + d); await p.keyboard.press('Escape'); }
    if (part === 'phone') { await p.click('#burger'); await p.waitForTimeout(250); await shot(p, 'menu'); await p.click('#nav a[href="#pos"]'); await p.waitForTimeout(250); await p.click('.tile >> nth=0'); await p.click('#jump'); await p.waitForTimeout(150); await shot(p, 'cart'); }
    if (part === 'looks') { await p.click('#newbtn'); await p.fill('#gq', 'jane'); await p.waitForTimeout(30); await shot(p, 'search'); await p.press('#gq', 'Enter'); await p.waitForTimeout(50); assert.match(await p.evaluate(() => location.hash), /item-/); await go(p, 'orders'); await p.click('#orders-body th button >> nth=6'); await p.click('#orders-tabs button >> nth=4'); await p.click('#orders-body tbody tr >> nth=0'); assert.match(await p.evaluate(() => location.hash), /order-/); await p.click('[data-do=leaveDemo]'); await p.waitForFunction(() => mode === 'new'); }
  }

  if (part === 'work') {
    const p = await open({ viewport: { width: 1360, height: 900 } }), nr = (f, a) => p.evaluate(f, a);
    await p.fill('#w-name', '<i>Nour & Sons</i>'); await p.selectOption('#w-cur', 'JOD'); await p.click('[data-do=createShop]'); await p.waitForFunction(() => mode === 'live'); await shot(p, 'first-day');
    const D = async (n, a, x) => { await p.evaluate(([n, a, x]) => Open(n, a, x), [n, a, x]); };
    await D('contact', 'suppliers'); await p.fill('#d-name', 'Wholesaler'); await ok(p);
    await D('item'); await p.fill('#d-name', 'Emma'); await p.fill('#d-sku', '978'); await p.fill('#d-price', '10'); await p.fill('#d-cost', '4'); await p.fill('#d-oq', '5'); await p.fill('#d-min', '3'); await p.fill('#d-cat', 'Novels'); await p.selectOption('#d-sup', { index: 1 }); await ok(p);
    await D('import'); await p.fill('#d-rows', 'Name\tType\tAuthor\tCode\tCategory\tCost\tPrice\tQuantity\tReorder at\nMug\tgift\t\tM1\tHome\t3\t8\t6\t1\nCard\tgift\t\tC1\tHome\t0.5\t2\t20\t5'); await ok(p);
    await D('item'); await p.selectOption('#d-type', 'set'); await p.fill('#d-name', 'Box'); await p.fill('#d-price', '20'); await pick(p, 'dpick', '978'); await pick(p, 'dpick', 'M1'); await pick(p, 'dpick', 'M1'); await shot(p, 'dlg-box'); await ok(p);
    assert.deepEqual(await nr(() => S.items.find(i => i.type === 'set').parts.map(x => x.q)), [1, 2]);
    await nr(() => Open('category', S.categories.find(c => c.name === 'Novels').id)); await p.fill('#d-tax', '10'); await ok(p);
    await D('owner'); await p.fill('#d-amt', '100'); await ok(p); await D('contact', 'customers'); await p.fill('#d-name', 'Lina'); await p.fill('#d-phone', '0790000000'); await p.fill('#d-addr', 'Road 1'); await ok(p);
    // offers: made in the dialog, applied by themselves and by code
    await go(p, 'offers'); await p.click('.head [data-name=offer]'); await p.fill('#d-name', 'Three for two'); await p.selectOption('#d-kind', 'bxgy'); await p.selectOption('#d-scope', 'cats'); await p.locator('label.check', { hasText: 'Home' }).click(); await shot(p, 'dlg-offer'); await ok(p); assert.match(await nr(() => location.hash), /offer-/);
    await D('offer'); await p.fill('#d-name', 'Friends'); await p.fill('#d-value', '10'); await p.fill('#d-code', 'friend'); await p.fill('#d-min', '20'); await ok(p);
    await D('offer'); await p.fill('#d-name', 'Bad'); await p.click('#d-save'); assert.match(await p.textContent('#d-err'), /percentage/); await p.keyboard.press('Escape');
    // a sales order, step by step
    await go(p, 'edit-new'); await pick(p, 'epick', '978'); await pick(p, 'epick', '978'); await pick(p, 'epick', 'card'); await p.fill('[data-eq="1"]', '3'); await p.press('[data-eq="1"]', 'Tab'); await p.selectOption('#e-cust', { label: 'Lina' }); assert.equal(await p.inputValue('#e-addr'), 'Road 1'); await p.fill('#e-ship', '3'); await p.fill('#e-code', 'friend'); await shot(p, 'order-edit');
    await p.click('[data-do=confirmDraft]'); await p.waitForFunction(() => location.hash.startsWith('#order-')); let o = await nr(() => { const o = [...B.orders.values()][0]; return { t: o.total, tax: o.tax, offs: o.offs.map(x => x.amt), free: lv(S.items.find(i => i.sku === '978')).free, stage: o.stage }; });
    assert.deepEqual(o, { t: 24.6, tax: 1.636, offs: [2, 2.4], free: 3, stage: 'To ship' });     // 20 + 6, one card free, 10% off, 3 delivery
    await p.click('.head [data-name=ship]'); await p.fill('#d-s0', '1'); await p.fill('#d-carrier', 'Aramex'); await ok(p); assert.equal(await nr(() => [...B.orders.values()][0].stage), 'Part shipped'); await shot(p, 'order');
    await p.click('.head [data-name=ship]'); await p.selectOption('#d-status', 'packing'); await ok(p); await nr(() => go('shipment-' + [...B.shipments.keys()][1])); await p.click('[data-do=shipNow]'); await p.waitForTimeout(60); await p.click('[data-do=shipDone]'); await p.waitForTimeout(60);
    await nr(() => go('order-' + [...B.orders.keys()][0])); await p.click('.head [data-name=invoice]'); await ok(p); await p.waitForFunction(() => location.hash.startsWith('#invoice-')); await p.click('.head [data-name=collect]'); await p.fill('#d-amt', '30'); await p.click('#d-save'); assert.match(await p.textContent('#d-err'), /more than/); await p.fill('#d-amt', '10'); await ok(p); await shot(p, 'invoice');
    assert.equal(await nr(() => B.owed), 14.6); await sound(p, 'part paid');
    await p.evaluate(() => { window.print = () => { window.__printed = $('paper').innerText; }; }); await p.click('.head [data-do=print]'); assert.match(await nr(() => __printed), /INV-0001[\s\S]*Still to pay/); assert.match(await nr(() => __printed), /<i>Nour & Sons<\/i>/);
    await p.click('.head [data-name=credit]'); await p.fill('#d-r0', '1'); await ok(p); await sound(p, 'credit'); assert.equal(await nr(() => lv(S.items.find(i => i.sku === '978')).hand), 4);
    // the till
    await go(p, 'pos'); await p.fill('#posq', '978'); await p.press('#posq', 'Enter'); await p.click('.tile:has-text("Box")'); await p.fill('#c-paid', '20'); await p.click('#cgo'); assert.match(await p.textContent('#toast'), /customer first/); await p.fill('#c-paid', '50'); await shot(p, 'pos'); await p.click('#cgo'); await p.waitForSelector('#d-text'); assert.match(await p.textContent('#form h2'), /20/); await shot(p, 'receipt'); await p.click('[data-do=shut]'); await sound(p, 'till');
    assert.equal(await nr(() => lv(S.items.find(i => i.name === 'Emma')).hand), 2); assert.equal(await nr(() => lv(S.items.find(i => i.name === 'Mug')).hand), 4);
    // buying what ran low
    await D('reorder'); await p.click('#form [data-name=po]'); await p.fill('#d-ship', '2'); await shot(p, 'dlg-po'); await ok(p); await p.click('.head [data-name=receive]'); await ok(p); await p.click('.head [data-name=paySup]'); await ok(p); await sound(p, 'purchase'); assert.equal(await nr(() => B.owing), 0);
    await D('expense'); await p.fill('#d-amt', '7.5'); await ok(p); await D('till'); await p.fill('#d-n', '100'); await ok(p); await sound(p, 'expense and count');
    // it is really stored: reload, and a second tab
    const sum = () => JSON.stringify([B.cash, B.stockValue, B.owed, S.items.length, S.offers.length, B.orders.size]), before = await nr(sum);
    await p.reload(); await p.waitForFunction(() => mode === 'live'); assert.equal(await nr(sum), before, 'same after a reload');
    const q = await open(null, p.context()); assert.equal(await q.evaluate(sum), before, 'same in a second tab');
    await Promise.all([p, q].map((t, i) => t.evaluate(i => Store.add({ kind: 'exp', cat: 'Other', amt: i + 1, acc: 'cash', note: 'tab' }), i))); await p.waitForTimeout(150); assert.equal(await nr(() => S.entries.filter(e => e.note === 'tab').length), 2); assert.equal(await q.evaluate(() => S.entries.filter(e => e.note === 'tab').length), 2); await p.reload(); await p.waitForFunction(() => mode === 'live'); assert.equal(await nr(() => S.entries.filter(e => e.note === 'tab').length), 2, 'both tabs were stored'); await q.close();
    // backup, erase, restore
    await go(p, 'setup'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.card [data-do=backup]')]), file = path.join(shots, 'backup.json'); await dl.saveAs(file); const full = await nr(sum);
    await nr(() => go('home')); await go(p, 'setup'); await p.click('[data-name=erase]'); await p.fill('#d-name', 'x'); await p.click('#d-save'); assert.match(await p.textContent('#d-err'), /does not match/); await p.fill('#d-name', '<i>Nour & Sons</i>'); await ok(p); await p.waitForFunction(() => mode === 'new'); await p.reload(); await p.waitForFunction(() => mode === 'new');
    await p.setInputFiles('#restore', file); await p.waitForSelector('#d-save'); await shot(p, 'dlg-restore'); await ok(p); await p.waitForFunction(() => mode === 'live'); assert.equal(await nr(sum), full, 'backup brings everything back'); await sound(p, 'restored');
    // the example never touches real records
    await nr(() => Do.demo()); await nr(() => Store.add({ kind: 'exp', cat: 'Other', amt: 999, acc: 'cash' })); await nr(() => Do.leaveDemo()); await p.waitForFunction(() => mode === 'live'); assert.equal(await nr(sum), full);
    // cancelling a whole order puts everything back
    await nr(() => go('order-' + [...B.orders.keys()][0])); await p.click('.head [data-name=voidOrder]'); await ok(p); await sound(p, 'cancelled order'); await go(p, 'home'); await shot(p, 'home', { fullPage: true });
    const [csv] = await Promise.all([p.waitForEvent('download'), (async () => { await go(p, 'items'); await p.click('[data-do=csv]'); })()]); await csv.saveAs(path.join(shots, 'items.csv')); assert.match(fs.readFileSync(path.join(shots, 'items.csv'), 'utf8'), /Emma,Novels/);
  }

  if (part === 'claude') {
    const p = await open({ viewport: { width: 1200, height: 800 } }); await p.fill('#w-name', 'Shop'); await p.click('[data-do=createShop]'); await p.waitForFunction(() => mode === 'live');
    await p.evaluate(() => Open('item')); await p.fill('#d-name', 'Emma'); await p.fill('#d-price', '10'); await p.fill('#d-cost', '4'); await p.fill('#d-oq', '5'); await ok(p);
    await go(p, 'pos'); await p.click('.tile'); await p.click('#cgo'); await p.waitForSelector('#d-text'); await p.click('#form [data-do=print]'); assert.match(await p.evaluate(() => __file.data), /INV-0001/); await p.click('[data-do=shut]'); await sound(p, 'claude'); assert.equal(await p.evaluate(() => Object.keys(__store).filter(k => k.startsWith('ledger')).length), 1);
    await go(p, 'setup'); await p.click('.card [data-do=backup]'); assert.equal(await p.evaluate(() => JSON.parse(__file.data).entries.length), 4);
  }
  console.log(part, errs.length ? errs : 'OK'); if (errs.length) process.exitCode = 1; await br.close(); server.close();
})().catch(e => { console.error(part, 'FAILED', e.message, (e.stack.match(/ui\.test\.js:\d+/) || [''])[0]); process.exit(1); });
