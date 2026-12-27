/* Shared pieces: safe HTML, formatting, menu, tables, record pages, printing. */
const $ = id => document.getElementById(id);
/* H`...` escapes everything put into it, unless that is itself H output */
const raw = h => ({ h }), str = v => v == null || v === false ? '' : Array.isArray(v) ? v.map(str).join('') : typeof v === 'object' && 'h' in v ? v.h : String(v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const H = (s, ...v) => raw(s.reduce((a, x, i) => a + x + (i < v.length ? str(v[i]) : ''), ''));
const show = (el, t) => { el.innerHTML = str(t); };
const { ymd, addDays, rnd, sum } = Core;

const TYPES = { book: 'Book', gift: 'Gift', set: 'Gift box', service: 'Service' };
const ACC = { cash: 'Cash drawer', bank: 'Bank and card', wallet: 'Mobile wallet' };
const CHAN = { shop: 'In the shop', instagram: 'Instagram', whatsapp: 'WhatsApp', website: 'Website', phone: 'Phone', event: 'Fair or event' };
const GROUPS = { Retail: 'Retail', VIP: 'VIP', Business: 'Business' };
const KINDS = { percent: 'Percentage off', amount: 'Amount off', bxgy: 'Buy some, get some free', delivery: 'Free delivery' };
const COSTS = ['Rent', 'Wages', 'Internet and phone', 'Electricity and water', 'Packaging', 'Delivery', 'Marketing', 'Card and bank fees', 'Equipment', 'Other', Core.TAXCAT];

let fmt, fmtKey; const money = x => { const c = S.settings?.currency || 'USD'; if (fmtKey !== c) { fmtKey = c; fmt = new Intl.NumberFormat('en', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' }); } return fmt.format(rnd(x || 0, dec())).replace('-', '−'); };
const day = d => { if (!d) return ''; const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
const longDay = d => { const [y, m, x] = d.split('-').map(Number); return new Date(y, m - 1, x).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };
const plural = (n, w, many) => n + ' ' + (n === 1 ? w : many || w + 's');
const byName = (a, b) => a.name.localeCompare(b.name), newest = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at;
const has = (q, ...t) => { const s = t.join(' ').toLowerCase(); return q.trim().toLowerCase().split(/\s+/).every(w => s.includes(w)); };
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : NaN; };
const who = id => Cus.get(id)?.name || 'Walk-in customer';
const lv = p => Core.levels(B, p), stocked = p => p.type === 'book' || p.type === 'gift';
const costOf = p => p.type === 'set' ? sum(p.parts || [], x => x.q * (B.stock.get(x.p)?.avg || 0)) : p.type === 'service' ? 0 : B.stock.get(p.id)?.avg || 0;
const low = p => !p.off && stocked(p) && p.min > 0 && lv(p).free <= p.min, toOrder = p => low(p) && lv(p).free + lv(p).incoming <= p.min;
const taxOf = p => +Cat.get(p.cat)?.tax || 0;
const offerNow = o => Core.offerState(o, today(), B.usesOf[o.id]?.n || 0);

const ICON = { home: 'M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6', pos: 'M4 4h16v10H4zM8 20h8M12 14v6M8 8h4', orders: 'M7 3h10l3 4v14H4V7zM4 7h16M9 11a3 3 0 006 0', invoices: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', shipments: 'M2 6h12v11H2zM14 10h4l4 4v3h-8M6 20a2 2 0 100-4 2 2 0 000 4M18 20a2 2 0 100-4 2 2 0 000 4', customers: 'M9 11a4 4 0 100-8 4 4 0 000 8M2 21c0-4 3-6 7-6s7 2 7 6M16 3.500a4 4 0 010 7M18 15c3 .5 4 3 4 6', items: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10', categories: 'M3 5h7l2 3h9v11H3z', movements: 'M4 8h15l-4-4M20 16H5l4 4', offers: 'M3 12V4h8l10 10-8 8zM7.500 8.500h.01', purchases: 'M3 4h3l2 12h11l2-8H7M9 20h.01M18 20h.01', suppliers: 'M3 21V9l6 4V9l6 4V4h6v17zM8 17h.01M13 17h.01M18 17h.01', money: 'M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6M6 9.500h.01M18 14.500h.01', reports: 'M4 20V4M4 20h17M8 16v-5M13 16V7M18 16v-8', setup: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5M9 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5', help: 'M12 21a9 9 0 100-18 9 9 0 000 18M9.500 9.500a2.500 2.500 0 115 0c0 2-2.500 2-2.500 4M12 17h.01', menu: 'M4 6h16M4 12h16M4 18h16', plus: 'M12 5v14M5 12h14', search: 'M11 18a7 7 0 100-14 7 7 0 000 14M16 16l5 5' };
const Icon = n => raw(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`);
const NAV = [['', { home: 'Dashboard', pos: 'Point of sale' }], ['Sales', { orders: 'Sales orders', shipments: 'Shipments', invoices: 'Invoices', customers: 'Customers' }], ['Inventory', { items: 'Items', categories: 'Categories', movements: 'Stock movements' }], ['Marketing', { offers: 'Offers' }], ['Purchasing', { purchases: 'Purchase orders', suppliers: 'Suppliers' }], ['Finance', { money: 'Money', reports: 'Reports' }], ['', { setup: 'Settings', help: 'How it works' }]];
const PARENT = { order: 'orders', edit: 'orders', shipment: 'shipments', invoice: 'invoices', customer: 'customers', item: 'items', offer: 'offers', purchase: 'purchases', supplier: 'suppliers' }, TITLE = Object.assign({}, ...NAV.map(g => g[1]));

const TONE = { Paid: 'ok', Delivered: 'ok', Received: 'ok', Active: 'ok', 'In stock': 'ok', Overdue: 'bad', 'Out of stock': 'bad', Unpaid: 'warn', 'Part paid': 'warn', 'To ship': 'warn', Low: 'warn', Packing: 'warn', 'Part shipped': 'warn', 'Not invoiced': 'warn', 'Part invoiced': 'warn', 'On order': 'info', Shipped: 'info', Scheduled: 'info' };
const Chip = t => { if (!t) return ''; t = t[0].toUpperCase() + t.slice(1); return H`<span class="chip ${TONE[t] || ''}">${t}</span>`; };
const Opts = (o, v) => Object.entries(o).map(([k, t]) => H`<option value="${k}" ${k === String(v ?? '') ? raw('selected') : ''}>${t}</option>`);
const Btn = (label, name, arg = '', cls = '', extra = '') => H`<button type="button" class="${cls}" data-do="open" data-name="${name}" data-arg="${arg}" data-x="${extra}">${label}</button>`;
const Kpis = l => H`<div class="kpis">${l.filter(Boolean).map(([t, v, s, bad]) => H`<div><span>${t}</span><b class="${bad ? 'bad' : ''}">${v}</b>${s && H`<small>${s}</small>`}</div>`)}</div>`;
const Facts = l => H`<dl class="facts">${l.filter(x => x && x[1] !== '' && x[1] != null && x[1] !== false).map(([k, v]) => H`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`;
const Card = (title, body, act, cls = '') => H`<section class="card ${cls}">${title && H`<div class="cardhead"><h2>${title}</h2>${act}</div>`}${body}</section>`;
const Head = (title, actions, crumb, chips) => H`<div class="head"><div>${crumb && H`<a class="crumb" href="#${crumb}">${TITLE[crumb]}</a>`}<h1>${title}${chips && H` <span class="chips">${chips}</span>`}</h1></div><div class="row">${actions}</div></div>`;
const Table = (cols, rows, cls = '') => H`<div class="scroll"><table class="stack ${cls}"><thead><tr>${cols.map(c => H`<th class="${c[2] || ''}">${c[0]}</th>`)}</tr></thead><tbody>${rows.map(r => H`<tr>${cols.map(c => H`<td class="${c[2] || ''}" data-l="${c[0]}">${c[1](r)}</td>`)}</tr>`)}</tbody></table></div>`;
const Chart = (items, label) => { const max = Math.max(1, ...items.map(i => i.v)); return H`<div class="chart" role="img" aria-label="${label}"><em>${money(max)}</em>${items.map(i => H`<span data-tip="${i.t}: ${money(i.v)}"><i style="height:${Math.max(0, i.v / max * 100)}%"></i></span>`)}</div><div class="ticks"><span>${items[0]?.t}</span>${items.length > 6 && H`<span>${items[Math.floor(items.length / 2)].t}</span>`}<span>${items.at(-1)?.t}</span></div>`; };
const Bars = (rows, f = money) => { const m = Math.max(1, ...rows.map(r => r.v)); return rows.length ? H`<div class="bars">${rows.map(r => H`<div><span>${r.t}${r.s && H` <span class="mute">${r.s}</span>`}</span><b>${f(r.v)}</b><i style="width:${Math.max(0, r.v / m * 100)}%"></i></div>`)}</div>` : H`<p class="mute">Nothing in this period.</p>`; };

/* ---------- lists: tabs, search, sorting, paging and CSV, the same everywhere ---------- */
const ui = { lists: {}, posQ: '', posCat: '', period: 'month', from: '', to: '', aud: 'all', moneyAcc: 'all' };
const Lists = {}, listState = k => ui.lists[k] ||= { q: '', tab: '', sort: -1, down: false, n: 50 };
/* spec: {find, tabs(), rows(), cols:[{t, c:cell, v:value for sorting and CSV, num}], href(r), empty} */
const ListFrame = (k, ph) => H`<section class="card list"><div class="bar"><div id="${k}-tabs" class="tabs"></div><div class="row"><input type="search" id="${k}-q" data-list="${k}" value="${listState(k).q}" placeholder="${ph}" aria-label="${ph}" autocomplete="off"><button data-do="csv" data-k="${k}">Export</button></div></div><div id="${k}-body"></div></section>`;
function listRows(k) {
  const L = Lists[k], s = listState(k), tabs = L.tabs?.() || {}, tab = tabs[s.tab] ? s.tab : Object.keys(tabs)[0];
  let rows = L.rows(); if (tab) rows = rows.filter(tabs[tab][1]); if (s.q.trim()) rows = rows.filter(r => has(s.q, L.find(r)));
  const c = L.cols[s.sort]; if (c) { const v = new Map(rows.map(r => [r, c.v(r)])); rows = [...rows].sort((a, b) => { const x = v.get(a), y = v.get(b), d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? '')); return s.down ? -d : d; }); }
  return { L, s, tabs, tab, rows };
}
function fillList(k) {
  const { L, s, tabs, tab, rows } = listRows(k), all = L.rows();
  show($(k + '-tabs'), Object.entries(tabs).map(([t, [label, f]]) => { const n = all.filter(f).length; return H`<button data-do="tab" data-k="${k}" data-v="${t}" aria-pressed="${t === tab}">${label} <i>${n}</i></button>`; }));
  show($(k + '-body'), rows.length ? H`<div class="scroll"><table class="stack hov"><thead><tr>${L.cols.map((c, i) => H`<th class="${c.num ? 'num' : ''}" ${s.sort === i ? raw(`aria-sort="${s.down ? 'descending' : 'ascending'}"`) : ''}><button data-do="sort" data-k="${k}" data-v="${i}">${c.t}</button></th>`)}</tr></thead><tbody>${rows.slice(0, s.n).map(r => H`<tr ${L.href ? H`data-go="${L.href(r)}"` : ''} class="${L.dim?.(r) ? 'dim' : ''}">${L.cols.map((c, i) => H`<td class="${c.num ? 'num' : ''}" data-l="${c.t}">${i || !L.href ? c.c ? c.c(r) : c.v(r) : H`<a href="#${L.href(r)}">${c.c ? c.c(r) : c.v(r)}</a>`}</td>`)}</tr>`)}</tbody></table></div><div class="pager"><span class="mute">${rows.length > s.n ? 'Showing ' + s.n + ' of ' + rows.length : plural(rows.length, 'record')}</span>${rows.length > s.n && H`<button data-do="moreRows" data-k="${k}">Show more</button>`}</div>`
    : H`<div class="empty">${all.length ? H`<p>Nothing matches.</p>` : L.empty}</div>`);
}
const csvCell = v => { v = v ?? ''; if (typeof v !== 'number' && /^[=+\-@\t]/.test(v)) v = "'" + v; v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const saveCsv = (name, rows) => saveFile(name + '-' + today() + '.csv', '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'text/csv');

/* ---------- item picker: type to find, Enter or tap to add ---------- */
const Picks = {}, Picker = (id, ph) => H`<div class="picker"><input id="${id}" type="search" data-pick="${id}" placeholder="${ph}" aria-label="${ph}" autocomplete="off"><div class="hits" id="${id}-hits"></div></div>`;
const findItems = (q, f = () => true) => { const code = q.trim().toLowerCase(), l = S.items.filter(p => !p.off && f(p)), exact = l.find(p => p.sku && p.sku.toLowerCase() === code); return exact ? [exact] : l.filter(p => has(q, p.name, p.author, p.sku, Cat.get(p.cat)?.name)).sort(byName); };
function fillPicker(id) { const q = $(id).value; show($(id + '-hits'), !q.trim() ? '' : (l => l.length ? l.slice(0, 7).map(p => { const n = lv(p).free; return H`<button type="button" data-do="picked" data-k="${id}" data-id="${p.id}"><span>${p.name}<small>${[p.author, p.sku].filter(Boolean).join(', ')}</small></span><span class="num">${money(Picks[id].cost ? p.cost : p.price)}<small>${n === Infinity ? 'service' : n + ' available'}</small></span></button>`; }) : H`<p>No item matches.</p>`)(findItems(q, Picks[id].only))); }

/* ---------- shell ---------- */
let page = 'home', arg = '', mounted = '';
function route() { const h = location.hash.slice(1), i = h.indexOf('-'), p = i < 0 ? h : h.slice(0, i); page = Views[p] ? p : 'home'; arg = i < 0 || page !== p ? '' : h.slice(i + 1); }
const go = h => { if (location.hash === '#' + h) draw(); else location.hash = '#' + h; };
function banner() {
  const last = ls.get('erp-backup'), due = mode === 'live' && place === 'browser' && S.entries.length + S.items.length > 15 && (!last || Core.daysBetween(last, today()) >= 7);
  show($('banner'), mode === 'demo' ? H`<span><b>Example data.</b> Made-up items and people. Try anything; nothing here is saved.</span><button data-do="leaveDemo">Close the example</button>`
    : stale && mode === 'live' ? H`<span>Can’t reach your saved data right now. What you see may be out of date.</span>`
    : due ? H`<span><b>${last ? 'Your last backup was ' + day(last) + '.' : 'You have no backup yet.'}</b> Your records are stored only in this browser, so keep a copy somewhere else.</span><button data-do="backup">Save a backup</button>` : '');
}
function draw() {
  route(); banner(); const open = mode === 'live' || mode === 'demo';
  document.body.classList.toggle('out', !open);
  if (!open) { if (mode !== 'wait' && !(mounted === mode && $('setup'))) { mounted = mode; show($('main'), Welcome()); } return; }
  const at = PARENT[page] || page, os = [...B.orders.values()], count = { orders: os.filter(o => o.toPack > 0).length, invoices: [...B.invoices.values()].filter(v => v.late).length, items: S.items.filter(toOrder).length }, why = { orders: 'to ship', invoices: 'overdue', items: 'to reorder' };
  const y = $('nav').scrollTop;
  show($('nav'), H`<a class="brand" href="#home"><span>${S.settings.name[0]}</span><b>${S.settings.name}</b></a>${NAV.map(([g, l]) => H`<div>${g && H`<p>${g}</p>`}${Object.entries(l).map(([k, t]) => H`<a href="#${k}" ${k === at ? raw('aria-current="page"') : ''}>${Icon(k)}<span>${t}</span>${count[k] > 0 && H`<i title="${count[k]} ${why[k]}">${count[k]}</i>`}</a>`)}</div>`)}`);
  $('nav').scrollTop = y;
  if (!$('gq')) show($('top'), H`<button class="icon" id="burger" data-do="menu" aria-label="Menu">${Icon('menu')}</button><div class="picker"><input id="gq" type="search" placeholder="Search items, customers, orders" aria-label="Search everything" autocomplete="off"><div class="hits" id="gq-hits"></div></div><div class="drop"><button class="main" id="newbtn" data-do="newMenu" aria-expanded="false">${Icon('plus')}<span>New</span></button><div id="newmenu" hidden><a href="#edit-new">Sales order</a>${Btn('Item', 'item')}${Btn('Customer', 'contact', 'customers')}${Btn('Offer', 'offer')}${Btn('Purchase order', 'po')}${Btn('Expense', 'expense')}</div></div>`);
  const key = page + '-' + arg;
  if (mounted !== key) { mounted = key; show($('main'), Views[page].frame(arg)); document.title = (TITLE[at] || 'Dashboard') + ' | ' + S.settings.name; }
  Views[page].fill?.(arg);
}
const rec = (map, id, f) => { const r = map.get(id); show($('v'), r ? f(r) : H`<div class="empty"><h2>This record is not here</h2><p>It may have been removed.</p></div>`); };
const V = () => H`<div id="v"></div>`;

let toastT; const toast = m => { const d = $('dlg'); (d.open ? d : document.body).append($('toast')); $('toast').textContent = m; $('toast').className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => $('toast').className = '', 4200); };
async function busy(b, f) { if (b?.disabled) return false; const h = b?.innerHTML; if (b) { b.disabled = true; b.textContent = 'Saving…'; } try { return await f(); } catch (e) { console.error(e); if ($('d-err')) $('d-err').textContent = whyNot(e); else toast(whyNot(e)); return false; } finally { if (b?.isConnected) { b.disabled = false; b.innerHTML = h; } } }

/* ---------- printed documents ---------- */
const PAPER = `.doc{font:14px/1.5 "IBM Plex Sans",system-ui,sans-serif;color:#17181c;background:#fff;padding:36px;max-width:800px;margin:auto}.doc h1{font-size:26px;margin:0;font-weight:600}.doc header,.doc .to{display:flex;justify-content:space-between;gap:24px;flex-wrap:wrap}.doc header{border-bottom:2px solid #17181c;padding-bottom:18px;margin-bottom:18px}.doc header>:last-child{text-align:right}.doc p{margin:0;white-space:pre-line}.doc table{width:100%;border-collapse:collapse;margin:22px 0 10px}.doc th{text-align:left;border-bottom:1px solid #17181c;padding:7px 6px;font-weight:600;font-size:13px}.doc td{border-bottom:1px solid #dcdde2;padding:8px 6px;vertical-align:top}.doc .r{text-align:right;white-space:nowrap}.doc .sums{margin-left:auto;width:min(100%,310px)}.doc .sums div{display:flex;justify-content:space-between;padding:4px 6px}.doc .sums .big{font-weight:700;font-size:17px;border-top:2px solid #17181c;margin-top:4px;padding-top:8px}.doc small{color:#5f636d;display:block;font-size:13px}.doc footer{margin-top:34px;color:#5f636d}`;
const Paper = ({ title, no, meta, label, to, cols, rows, sums, note }) => { const c = S.settings; return H`<div class="doc"><header><div><h1>${c.name}</h1><p>${[c.addr, c.phone, c.taxNo && 'Tax number ' + c.taxNo].filter(Boolean).join('\n')}</p></div><div><h1>${title}</h1><p>${no}</p></div></header><div class="to"><div><small>${label}</small><p>${to}</p></div><div>${meta.map(([k, v]) => v && H`<p>${k}: ${v}</p>`)}</div></div><table><thead><tr>${cols.map(([t, r]) => H`<th class="${r ? 'r' : ''}">${t}</th>`)}</tr></thead><tbody>${rows.map(r => H`<tr>${r.map((x, i) => H`<td class="${cols[i][1] ? 'r' : ''}">${x}</td>`)}</tr>`)}</tbody></table>${sums && H`<div class="sums">${sums.filter(Boolean).map(([k, v, big]) => H`<div class="${big ? 'big' : ''}"><span>${k}</span><span>${v}</span></div>`)}</div>`}${note && H`<p style="margin-top:20px">${note}</p>`}${c.foot && H`<footer><p>${c.foot}</p></footer>`}</div>`; };
const person = c => c ? [c.name, c.addr, c.phone].filter(Boolean).join('\n') : 'Walk-in customer';
const Docs = {
  invoice(id) { const v = B.invoices.get(id), o = v.so, listed = sum(v.lines, l => o.lines[l.i].price * l.q), off = rnd(listed - sum(v.lines, l => l.amt), dec()); return Paper({ title: 'Invoice', no: v.no, label: 'Billed to', to: person(Cus.get(o.cust)), meta: [['Date', longDay(v.date)], ['Due', longDay(v.due || v.date)], ['Order', o.no]], cols: [['Item'], ['Quantity', 1], ['Price', 1], ['Amount', 1]], rows: v.lines.map(l => { const x = o.lines[l.i]; return [x.n, l.q, money(x.price), money(x.price * l.q)]; }), sums: [['Items', money(listed)], off > 0 && ['Discounts', money(-off)], v.ship > 0 && ['Delivery', money(v.ship)], ['Total', money(v.total), 1], v.tax > 0 && ['Includes tax', money(v.tax)], v.credited > 0 && ['Credited', money(-v.credited)], v.paid - v.refunded > 0 && ['Paid', money(v.refunded - v.paid)], v.left > 0 && ['Still to pay', money(v.left)]] }); },
  shipment(id) { const s = B.shipments.get(id), o = s.so; return Paper({ title: 'Packing slip', no: s.no, label: 'Deliver to', to: person({ ...(Cus.get(o.cust) || { name: 'Walk-in customer' }), addr: s.addr || o.addr }), meta: [['Date', longDay(s.shipDate || s.date)], ['Order', o.no], ['Carrier', s.carrier], ['Tracking', s.tracking]], cols: [['Item'], ['Quantity', 1]], rows: s.lines.map(l => [o.lines[l.i].n, l.q]), note: o.note }); },
  purchase(id) { const o = B.pos.get(id); return Paper({ title: 'Purchase order', no: o.no, label: 'Supplier', to: person(Sup.get(o.sup)), meta: [['Date', longDay(o.date)], ['Expected', o.eta && longDay(o.eta)]], cols: [['Item'], ['Quantity', 1], ['Cost each', 1], ['Amount', 1]], rows: o.lines.map(l => [l.n, l.q, money(l.cost), money(l.q * l.cost)]), sums: [o.ship > 0 && ['Shipping', money(o.ship)], ['Total', money(o.total), 1]] }); }
};
function printDoc(kind, id, no) {
  const d = Docs[kind](id);
  if (place === 'claude') return saveFile(no + '.html', '<!DOCTYPE html><meta charset="utf-8"><title>' + no + '</title><style>' + PAPER + '</style>' + str(d), 'text/html');
  show($('paper'), d); const t = document.title; document.title = no; window.print(); document.title = t;
}
const PrintBtn = (kind, id, no) => H`<button data-do="print" data-k="${kind}" data-id="${id}" data-no="${no}">${place === 'claude' ? 'Save document' : 'Print or save PDF'}</button>`;

/* a WhatsApp link needs the full international number */
const waNumber = phone => { let p = String(phone || '').replace(/[^\d+]/g, ''); if (!p || mode === 'demo') return ''; if (p.startsWith('+')) return p.slice(1); if (p.startsWith('00')) return p.slice(2); const c = String(S.settings.dial || '').replace(/\D/g, ''); return c ? c + p.replace(/^0+/, '') : ''; };
const WaLink = (phone, text, label = 'WhatsApp') => { const n = waNumber(phone); return n && H`<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${n}?text=${encodeURIComponent(text)}">${label}</a>`; };
