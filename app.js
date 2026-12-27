/* Shell, storage and the pages. Dialogs live in dialogs.js; the sums live in core.js. */
const { ymd, addDays } = Core, $ = id => document.getElementById(id), today = () => ymd(new Date());
/* H`...` escapes everything put into it, unless that is itself H output */
const raw = h => ({ h }), str = v => v == null || v === false ? '' : Array.isArray(v) ? v.map(str).join('') : typeof v === 'object' && 'h' in v ? v.h : String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const H = (s, ...v) => raw(s.reduce((a, x, i) => a + x + (i < v.length ? str(v[i]) : ''), ''));
const show = (el, t) => { el.innerHTML = str(t); };
const TYPES = { book: 'Book', gift: 'Gift', set: 'Gift box', service: 'Service' };
const ACC = { cash: 'Cash drawer', bank: 'Bank and card', wallet: 'Mobile wallet' };
const CHAN = { shop: 'In the shop', instagram: 'Instagram', whatsapp: 'WhatsApp', website: 'Website', event: 'Fair or event' };
const STAGE = { new: 'To pack', packed: 'Packed', sent: 'Sent', done: 'Completed' }, NEXT = { new: 'packed', packed: 'sent', sent: 'done' }, NEXTLABEL = { new: 'Mark packed', packed: 'Mark sent', sent: 'Mark delivered' };
const COSTS = ['Rent', 'Wages', 'Internet and phone', 'Electricity and water', 'Packaging', 'Delivery', 'Marketing', 'Card and bank fees', 'Equipment', 'Other', Core.TAXCAT];

let mode = 'wait', DB = null, files = null, B = null, stale = false;
let S = { settings: null, products: [], customers: [], suppliers: [], entries: [] };
let P = new Map(), C = new Map(), V = new Map(), Eby = new Map();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dec = () => S.settings?.dec ?? 2;
const money = x => { const n = Core.rnd(x || 0, dec()) || 0; try { return new Intl.NumberFormat('en', { style: 'currency', currency: S.settings?.currency || 'USD', currencyDisplay: 'narrowSymbol' }).format(n); } catch { return n.toFixed(dec()); } };
const day = d => { if (!d) return ''; const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const qtyOf = p => Core.onHand(B, p, P), isLow = p => p.min > 0 && !p.off && p.type !== 'set' && p.type !== 'service' && qtyOf(p) <= p.min;
let coming = {}; const toOrder = p => isLow(p) && qtyOf(p) + (coming[p.id] || 0) <= p.min;
const byName = (a, b) => a.name.localeCompare(b.name);
const has = (q, ...t) => { const s = t.join(' ').toLowerCase(); return q.toLowerCase().split(/\s+/).every(w => s.includes(w)); };

/* ---------- storage ----------
   products/customers/suppliers/config: one document each. Ledger: one document per day and device, {e:{id:entry}},
   so years of trading stay well inside the store's document limit and two devices never overwrite each other. */
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
let dev = ls.get('shop-device'); if (!dev) ls.set('shop-device', dev = uid());
const where = new Map(), sizes = new Map(), known = new Set(); let chain = Promise.resolve();
const queue = f => (chain = chain.then(f, f));
const clean = o => JSON.parse(JSON.stringify(o));
async function once(f) { try { return await f(); } catch (e) { if (e?.code !== 'unavailable') throw e; await new Promise(r => setTimeout(r, 400 + Math.random() * 600)); return f(); } }
function why(e) {
  return { invalid_argument: 'This was not saved. You need Editor access to this shop to change it.', quota_exceeded: 'This was not saved: the shop’s storage is full.', resource_exhausted: 'This was not saved: too many changes at once. Wait a few seconds and try again.' }[e?.code] || 'This was not saved. Check your connection and try again.';
}
/* show a change as soon as it is stored; the next snapshot replaces it with the stored copy */
const Local = {
  save(col, id, data) { if (col === 'config') S.settings = data; else S[col] = S[col].some(x => x.id === id) ? S[col].map(x => x.id === id ? data : x) : [...S[col], data]; if (mode === 'new') mode = 'live'; refresh(); },
  add(list, k) { const fresh = list.filter(e => !Eby.has(e.id)); if (k) for (const e of list) where.set(e.id, k); if (fresh.length) { S.entries = [...S.entries, ...fresh]; refresh(); } },
  patch(id, change) { S.entries = S.entries.map(e => e.id === id ? { ...e, ...change } : e); refresh(); }
};
const Store = {
  save(col, id, data) {
    data = clean({ ...data, id });
    if (mode === 'demo') { Local.save(col, id, data); return Promise.resolve(); }
    return queue(async () => { await once(() => DB.doc(col + '/' + id).set(data)); Local.save(col, id, data); });
  },
  add(list) {
    list = [list].flat().map((e, i) => clean({ id: uid() + i, at: Date.now() + i, date: today(), ...e }));
    if (mode === 'demo') { Local.add(list); return Promise.resolve(list); }
    return queue(async () => {
      let n = 0, k; do k = today() + '~' + dev + '~' + n++; while ((sizes.get(k) || 0) > 220);
      let ref = DB.doc('ledger/' + k); const body = { e: Object.fromEntries(list.map(e => [e.id, e])) };
      if (!known.has(k)) {
        const s = await once(() => ref.get());
        if (s.exists) known.add(k); else if (s.metadata.fromCache) { k += '~' + uid(); ref = DB.doc('ledger/' + k); }
      }
      await once(() => known.has(k) ? ref.update(body) : ref.set(body)); known.add(k); Local.add(list, k); return list;
    });
  },
  patch(id, change) {
    change = clean(change); if (mode === 'demo') { Local.patch(id, change); return Promise.resolve(); }
    return queue(async () => { await once(() => DB.doc('ledger/' + where.get(id)).update({ e: { [id]: change } })); Local.patch(id, change); });
  }
};
function refresh() {
  P = new Map(S.products.map(p => [p.id, p])); C = new Map(S.customers.map(c => [c.id, c])); V = new Map(S.suppliers.map(c => [c.id, c])); Eby = new Map(S.entries.map(e => [e.id, e]));
  B = Core.replay(S.products, S.entries, dec());
  coming = {}; for (const o of B.pos.values()) if (!o.void && o.status === 'ordered') for (const l of o.lines) coming[l.p] = (coming[l.p] || 0) + l.q;
  draw();
}
let subs = [];
function listen() {
  const got = new Set(), need = ['config', 'products', 'customers', 'suppliers', 'ledger'];
  const timer = setTimeout(() => { stale = true; banner(); if (mode === 'wait') show($('main'), H`<div class="wait"><h1>Still trying to reach your shop</h1><p>Check your connection. This page opens by itself as soon as the data arrives.</p></div>`); }, 10000);
  for (const col of need) subs.push(DB.collection(col).onSnapshot(snap => {
    if (mode === 'demo') return;
    if (col === 'config') S.settings = snap.docs.find(d => d.id === 'shop')?.data() || null;
    else if (col === 'ledger') { S.entries = []; where.clear(); for (const d of snap.docs) { const e = d.data().e || {}, ids = Object.keys(e); sizes.set(d.id, ids.length); known.add(d.id); for (const i of ids) { where.set(i, d.id); S.entries.push(e[i]); } } }
    else S[col] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    if (!snap.metadata.fromCache || snap.size) got.add(col);
    if (!snap.metadata.fromCache) { got.add(col + '!'); if (need.every(c => got.has(c + '!'))) { clearTimeout(timer); stale = false; } }
    if (need.every(c => got.has(c)) || mode === 'live') { if (mode === 'wait') { mode = S.settings ? 'live' : got.has('config!') ? 'new' : 'wait'; } else if (mode === 'new' && S.settings) mode = 'live'; if (mode !== 'wait') refresh(); }
  }, e => { clearTimeout(timer); if (mode === 'demo') return; mode = 'off'; draw(e); }));
  subs.push(() => clearTimeout(timer));
}
async function start() {
  if (!window.claude?.use) { mode = 'off'; return draw(); }
  claude.use('downloads').then(d => { files = d; });
  const slow = setTimeout(() => { if (mode === 'wait') show($('main'), H`<div class="wait"><h1>Still opening your shop</h1><p>This can take up to a minute. You can look around an example meanwhile.</p><p style="margin-top:16px"><button data-do="demo">Look around an example</button></p></div>`); }, 9000);
  DB = await claude.use('db'); clearTimeout(slow);
  if (mode === 'demo') return;
  if (!DB) { mode = 'off'; return draw(); }
  listen();
}
function enterDemo() { subs.forEach(f => f()); subs = []; stale = false; mode = 'demo'; const d = makeDemo(); S = clean(d); basket = freshBasket(); basket.lines = [{ p: 'p4', q: 1 }, { p: 'p15', q: 1 }]; location.hash = '#home'; refresh(); scrollTo(0, 0); }

/* ---------- shell ---------- */
const PAGES = { home: 'Today', sell: 'Sell', orders: 'Sales and orders', stock: 'Stock', buying: 'Buying', people: 'Customers', money: 'Money', reports: 'Reports', guide: 'How it works', shop: 'Shop details' };
let page = 'home', mounted = '';
const pageOf = () => { const h = location.hash.slice(1); return PAGES[h] ? h : 'home'; };
const ui = { stockQ: '', stockF: 'all', ordersF: 'open', ordersQ: '', buyF: 'orders', peopleQ: '', moneyF: 'all', sellQ: '', sellF: 'all', from: '', to: '', period: 'month', more: 60 };
function banner() {
  show($('banner'), mode === 'demo' ? H`<span>Example shop with made-up products and people. Try anything; nothing here is saved.</span><button data-do="leaveDemo">Leave the example</button>` : stale && mode === 'live' ? H`<span>Can’t reach your saved data right now. What you see may be out of date.</span>` : '');
}
function draw() {
  banner(); page = pageOf();
  const open = mode === 'live' || mode === 'demo';
  $('nav').hidden = !open; document.body.style.display = open ? '' : 'block'; $('nav').style.display = open ? '' : 'none';
  if (!open) { if (mode !== 'wait' && !(mounted === mode && $('setup'))) { mounted = mode; show($('main'), Welcome(mode)); } return; }
  const pack = [...B.sales.values()].filter(s => !s.void && s.stage !== 'done').length, low = S.products.filter(toOrder).length;
  const cnt = { orders: pack, stock: low }, y = $('nav').scrollLeft;
  show($('nav'), H`<b>${S.settings.name}</b>${Object.entries(PAGES).map(([k, t]) => H`<a href="#${k}" ${k === 'guide' ? raw('class="low"') : ''} ${k === page ? raw('aria-current="page"') : ''}>${t}${cnt[k] ? H`<i title="${k === 'orders' ? 'orders to finish' : 'products to reorder'}">${cnt[k]}</i>` : ''}</a>`)}`);
  $('nav').scrollLeft = y;
  const v = Views[page];
  if (mounted !== page) { mounted = page; show($('main'), v.frame()); seeBasket.disconnect(); atBasket = false; if (page === 'sell') seeBasket.observe(document.querySelector('.basket')); }
  v.fill();
}
addEventListener('hashchange', () => { ui.more = 60; draw(); scrollTo(0, 0); document.querySelector('#nav [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); });

let toastT; const toast = m => { const d = $('dlg'); (d.open ? d : document.body).append($('toast')); $('toast').textContent = m; $('toast').className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => $('toast').className = '', 4200); };
async function busy(btn, f) { if (btn?.disabled) return; const t = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; } try { return await f(); } catch (e) { console.error(e); if ($('d-err')) $('d-err').textContent = why(e); else toast(why(e)); return false; } finally { if (btn?.isConnected) { btn.disabled = false; btn.textContent = t; } } }

/* ---------- pieces ---------- */
const hue = p => [...(p.id + p.name)].reduce((a, c) => (a * 131 + c.charCodeAt(0)) % 10007, 7) % 6;
const Art = p => p.type === 'book' ? H`<span class="art c${hue(p)}">${p.name}<small>${p.author}</small></span>` : H`<span class="art ${p.type} c${hue(p)}"><span>${p.name}</span></span>`;
const Pills = (key, opts) => H`<div class="pills">${Object.entries(opts).map(([k, t]) => H`<button data-do="pill" data-key="${key}" data-v="${k}" aria-pressed="${ui[key] === k}">${t}</button>`)}</div>`;
const Chart = (items, label) => { const max = Math.max(1, ...items.map(i => i.v)); return H`<div class="chart" role="img" aria-label="${label}"><em>${money(max)}</em>${items.map(i => H`<span data-tip="${i.t}: ${money(i.v)}"><i style="height:${Math.max(0, i.v / max * 100)}%"></i></span>`)}</div><div class="ticks"><span>${items[0]?.t}</span>${items.length > 6 && H`<span>${items[Math.floor(items.length / 2)].t}</span>`}<span>${items.at(-1)?.t}</span></div>`; };
const Bars = (rows, f = money) => { const m = Math.max(1, ...rows.map(r => r.v)); return H`<div class="bars">${rows.map(r => H`<div><span>${r.t}${r.s && H` <span class="mute small">${r.s}</span>`}</span><b>${f(r.v)}</b><i style="width:${Math.max(0, r.v / m * 100)}%"></i></div>`)}</div>`; };
const More = n => n > ui.more && H`<p style="margin-top:16px"><button data-do="more">Show more (${n - ui.more} left)</button></p>`;
const Opts = (o, v) => Object.entries(o).map(([k, t]) => H`<option value="${k}" ${k === String(v ?? '') ? raw('selected') : ''}>${t}</option>`);
const who = s => C.get(s.cust)?.name || 'Walk-in customer';
const search = (id, key, ph) => H`<input id="${id}" class="grow" type="search" data-q="${key}" value="${ui[key]}" placeholder="${ph}" aria-label="${ph}" autocomplete="off">`;

/* ---------- till ---------- */
const freshBasket = () => ({ lines: [], cust: '', channel: 'shop', disc: '', ship: '', acc: 'cash', paid: '', deliver: false, addr: '', note: '' });
let basket = freshBasket(); try { basket = { ...basket, ...JSON.parse(ls.get('shop-basket') || '{}') }; } catch {}
const taxOf = p => +(p.type === 'book' ? S.settings.taxBook : S.settings.taxGift) || 0;
const basketSale = () => {
  const lines = basket.lines.filter(l => P.has(l.p)).map(l => { const p = P.get(l.p); return { p: p.id, n: p.name, t: p.type, q: l.q, price: l.price ?? p.price, tax: taxOf(p), ...(p.type === 'set' ? { parts: p.parts } : {}) }; });
  const gross = lines.reduce((a, l) => a + l.q * l.price, 0), d = String(basket.disc || '').trim();
  const disc = Core.rnd(Math.max(0, d.endsWith('%') ? gross * Math.min(100, parseFloat(d) || 0) / 100 : +d || 0), dec());
  const s = { lines, disc: Math.min(disc, Core.rnd(gross, dec())), ship: Math.max(0, +basket.ship || 0) }, t = Core.saleTotals(s, dec());
  const paid = basket.paid === '' ? t.total : Math.max(0, +basket.paid || 0);
  return { ...s, t, paid: Math.min(paid, t.total), change: Math.max(0, Core.rnd(paid - t.total, dec())) };
};
let atBasket = false; const seeBasket = new IntersectionObserver(l => { atBasket = l.at(-1).isIntersecting; if ($('jump')) $('jump').hidden = atBasket || !basket.lines.length; });
const keepBasket = () => { if (mode === 'live') ls.set('shop-basket', JSON.stringify(basket)); };
function addToBasket(id) { const l = basket.lines.find(x => x.p === id); l ? l.q++ : basket.lines.push({ p: id, q: 1 }); const p = P.get(id); if (basket.lines.find(x => x.p === id).q > qtyOf(p)) toast('That is more ' + p.name + ' than the stock count shows.'); drawBasket(); }
function drawBasket() {
  if (!$('blines')) return;
  const s = basketSale();
  show($('blines'), s.lines.length ? s.lines.map(l => H`<div class="bl"><span>${l.n}</span><b class="num">${money(l.q * l.price)}</b><div class="qty"><button data-do="qty" data-id="${l.p}" data-n="-1" aria-label="One less ${l.n}">−</button><input id="q-${l.p}" inputmode="numeric" value="${l.q}" data-qty="${l.p}" aria-label="Quantity of ${l.n}"><button data-do="qty" data-id="${l.p}" data-n="1" aria-label="One more ${l.n}">+</button></div><label class="small" style="width:96px"><input id="pr-${l.p}" inputmode="decimal" value="${l.price}" data-price="${l.p}" aria-label="Price each for ${l.n}"></label></div>`) : H`<p class="mute">Tap a product, or scan a barcode into the search box.</p>`);
  drawTotals(); keepBasket();
}
function drawTotals() {
  const s = basketSale(), left = Core.rnd(s.t.total - s.paid, dec());
  show($('btot'), H`${s.disc > 0 && H`<span>Discount</span><span class="num">−${money(s.disc)}</span>`}${s.ship > 0 && H`<span>Delivery</span><span class="num">${money(s.ship)}</span>`}${s.t.tax > 0 && H`<span class="mute">Includes tax</span><span class="num mute">${money(s.t.tax)}</span>`}<span class="big">Total</span><span class="big num">${money(s.t.total)}</span>${s.change > 0 && H`<b>Change to give</b><b class="num">${money(s.change)}</b>`}${left > 0 && s.lines.length > 0 && H`<b class="bad">Still to pay</b><b class="bad num">${money(left)}</b>`}`);
  $('bgo').disabled = !s.lines.length;
  const n = s.lines.reduce((a, l) => a + l.q, 0); $('jump').hidden = !n || atBasket; show($('jump'), H`<span>Go to basket, ${plural(n, 'item')}</span><span>${money(s.t.total)}</span>`);
}
function fillShelf() {
  const q = ui.sellQ.trim(), list = S.products.filter(p => !p.off && (ui.sellF === 'all' || p.type === ui.sellF) && (!q || has(q, p.name, p.author, p.code, p.cat))).sort(byName);
  show($('shelf'), list.length ? list.slice(0, 80).map(p => { const n = qtyOf(p); return H`<button class="item" data-do="pickItem" data-id="${p.id}">${Art(p)}<span class="p">${money(p.price)}</span><span class="small ${n <= 0 ? 'low' : 'mute'}">${n === Infinity ? 'Service' : n > 0 ? n + ' in stock' : 'None in stock'}</span></button>`; }) : H`<div class="empty" style="grid-column:1/-1"><p>${S.products.length ? 'No product matches that search.' : 'Add your first products and they appear here, ready to sell.'}</p><button data-do="open" data-name="product">Add a product</button></div>`);
}

/* ---------- pages ---------- */
const range = () => {
  const t = today(), [y, m] = t.split('-').map(Number), f = (a, b) => ymd(new Date(a, b, 1)), l = (a, b) => ymd(new Date(a, b, 0));
  return { month: [f(y, m - 1), t], last: [f(y, m - 2), l(y, m - 1)], d90: [addDays(t, -89), t], year: [y + '-01-01', t], all: ['', '9999'], custom: [ui.from || f(y, m - 1), ui.to || t] }[ui.period];
};
const Views = {
  home: {
    frame: () => H`<div id="v"></div>`,
    fill() {
      const t = today(), m = Core.profit(B, t.slice(0, 8) + '01', t), d = Core.profit(B, t, t), sales = [...B.sales.values()].filter(s => !s.void);
      const pack = sales.filter(s => s.stage === 'new'), way = sales.filter(s => s.stage === 'packed' || s.stage === 'sent'), low = S.products.filter(toOrder), owe = sales.filter(s => s.due > 0), pay = [...B.pos.values()].filter(o => o.due > 0), come = [...B.pos.values()].filter(o => !o.void && o.status === 'ordered' && o.eta && o.eta < t);
      const lastTill = S.entries.filter(e => e.kind === 'till' && !e.void).map(e => e.date).sort().at(-1);
      const todo = [
        pack.length && ['Pack ' + plural(pack.length, 'order'), pack.slice(0, 3).map(who).join(', '), 'goOrders', 'See orders'],
        way.length && [plural(way.length, 'order') + ' on the way', 'Mark them delivered when they arrive', 'goOrders', 'See orders'],
        low.length && ['Reorder ' + plural(low.length, 'product'), low.slice(0, 3).map(p => p.name).join(', ') + (low.length > 3 ? ' and more' : ''), 'goReorder', 'Reorder'],
        come.length && [plural(come.length, 'delivery').replace('deliverys', 'deliveries') + ' late', come.map(o => V.get(o.sup)?.name).join(', '), 'goBuying', 'See buying'],
        owe.length && ['Collect ' + money(B.owed) + ' from customers', [...new Set(owe.map(who))].slice(0, 3).join(', '), 'goOwed', 'See who'],
        pay.length && ['Pay suppliers ' + money(pay.reduce((a, o) => a + o.due, 0)), [...new Set(pay.map(o => V.get(o.sup)?.name))].join(', '), 'goBuying', 'See orders'],
        sales.length && lastTill !== t && ['Count the cash drawer', 'There should be ' + money(B.cash.cash) + ' in it', 'openTill', 'Count']].filter(Boolean);
      const days = Object.entries(Core.daily(B, addDays(t, -29), t)).map(([k, v]) => ({ t: day(k), v }));
      const best = Core.sellers(B, addDays(t, -29), t).filter(x => x.q > 0).sort((a, b) => b.q - a.q).slice(0, 5);
      show($('v'), !S.products.length ? H`<div class="empty"><h1>${S.settings.name} is ready</h1><p>Start with what you sell. Add products one by one, or paste a whole list from a spreadsheet.</p><div class="row"><button class="main" data-do="open" data-name="product">Add a product</button><button data-do="open" data-name="import">Paste a list</button></div><p class="mute">Then record the money you started with, so the cash and profit figures are right from day one.</p><button data-do="open" data-name="owner">Add starting money</button></div>`
      : H`<section class="today"><div class="head" style="margin:0"><h1>${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h1><button class="main" data-do="goSell">New sale</button></div>
        <div class="figs"><div><span>Sold today</span><b>${money(d.taken)}</b><small>${plural(d.count, 'sale')}</small></div><div><span>Profit this month</span><b>${money(m.net)}</b><small>from ${money(m.revenue)} of sales</small></div><div><span>Money you have</span><b>${money(B.cashAll)}</b><small>${money(B.cash.cash)} of it in the drawer</small></div><div><span>Stock on the shelves</span><b>${money(B.stockValue)}</b><small>at what you paid for it</small></div></div>
        ${Chart(days, 'Sales per day over the last 30 days')}</section>
        <div class="two"><section><h2>To do</h2>${todo.length ? H`<ul class="todo">${todo.map(([a, b, act, l]) => H`<li><span><b>${a}</b><span class="mute">${b}</span></span><button data-do="${act}">${l}</button></li>`)}</ul>` : H`<p class="mute">Nothing waiting. All orders are out and stock is healthy.</p>`}</section>
        <section><h2>Best sellers, last 30 days</h2>${best.length ? H`<ul class="todo">${best.map(x => { const p = P.get(x.p) || { id: x.p, name: x.n, type: x.t }; return H`<li><span class="row" style="flex-wrap:nowrap"><span class="mini">${Art(p)}</span><span><b>${x.n}</b><span class="mute">${p.author || p.cat}</span></span></span><b class="num">${x.q} sold</b></li>`; })}</ul>` : H`<p class="mute">Your first sales will show up here.</p>`}</section></div>`);
    }
  },
  sell: {
    frame: () => H`<div class="head"><h1>Sell</h1></div><div class="till"><section><div class="row" style="margin-bottom:12px">${search('sellq', 'sellQ', 'Search title, author or barcode')}</div><div id="spills" style="margin-bottom:16px"></div><div class="shelf" id="shelf"></div></section>
      <section class="basket" aria-label="Basket"><div class="row between"><h2>Basket</h2><button class="link" data-do="clearBasket">Clear</button></div><div id="blines" class="lines"></div>
      <label>Customer<div class="row" style="flex-wrap:nowrap"><select id="bcust" data-b="cust"></select><button type="button" data-do="open" data-name="contact" data-arg="customers">New</button></div></label>
      <div class="pair"><label>Where from<select id="bchan" data-b="channel">${Opts(CHAN, basket.channel)}</select></label><label>Discount<input id="bdisc" data-b="disc" value="${basket.disc}" placeholder="5 or 10%"></label></div>
      <label class="check"><input type="checkbox" id="bdel" data-b="deliver" ${basket.deliver ? raw('checked') : ''}>Pack and deliver later</label>
      <div id="bdeliver" class="lines" ${basket.deliver ? '' : raw('hidden')}><label>Delivery address<textarea id="baddr" data-b="addr">${basket.addr}</textarea></label><label>Delivery charge<input id="bship" data-b="ship" inputmode="decimal" value="${basket.ship}" placeholder="0"></label></div>
      <label>Note or gift message<input id="bnote" data-b="note" value="${basket.note}"></label>
      <div class="pair"><label>Paid into<select id="bacc" data-b="acc">${Opts(ACC, basket.acc)}</select></label><label>Amount received<input id="bpaid" data-b="paid" inputmode="decimal" value="${basket.paid}" placeholder="Full amount"></label></div>
      <div class="pay"><div class="sum" id="btot"></div><button class="main" id="bgo" data-do="finishSale">Finish sale</button></div></section></div><button class="main" id="jump" data-do="jump" hidden></button>`,
    fill() { show($('spills'), Pills('sellF', { all: 'All', book: 'Books', gift: 'Gifts', set: 'Gift boxes', service: 'Services' })); fillShelf(); show($('bcust'), H`<option value="">Walk-in customer</option>${[...S.customers].sort(byName).map(c => H`<option value="${c.id}">${c.name}</option>`)}`); $('bcust').value = basket.cust; if (!$('blines').contains(document.activeElement)) drawBasket(); }
  },
  orders: {
    frame: () => H`<div class="head"><h1>Sales and orders</h1><button class="main" data-do="goSell">New sale</button></div><div class="row" style="margin-bottom:14px"><div id="pl"></div>${search('oq', 'ordersQ', 'Search number, customer or product')}</div><div id="v"></div>`,
    fill() {
      show($('pl'), Pills('ordersF', { open: 'To finish', owed: 'Not fully paid', all: 'All sales' }));
      const q = ui.ordersQ.trim(), list = [...B.sales.values()].filter(s => (ui.ordersF === 'open' ? !s.void && s.stage !== 'done' : ui.ordersF === 'owed' ? s.due > 0 : true) && (!q || has(q, s.no, who(s), s.lines.map(l => l.n).join(' ')))).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at);
      show($('v'), list.length ? H`<table class="stack"><thead><tr><th>Sale</th><th>Items</th><th>Status</th><th class="num">Total</th><th class="num">Owed</th><th></th></tr></thead><tbody>${list.slice(0, ui.more).map(s => H`<tr class="go ${s.void ? 'void' : ''}" data-do="open" data-name="sale" data-arg="${s.id}"><td><button class="link">${who(s)}</button><small>${s.no}, ${day(s.date)}, ${CHAN[s.channel]}</small></td><td data-l="Items">${s.lines.map(l => (l.q > 1 ? l.q + ' × ' : '') + l.n).join(', ')}</td><td data-l="Status">${s.void ? 'Cancelled' : H`<span class="tag ${s.stage === 'new' ? 'hot' : ''}">${STAGE[s.stage]}</span>`}</td><td class="num" data-l="Total">${money(s.total - s.back)}</td><td class="num ${s.due > 0 ? 'bad' : ''}" data-l="Owed">${s.due > 0 ? money(s.due) : ''}</td><td>${!s.void && NEXT[s.stage] ? H`<button data-do="nextStage" data-id="${s.id}">${NEXTLABEL[s.stage]}</button>` : ''}</td></tr>`)}</tbody></table>${More(list.length)}` : H`<div class="empty"><p>${ui.ordersF === 'open' ? 'No orders waiting to be packed or delivered.' : ui.ordersF === 'owed' ? 'Everyone has paid in full.' : 'No sales match.'}</p></div>`);
    }
  },
  stock: {
    frame: () => H`<div class="head"><h1>Stock</h1><div class="row"><button data-do="open" data-name="import">Paste a list</button><button data-do="open" data-name="countAll">Count stock</button><button class="main" data-do="open" data-name="product">Add product</button></div></div><div class="row" style="margin-bottom:14px"><div id="pl"></div>${search('sq', 'stockQ', 'Search title, author or barcode')}</div><div id="v"></div>`,
    fill() {
      show($('pl'), Pills('stockF', { all: 'All', low: 'Running low', book: 'Books', gift: 'Gifts', set: 'Gift boxes', off: 'Retired' }));
      const f = ui.stockF, q = ui.stockQ.trim(), list = S.products.filter(p => (f === 'off' ? p.off : !p.off && (f === 'all' || (f === 'low' ? isLow(p) : p.type === f))) && (!q || has(q, p.name, p.author, p.code, p.cat))).sort(byName);
      show($('v'), list.length ? H`${f === 'low' && H`<p style="margin-bottom:14px"><button class="main" data-do="goReorder">Order these from suppliers</button></p>`}<table class="stack"><thead><tr><th>Product</th><th>Category</th><th class="num">In stock</th><th class="num">Cost each</th><th class="num">Price</th><th class="num">Margin</th><th></th></tr></thead><tbody>${list.slice(0, ui.more).map(p => { const n = qtyOf(p), c = costOf(p), net = p.price / (1 + taxOf(p) / 100); return H`<tr class="go" data-do="open" data-name="item" data-arg="${p.id}"><td><span class="row" style="flex-wrap:nowrap;align-items:start"><span class="mini">${Art(p)}</span><span><button class="link">${p.name}</button><small>${[p.author, p.code].filter(Boolean).join(', ')}</small></span></span></td><td data-l="Category">${p.cat || TYPES[p.type]}</td><td class="num ${isLow(p) || n < 0 ? 'bad' : ''}" data-l="In stock">${n === Infinity ? '' : n}${isLow(p) ? ' (low)' : ''}</td><td class="num" data-l="Cost each">${p.type === 'service' ? '' : money(c)}</td><td class="num" data-l="Price">${money(p.price)}</td><td class="num" data-l="Margin">${net && p.type !== 'service' ? Math.round((net - c) / net * 100) + '%' : ''}</td><td>${p.type === 'book' || p.type === 'gift' ? H`<button data-do="open" data-name="adjust" data-arg="${p.id}">Correct</button>` : ''}</td></tr>`; })}</tbody></table>${More(list.length)}` : H`<div class="empty"><p>${f === 'low' ? 'Nothing is running low.' : S.products.length ? 'No product matches.' : 'No products yet. Add one, or paste a list from a spreadsheet.'}</p></div>`);
    }
  },
  buying: {
    frame: () => H`<div class="head"><h1>Buying</h1><div class="row"><button data-do="open" data-name="contact" data-arg="suppliers">Add supplier</button><button class="main" data-do="open" data-name="po">New supplier order</button></div></div><div id="pl" style="margin-bottom:14px"></div><div id="v"></div>`,
    fill() {
      const low = S.products.filter(toOrder);
      show($('pl'), Pills('buyF', { orders: 'Orders', reorder: 'Reorder' + (low.length ? ' (' + low.length + ')' : ''), suppliers: 'Suppliers' }));
      if (ui.buyF === 'reorder') {
        const groups = Map.groupBy ? Map.groupBy(low, p => V.has(p.sup) ? p.sup : '') : low.reduce((m, p) => m.set(V.has(p.sup) ? p.sup : '', [...(m.get(p.sup) || []), p]), new Map());
        return show($('v'), low.length ? [...groups].map(([s, ps]) => H`<section style="margin-bottom:32px"><div class="row between"><h2>${V.get(s)?.name || 'No supplier chosen'}</h2><button class="main" data-do="reorder" data-id="${s}">Order these</button></div><table class="stack"><thead><tr><th>Product</th><th class="num">In stock</th><th class="num">Reorder at</th><th class="num">On its way</th></tr></thead><tbody>${ps.map(p => H`<tr><td>${p.name}</td><td class="num bad" data-l="In stock">${qtyOf(p)}</td><td class="num" data-l="Reorder at">${p.min}</td><td class="num" data-l="On its way">${coming[p.id] || 0}</td></tr>`)}</tbody></table></section>`) : H`<div class="empty"><p>Nothing needs reordering. A product appears here when its stock falls to its reorder level.</p></div>`);
      }
      if (ui.buyF === 'suppliers') return show($('v'), S.suppliers.length ? H`<table class="stack"><thead><tr><th>Supplier</th><th>Phone</th><th class="num">Bought so far</th><th class="num">You owe</th></tr></thead><tbody>${[...S.suppliers].sort(byName).map(s => { const os = [...B.pos.values()].filter(o => o.sup === s.id && !o.void); return H`<tr class="go" data-do="open" data-name="contact" data-arg="suppliers" data-id="${s.id}"><td><button class="link">${s.name}</button><small>${s.note}</small></td><td data-l="Phone">${s.phone}</td><td class="num" data-l="Bought so far">${money(os.filter(o => o.status === 'received').reduce((a, o) => a + o.total, 0))}</td><td class="num" data-l="You owe">${money(os.reduce((a, o) => a + Math.max(0, o.due), 0))}</td></tr>`; })}</tbody></table>` : H`<div class="empty"><p>No suppliers yet. Add the wholesalers and makers you buy from.</p></div>`);
      const list = [...B.pos.values()].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at);
      show($('v'), list.length ? H`<table class="stack"><thead><tr><th>Supplier</th><th>Items</th><th>Status</th><th class="num">Total</th><th class="num">You owe</th><th></th></tr></thead><tbody>${list.slice(0, ui.more).map(o => H`<tr class="go ${o.status === 'cancelled' ? 'void' : ''}" data-do="open" data-name="poView" data-arg="${o.id}"><td><button class="link">${V.get(o.sup)?.name || 'Supplier'}</button><small>${o.no}, ${day(o.date)}</small></td><td data-l="Items">${plural(o.lines.reduce((a, l) => a + l.q, 0), 'unit')} of ${plural(o.lines.length, 'product')}</td><td data-l="Status">${o.status === 'received' ? 'Received ' + day(o.recv) : o.status === 'cancelled' ? 'Cancelled' : H`<span class="tag hot">On its way</span>${o.eta && H`<small>due ${day(o.eta)}</small>`}`}</td><td class="num" data-l="Total">${money(o.total)}</td><td class="num ${o.due > 0 ? 'bad' : ''}" data-l="You owe">${o.due > 0 ? money(o.due) : ''}</td><td>${o.status === 'ordered' ? H`<button data-do="open" data-name="receive" data-arg="${o.id}">Receive</button>` : o.due > 0 ? H`<button data-do="open" data-name="pay" data-arg="${o.id}">Pay</button>` : ''}</td></tr>`)}</tbody></table>${More(list.length)}` : H`<div class="empty"><p>No supplier orders yet. Create one when you buy stock; receiving it updates your shelves and costs.</p></div>`);
    }
  },
  people: {
    frame: () => H`<div class="head"><h1>Customers</h1><button class="main" data-do="open" data-name="contact" data-arg="customers">Add customer</button></div><div class="row" style="margin-bottom:14px">${search('pq', 'peopleQ', 'Search name or phone')}</div><div id="v"></div>`,
    fill() {
      const q = ui.peopleQ.trim(), m = new Map(); for (const s of B.sales.values()) if (s.cust && !s.void) { const x = m.get(s.cust) || { n: 0, t: 0, due: 0, last: '' }; x.n++; x.t += s.total - s.back; x.due += s.due; if (s.date > x.last) x.last = s.date; m.set(s.cust, x); }
      const list = S.customers.filter(c => !q || has(q, c.name, c.phone, c.email)).map(c => ({ c, ...(m.get(c.id) || { n: 0, t: 0, due: 0, last: '' }) })).sort((a, b) => b.t - a.t);
      show($('v'), list.length ? H`<table class="stack"><thead><tr><th>Customer</th><th>Phone</th><th class="num">Purchases</th><th class="num">Spent</th><th>Last visit</th><th class="num">Owes</th></tr></thead><tbody>${list.slice(0, ui.more).map(x => H`<tr class="go" data-do="open" data-name="person" data-arg="${x.c.id}"><td><button class="link">${x.c.name}</button><small>${x.c.note}</small></td><td data-l="Phone">${x.c.phone}</td><td class="num" data-l="Purchases">${x.n}</td><td class="num" data-l="Spent">${money(x.t)}</td><td data-l="Last visit">${day(x.last)}</td><td class="num ${x.due > 0 ? 'bad' : ''}" data-l="Owes">${x.due > 0 ? money(x.due) : ''}</td></tr>`)}</tbody></table>${More(list.length)}` : H`<div class="empty"><p>${q ? 'No customer matches.' : 'No customers yet. Add regulars, schools and anyone who orders online or buys on credit.'}</p></div>`);
    }
  },
  money: {
    frame: () => H`<div class="head"><h1>Money</h1><div class="row"><button data-do="open" data-name="till">Count cash</button><button data-do="open" data-name="transfer">Move money</button><button data-do="open" data-name="owner">Owner’s money</button><button class="main" data-do="open" data-name="expense">Add expense</button></div></div><div id="v"></div>`,
    fill() {
      const all = { all: 'Everything', cash: ACC.cash, bank: ACC.bank, wallet: ACC.wallet, exp: 'Expenses' };
      const list = B.money.filter(m => ui.moneyF === 'all' || (ui.moneyF === 'exp' ? m.kind === 'exp' : m.acc === ui.moneyF)).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at);
      show($('v'), H`<div class="figs">${Object.entries(ACC).map(([k, t]) => H`<div><span>${t}</span><b>${money(B.cash[k])}</b></div>`)}</div>
        <h2>What the business is worth today</h2><table class="stmt" style="margin:8px 0 34px"><tbody><tr><td>Money in all accounts</td><td class="num">${money(B.cashAll)}</td></tr><tr><td>Stock, at cost</td><td class="num">${money(B.stockValue)}</td></tr><tr><td>Customers owe you</td><td class="num">${money(B.owed)}</td></tr><tr><td>${B.owing < 0 ? 'Paid ahead to suppliers' : 'You owe suppliers'}</td><td class="num">${B.owing > 0 ? '−' : ''}${money(Math.abs(B.owing))}</td></tr>${Math.abs(B.taxDue) > .004 && H`<tr><td>Sales tax to hand over</td><td class="num">${money(-B.taxDue)}</td></tr>`}<tr class="t"><td>Total</td><td class="num">${money(B.cashAll + B.stockValue + B.owed - B.owing - B.taxDue)}</td></tr></tbody></table>
        <h2 style="margin-bottom:8px">Money in and out</h2>${Pills('moneyF', all)}${list.length ? H`<table class="stack"><thead><tr><th>What</th><th>Date</th><th>Account</th><th class="num">Amount</th><th></th></tr></thead><tbody>${list.slice(0, ui.more).map(m => H`<tr><td>${m.label}</td><td data-l="Date">${day(m.date)}</td><td data-l="Account">${ACC[m.acc]}</td><td class="num" data-l="Amount">${m.amt > 0 ? '+' : ''}${money(m.amt)}</td><td>${m.kind === 'exp' ? H`<button class="link" data-do="open" data-name="expense" data-arg="${m.id}">Edit</button>` : m.ref ? H`<button class="link" data-do="open" data-name="${B.pos.has(m.ref) ? 'poView' : 'sale'}" data-arg="${m.ref}">Open</button>` : H`<button class="link danger" data-do="open" data-name="void" data-arg="${m.id}">Remove</button>`}</td></tr>`)}</tbody></table>${More(list.length)}` : H`<div class="empty"><p>Nothing here yet.</p></div>`}`);
    }
  },
  reports: {
    frame: () => H`<div class="head"><h1>Reports</h1><div class="row"><button data-do="csv" data-v="sales">Sales CSV</button><button data-do="csv" data-v="stock">Stock CSV</button><button data-do="csv" data-v="money">Money CSV</button></div></div><div id="pl" style="margin-bottom:12px"></div><div id="cust" class="pair" style="max-width:420px;margin-bottom:12px" hidden><label>From<input type="date" id="rfrom" data-r="from"></label><label>To<input type="date" id="rto" data-r="to"></label></div><div id="v"></div>`,
    fill() {
      show($('pl'), Pills('period', { month: 'This month', last: 'Last month', d90: 'Last 90 days', year: 'This year', all: 'Since opening', custom: 'Choose dates' }));
      const [f, t] = range(); $('cust').hidden = ui.period !== 'custom'; if (ui.period === 'custom') { $('rfrom').value = f; $('rto').value = t; }
      const r = Core.profit(B, f, t), sold = Core.sellers(B, f, t), first = [...B.sales.values()].map(s => s.date).sort()[0];
      if (!first) return show($('v'), H`<div class="empty"><p>Reports fill in after your first sale.</p></div>`);
      const a = f > first ? f : first, z = t < today() ? t : today(); let series = a <= z ? Object.entries(Core.daily(B, a, z)) : [];
      if (series.length > 62) { const m = {}; for (const [d, v] of series) m[d.slice(0, 7)] = (m[d.slice(0, 7)] || 0) + v; series = Object.entries(m).map(([k, v]) => ({ t: new Date(k + '-15T12:00').toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }), v })); } else series = series.map(([k, v]) => ({ t: day(k), v }));
      const grp = (key, val) => { const m = new Map(); return { add(k, v) { m.set(k, (m.get(k) || 0) + v); return this; }, rows: () => [...m].map(([t, v]) => ({ t, v })).filter(r => r.v > 0).sort((a, b) => b.v - a.v) }; };
      const cats = grp(), chans = grp(), peeps = grp();
      for (const x of sold) cats.add(P.get(x.p)?.cat || TYPES[x.t] || 'Other', x.net);
      for (const s of B.sales.values()) if (!s.void && s.date >= f && s.date <= t) { chans.add(CHAN[s.channel], s.total - s.back); if (s.cust) peeps.add(who(s), s.total - s.back); }
      const slowFrom = addDays(today(), -60), slow = S.products.filter(p => !p.off && (p.type === 'book' || p.type === 'gift') && qtyOf(p) > 0 && (B.stock.get(p.id).last || p.made || '') < slowFrom).map(p => ({ t: p.name, s: plural(qtyOf(p), 'copy').replace('copys', 'copies').replace(/cop(y|ies)/, p.type === 'book' ? '$&' : 'left'), v: qtyOf(p) * B.stock.get(p.id).avg })).sort((a, b) => b.v - a.v).slice(0, 8);
      const L = (t, v, c = '') => H`<tr class="${c}"><td>${t}</td><td class="num">${v < 0 ? '−' : ''}${money(Math.abs(v))}</td></tr>`;
      show($('v'), H`<section>${series.length ? Chart(series, 'Sales over the period') : H`<p class="mute">No sales in these dates.</p>`}</section>
        <div class="two"><section><h2>Profit and loss</h2><table class="stmt"><tbody>${L('Sales' + (r.tax ? ', without tax' : ''), r.sales)}${r.returns > 0 && L('Returns', -r.returns, 'in')}${L('Cost of what you sold', -r.cogs)}${L('Gross profit', r.gross, 't')}${Object.entries(r.exp).sort((a, b) => b[1] - a[1]).map(([k, v]) => L(k, -v, 'in'))}${Math.abs(r.loss) > .004 && L('Lost or damaged stock', -r.loss, 'in')}${Math.abs(r.till) > .004 && L('Cash count differences', r.till, 'in')}${L(r.net < 0 ? 'Loss' : 'Net profit', r.net, 't')}</tbody></table><p class="mute" style="margin-top:10px">${plural(r.count, 'sale')}, ${money(r.count ? r.taken / r.count : 0)} on average. Gross margin ${r.revenue ? Math.round(r.gross / r.revenue * 100) : 0}%.${r.tax ? ' Sales tax collected: ' + money(r.tax) + '.' : ''}</p></section>
        <section><h2>Most profitable products</h2>${Bars(sold.map(x => ({ t: x.n, s: x.q + ' sold', v: x.net - x.cost })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 8))}</section>
        <section><h2>Sales by category</h2>${Bars(cats.rows().slice(0, 10))}</section><section><h2>Where sales come from</h2>${Bars(chans.rows())}</section>
        <section><h2>Top customers</h2>${peeps.rows().length ? Bars(peeps.rows().slice(0, 8)) : H`<p class="mute">Choose a customer at the till to see this.</p>`}</section>
        <section><h2>Not sold in 60 days</h2>${slow.length ? H`<p class="mute" style="margin-bottom:10px">Money sitting on the shelf. Consider a discount or a gift box.</p>${Bars(slow)}` : H`<p class="mute">Everything in stock has sold in the last 60 days.</p>`}</section></div>`);
    }
  },
  guide: {
    frame: () => H`<h1>How it works</h1><p style="max-width:66ch;margin-top:10px">Eight parts share one set of books. You record each thing that happens once, and stock, money, debts and profit all update from it.</p>
      <h2 style="margin-top:32px">What one sale changes</h2><ol class="flow"><li><b>Sell</b>Two books and a mug leave the shop</li><li><b>Stock</b>Three items come off the shelf count</li><li><b>Money</b>The payment lands in the drawer, bank or wallet</li><li><b>Customers</b>Their history and any unpaid amount update</li><li><b>Orders</b>If it needs delivery, it joins the packing list</li><li><b>Buying</b>Anything now low joins the reorder list</li><li><b>Reports</b>Profit counts the sale minus what the items cost you</li></ol>
      <h2>The parts</h2><div class="mods">${[['sell', 'Sell', 'The till. Books, gifts, gift boxes and wrapping; barcode search, discounts, part payments and gift messages.'], ['orders', 'Sales and orders', 'Every sale, plus online orders from packing to delivery. Returns, refunds, late payments and receipts.'], ['stock', 'Stock', 'Product list with live counts and average cost. Gift boxes use up the items inside them. Corrections for damage or counting.'], ['buying', 'Buying', 'Suppliers, orders to them, receiving, and what you owe. Shipping is spread over the items, so costs are true.'], ['people', 'Customers', 'Contact details, buying history and who still owes you.'], ['money', 'Money', 'Cash drawer, bank and mobile wallet. Expenses, owner’s money, and daily cash counts that show shortages.'], ['reports', 'Reports', 'Profit and loss, best and slowest products, sales by category and channel, and files for your accountant.'], ['shop', 'Shop details', 'Name, currency, tax rates and backups.']].map(([k, t, d]) => H`<div><h3><a href="#${k}">${t}</a></h3><p>${d}</p></div>`)}</div>
      <h2>A routine that keeps the numbers right</h2><div class="mods"><div><h3>Every day</h3><p>Ring up every sale. Move orders along as you pack and send them. Count the cash drawer at closing.</p></div><div><h3>Every week</h3><p>Look at the reorder list and order from suppliers. Record expenses while you still have the receipts. Chase unpaid sales.</p></div><div><h3>Every month</h3><p>Read the profit and loss. Count one shelf and correct the stock. Discount what has not sold in 60 days. Save a backup.</p></div></div>
      <h2>What it leaves out</h2><p style="max-width:66ch;margin-top:8px">No payroll (record wages as an expense), no card terminal connection, no automatic website orders, and no official tax invoices or filings. Ask your accountant what your country requires for those.</p>`, fill() {}
  },
  shop: {
    frame: () => H`<h1>Shop details</h1><form id="shopform" class="grid" style="max-width:680px;margin:20px 0 36px"><label class="wide">Shop name<input id="sname" value="${S.settings.name}"></label><label>Currency<select id="scur">${currencies(S.settings.currency)}</select></label><label>Tax on books, %<input id="stb" inputmode="decimal" value="${S.settings.taxBook || 0}"></label><label>Tax on gifts and services, %<input id="stg" inputmode="decimal" value="${S.settings.taxGift || 0}"></label><label class="wide">Address and phone, shown on receipts<textarea id="sfoot">${S.settings.foot}</textarea></label><p class="wide mute small">Your prices are treated as already including tax. New rates apply to new sales only. Changing the currency relabels amounts; it does not convert them.</p><div class="wide"><button class="main" data-do="saveShop">Save details</button></div></form>
      <h2>Backup</h2><p style="max-width:62ch;margin:8px 0 14px">Save a full copy of your shop to your device. Restoring adds back anything missing and leaves existing records as they are.</p><div class="row"><button data-do="backup">Save a backup</button><label class="btn" style="display:inline-flex;align-items:center;color:inherit;border-radius:8px">Restore from a file<input type="file" id="restore" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;min-height:1px;padding:0"></label></div>
      <h2 style="margin-top:36px">Working with someone else</h2><p style="max-width:62ch;margin-top:8px">The shop’s data opens only for you and people you share this page with as Editor. Anyone with a lower level sees an empty shop. Editors can see and change everything, including money.</p>`, fill() {}
  }
};
const costOf = p => p.type === 'set' ? (p.parts || []).reduce((a, x) => a + x.q * (B.stock.get(x.p)?.avg || 0), 0) : p.type === 'service' ? 0 : B.stock.get(p.id)?.avg || 0;
const currencies = v => { let l; try { l = Intl.supportedValuesOf('currency'); } catch { l = ['USD', 'EUR', 'GBP', 'JOD', 'SAR', 'AED', 'EGP', 'KWD', 'QAR', 'BHD', 'OMR', 'TRY', 'INR']; } const n = new Intl.DisplayNames('en', { type: 'currency' }); return l.map(c => [c, n.of(c)]).sort((a, b) => a[1].localeCompare(b[1])).map(([c, t]) => H`<option value="${c}" ${c === v ? raw('selected') : ''}>${t} (${c})</option>`); };
const decOf = c => new Intl.NumberFormat('en', { style: 'currency', currency: c }).resolvedOptions().maximumFractionDigits;
const Welcome = m => {
  const books = [['Emma', 'Jane Austen', 0], ['The Prophet', 'Kahlil Gibran', 1], ['Peter Pan', 'J. M. Barrie', 2], ['Dracula', 'Bram Stoker', 4], ['Jane Eyre', 'Charlotte Brontë', 3], ['', '', 0], ['Moby-Dick', 'Herman Melville', 1], ['', '', 4]];
  const art = ([n, a, c]) => n ? H`<span class="art c${c}">${n}</span>` : H`<span class="art gift c${c}"></span>`;
  return H`<div class="hero"><div><h1>Run your book and gift shop from one place</h1><p style="margin-top:12px;max-width:52ch">Sales, orders, stock, suppliers, customers and money, all in one set of books.</p>
    ${m === 'new' ? H`<form id="setup"><label>Shop name<input id="wname" autocomplete="organization"></label><label>Currency<select id="wcur">${currencies('USD')}</select></label><p id="werr" class="err"></p><div class="row"><button class="main" data-do="createShop">Open my shop</button><button data-do="demo" type="button">Look around an example</button></div></form>` : H`<div class="empty" id="setup"><p>Your own shop can’t be opened in this view. Open this page on claude.ai, signed in, to save your work. The example works anywhere.</p><button class="main" data-do="demo">Look around an example</button></div>`}</div>
    <div class="board" aria-hidden="true"><div class="shelf">${books.slice(0, 4).map(art)}</div><div class="shelf">${books.slice(4).map(art)}</div><div style="height:26px"></div></div></div>`;
};

/* ---------- actions ---------- */
const Do = {
  pill(b) { ui[b.dataset.key] = b.dataset.v; ui.more = 60; Views[page].fill(); document.querySelector(`[data-key="${b.dataset.key}"][data-v="${b.dataset.v}"]`)?.focus(); },
  more() { ui.more += 100; Views[page].fill(); },
  demo: enterDemo, leaveDemo() { S = { settings: null, products: [], customers: [], suppliers: [], entries: [] }; basket = freshBasket(); mounted = ''; location.hash = '#home'; mode = DB ? 'wait' : 'off'; if (DB) { show($('main'), H`<div class="wait"><h1>Opening your shop</h1></div>`); draw(); listen(); } else draw(); scrollTo(0, 0); },
  jump() { document.querySelector('.basket').scrollIntoView({ block: 'start' }); },
  goSell() { location.hash = '#sell'; }, goOrders() { ui.ordersF = 'open'; location.hash = '#orders'; }, goOwed() { ui.ordersF = 'owed'; location.hash = '#orders'; },
  goReorder() { ui.buyF = 'reorder'; location.hash = '#buying'; draw(); }, goBuying() { ui.buyF = 'orders'; location.hash = '#buying'; }, openTill() { Open('till'); },
  open(b) { Open(b.dataset.name, b.dataset.arg, b.dataset.id); },
  pickItem(b) { addToBasket(b.dataset.id); },
  qty(b) { const l = basket.lines.find(x => x.p === b.dataset.id); l.q += +b.dataset.n; if (l.q < 1) basket.lines = basket.lines.filter(x => x !== l); drawBasket(); },
  clearBasket() { basket = freshBasket(); keepBasket(); mounted = ''; draw(); },
  nextStage(b) { const s = B.sales.get(b.dataset.id); busy(b, () => Store.patch(s.id, { stage: NEXT[s.stage] })); },
  reorder(b) { Open('po', '', b.dataset.id || 'none'); },
  async finishSale(b) {
    const s = basketSale(); if (!s.lines.length) return;
    if (s.paid < s.t.total && !basket.cust) return toast('Choose the customer first, so you know who owes the rest.');
    if (basket.deliver && !basket.cust) return toast('Choose the customer this delivery is for.');
    const e = { kind: 'sale', no: Core.nextNo(S.entries, 'sale', 'S-'), cust: basket.cust, channel: basket.channel, lines: s.lines, disc: s.disc, ship: basket.deliver ? s.ship : 0, paid: s.paid, acc: basket.acc, stage: basket.deliver ? 'new' : 'done', addr: basket.deliver ? basket.addr : '', note: basket.note };
    const r = await busy(b, () => Store.add(e)); if (!r) return;
    basket = { ...freshBasket(), channel: basket.channel, acc: basket.acc }; keepBasket(); mounted = ''; draw(); Open('receipt', r[0].id, s.change || '');
  },
  async createShop(b) {
    const name = $('wname').value.trim(), currency = $('wcur').value; if (!name) { $('werr').textContent = 'Give your shop a name first.'; return $('wname').focus(); }
    await busy(b, () => Store.save('config', 'shop', { name, currency, dec: decOf(currency), taxBook: 0, taxGift: 0, foot: '' }));
  },
  async saveShop(b) {
    const name = $('sname').value.trim(), currency = $('scur').value, r = x => Math.min(100, Math.max(0, +$(x).value || 0)); if (!name) return toast('The shop needs a name.');
    if (await busy(b, () => Store.save('config', 'shop', { ...S.settings, name, currency, dec: decOf(currency), taxBook: r('stb'), taxGift: r('stg'), foot: $('sfoot').value })) !== false) toast('Shop details saved.');
  },
  backup() { saveFile('shop-backup-' + today() + '.json', JSON.stringify({ app: 'bookshop-erp', v: 1, saved: today(), ...S })); },
  csv(b) {
    const cell = v => { v = v ?? ''; if (typeof v !== 'number' && /^[=+\-@\t]/.test(v)) v = "'" + v; v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, n = x => Core.rnd(x, dec()), [f, t] = range(), k = b.dataset.v;
    const rows = k === 'sales' ? [['Date', 'Number', 'Customer', 'Channel', 'Product', 'Quantity', 'Paid for line', 'Tax in it', 'Cost', 'Status'], ...[...B.sales.values()].filter(s => s.date >= f && s.date <= t).flatMap(s => s.lines.map((l, i) => [s.date, s.no, who(s), CHAN[s.channel], l.n, l.q, n(l.paid), n(l.taxAmt), n(l.cost || 0), s.void ? 'Cancelled' : s.returned[i] ? 'Returned ' + s.returned[i] : STAGE[s.stage]]))]
      : k === 'stock' ? [['Code', 'Name', 'Author', 'Type', 'Category', 'In stock', 'Reorder at', 'Average cost', 'Price', 'Stock value'], ...S.products.map(p => { const q = qtyOf(p), c = costOf(p), real = p.type === 'book' || p.type === 'gift'; return [p.code, p.name, p.author, TYPES[p.type], p.cat, q === Infinity ? '' : q, p.min || '', n(c), p.price, real ? n(q * c) : '']; })]
      : [['Date', 'What', 'Account', 'Amount'], ...B.money.filter(m => m.date >= f && m.date <= t).sort((a, b) => a.date < b.date ? -1 : 1).map(m => [m.date, m.label, ACC[m.acc], n(m.amt)])];
    saveFile(k + '-' + today() + '.csv', '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n'));
  }
};
async function saveFile(filename, data) { if (!files) return toast('Saving files works when you open this page signed in on claude.ai.'); try { await files.save({ filename, data }); } catch (e) { console.error(e); toast('The file was not saved.'); } }
async function restoreFile(f) {
  let d; try { d = JSON.parse(await f.text()); } catch {} if (d?.app !== 'bookshop-erp' || !Array.isArray(d.entries)) return toast('That file is not a backup from this app.');
  let n = 0; toast('Restoring…');
  try {
    for (const c of ['products', 'customers', 'suppliers']) for (const x of d[c] || []) if (x?.id && !S[c].some(y => y.id === x.id)) { await Store.save(c, x.id, x); n++; }
    const miss = d.entries.filter(e => e?.id && e.kind && !Eby.has(e.id)); for (let i = 0; i < miss.length; i += 150) await Store.add(miss.slice(i, i + 150)); n += miss.length;
    toast(n ? plural(n, 'record') + ' restored.' : 'Nothing was missing. Your shop already has everything in that file.');
  } catch (e) { console.error(e); toast('Restore stopped partway. Choose the same file again to finish it.'); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; if (b.tagName !== 'A') e.preventDefault(); (Do[b.dataset.do] || DDo[b.dataset.do])?.(b, e); });
document.addEventListener('submit', e => e.preventDefault());
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.q) { ui[d.q] = t.value; ui.more = 60; if (d.q === 'sellQ') fillShelf(); else Views[page].fill(); }
  else if (d.b) { basket[d.b] = t.type === 'checkbox' ? t.checked : t.value; if (d.b === 'deliver') { $('bdeliver').hidden = !t.checked; if (!t.checked) { basket.ship = ''; $('bship').value = ''; } } if (d.b === 'cust' && !basket.addr && C.get(t.value)?.addr) { basket.addr = C.get(t.value).addr; $('baddr').value = basket.addr; } drawTotals(); keepBasket(); }
  else if (d.price) { const l = basket.lines.find(x => x.p === d.price); if (t.value !== '' && +t.value >= 0) l.price = +t.value; drawTotals(); keepBasket(); }
  else if (d.qty) { const l = basket.lines.find(x => x.p === d.qty), n = Math.floor(+t.value); if (n >= 1) l.q = n; drawTotals(); keepBasket(); }
});
document.addEventListener('change', e => { const t = e.target; if (t.dataset.price || t.dataset.qty) drawBasket(); if (t.dataset.r) { ui[t.dataset.r] = t.value; Views.reports.fill(); } if (t.id === 'restore' && t.files[0]) { restoreFile(t.files[0]); t.value = ''; } });
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'sellq') { const q = ui.sellQ.trim().toLowerCase(), l = S.products.filter(p => !p.off), hit = l.find(p => p.code && p.code.toLowerCase() === q) || (q && l.filter(p => has(q, p.name, p.author, p.code)).length === 1 && l.find(p => has(q, p.name, p.author, p.code))); e.preventDefault(); if (hit) { addToBasket(hit.id); ui.sellQ = e.target.value = ''; fillShelf(); } else toast('No single product matches that.'); }
  else if (e.target.id === 'wname') { e.preventDefault(); document.querySelector('[data-do=createShop]').click(); }
});
for (const ev of ['pointermove', 'pointerdown']) document.addEventListener(ev, e => { const s = e.target.closest?.('[data-tip]'), T = $('tip'); if (!s) return T.style.opacity = 0; T.textContent = s.dataset.tip; const r = s.getBoundingClientRect(), w = T.offsetWidth; T.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; T.style.top = r.top - 14 + 'px'; T.style.opacity = 1; }, { passive: true });
