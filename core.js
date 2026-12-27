/* The engine. No page code: stock, money, debts and profit are all worked out from the records below.

   Records people edit
   items      {id,type:book|gift|set|service,name,author,sku,cat,cost,price,min,sup,oq,oc,made,off,parts:[{p,q}]}
   categories {id,name,tax,note}           tax is a percentage already inside the price
   customers  {id,name,phone,email,addr,group,terms,note}
   suppliers  {id,name,phone,email,addr,note}
   offers     {id,name,kind:percent|amount|bxgy|delivery,value,buy,get,scope:all|cats|items,cats,items,min,code,group,channel,from,to,limit,paused}

   Ledger entries. Each has id, date (YYYY-MM-DD), at (ms); void:true removes it and everything that refers to it
   so    {no,cust,channel,status:draft|confirmed|closed,lines:[{p,n,t,q,price,tax,off,offer,amt,parts?}],offs:[{id,name,amt}],goods,disc,ship,total,tax,code,addr,note}
   shp   {no,ref:so,lines:[{i,q}],status:packing|shipped|delivered,shipDate,shipAt,carrier,tracking,addr}
   inv   {no,ref:so,lines:[{i,q,amt,tax}],ship,total,tax,due}
   pay   {ref:inv,amt,acc}
   ret   {no,ref:inv,lines:[{k,q,amt,tax}],restock,value,tax,refund,acc}      a credit note
   po    {no,sup,lines:[{p,n,q,cost}],ship,status:ordered|received|cancelled,recv,recvAt,eta}
   spay  {ref:po,amt,acc}     adj {p,q,reason}     exp {cat,amt,acc,note}
   own   {dir:in|out,amt,acc,note}     move {from,to,amt}     till {acc,expected,counted,diff} */
{
const TAXCAT = 'Sales tax payment';
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
const daysBetween = (a, b) => Math.round((Date.UTC(...b.split('-').map((x, i) => x - (i === 1))) - Date.UTC(...a.split('-').map((x, i) => x - (i === 1)))) / 864e5);
const rnd = (x, dec = 2) => { const f = 10 ** dec; return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f || 0; };
const sum = (list, f = x => x) => { let t = 0; for (const x of list) t += f(x); return t; };

/* ---------- offers ---------- */
function offerState(o, today, uses = 0) {
  if (o.paused) return 'paused';
  if (o.to && o.to < today) return 'ended';
  if (o.limit && uses >= o.limit) return 'used up';
  if (o.from && o.from > today) return 'scheduled';
  return 'active';
}
const covers = (o, item) => o.scope === 'all' || !o.scope || (o.scope === 'cats' ? (o.cats || []).includes(item.cat) : (o.items || []).includes(item.id));

/* Rules: each line gets at most one item offer; the whole order gets at most one order offer; free delivery can be added.
   A code the customer gives goes first, otherwise the biggest saving wins. A discount typed by hand comes last. */
function priceOrder({ lines, items, offers = [], uses = {}, code = '', group = '', channel = '', ship = 0, disc = 0, date, dec = 2 }) {
  const R = x => rnd(x, dec), want = code.trim().toLowerCase();
  const L = lines.map(l => ({ ...l, gross: R(l.q * l.price), off: 0, offer: '' }));
  const goods = R(sum(L, l => l.gross)), offs = [];
  let codeMsg = '';
  const fits = o => {
    const mine = o.code && o.code.toLowerCase() === want;
    if (o.code && !mine) return false;
    const st = offerState(o, date, uses[o.id] || 0);
    const no = st !== 'active' ? 'This code is ' + ({ paused: 'not active', scheduled: 'not active yet' }[st] || st) + '.'
      : o.group && o.group !== group ? 'This code is only for ' + o.group + ' customers.'
      : o.channel && o.channel !== channel ? 'This code does not apply to this sales channel.'
      : o.min && goods < o.min ? 'This code needs a bigger order.' : '';
    if (no) { if (mine) codeMsg = no; return false; }
    return true;
  };
  const ok = offers.filter(fits), byCode = o => o.code ? 1 : 0;
  const saving = o => {                       // what an item offer takes off each line it covers
    const on = L.filter(l => !l.offer && l.gross > 0 && items.has(l.p) && covers(o, items.get(l.p))), m = new Map();
    if (o.kind === 'percent') for (const l of on) m.set(l, R(l.gross * Math.min(100, o.value) / 100));
    if (o.kind === 'amount') for (const l of on) m.set(l, R(Math.min(l.price, o.value) * l.q));
    if (o.kind === 'bxgy') {
      const n = sum(on, l => l.q), size = (o.buy || 1) + (o.get || 1);
      let left = Math.floor(n / size) * (o.get || 1);
      if (left > 0) for (const l of [...on].sort((a, b) => a.price - b.price)) { const k = Math.min(left, l.q); m.set(l, R(k * l.price)); left -= k; }
    }
    return m;
  };
  const note = (o, amt) => { if (amt > 0) offs.push({ id: o.id, name: o.name, amt: R(amt) }); };
  const itemOffers = ok.filter(o => o.kind === 'bxgy' || (o.kind !== 'delivery' && o.scope && o.scope !== 'all'));
  while (itemOffers.length) {
    const ranked = itemOffers.map(o => { const m = saving(o); return { o, m, t: sum(m.values()) }; }).sort((a, b) => byCode(b.o) - byCode(a.o) || b.t - a.t), best = ranked[0];
    itemOffers.splice(itemOffers.indexOf(best.o), 1);
    if (best.t > 0) { for (const [l, v] of best.m) { l.off = v; l.offer = best.o.id; } note(best.o, best.t); }
  }
  const base = R(goods - sum(L, l => l.off));
  const whole = ok.filter(o => (o.kind === 'percent' || o.kind === 'amount') && (!o.scope || o.scope === 'all'))
    .map(o => ({ o, t: R(Math.min(base, o.kind === 'percent' ? base * Math.min(100, o.value) / 100 : o.value)) })).sort((a, b) => byCode(b.o) - byCode(a.o) || b.t - a.t)[0];
  if (whole) note(whole.o, whole.t);
  const orderOff = whole?.t || 0, free = ok.filter(o => o.kind === 'delivery').sort((a, b) => byCode(b) - byCode(a))[0];
  if (free && ship > 0) note(free, ship);
  const charge = free ? 0 : R(ship), manual = R(Math.min(Math.max(0, disc), base - orderOff)), pool = R(base - orderOff - manual);
  let left = pool, seen = 0;
  const net = sum(L, l => l.gross - l.off);
  for (const l of L) {                                // share order discounts over the lines, last line takes the rounding
    const x = l.gross - l.off; seen += x;
    l.amt = seen >= net - 1e-9 && x > 0 ? R(left) : net ? R(pool * x / net) : 0;
    left -= l.amt;
    l.taxAmt = R(l.amt * (l.tax || 0) / (100 + (l.tax || 0)));
  }
  if (want && !codeMsg && !ok.some(byCode)) codeMsg = 'No offer uses this code.';
  if (want && !codeMsg) codeMsg = offs.some(x => ok.find(o => o.id === x.id)?.code) ? 'ok' : 'The code is valid, but nothing in this order qualifies.';
  return { lines: L.map(({ gross, ...l }) => l), goods, offs, disc: manual, ship: charge, total: R(pool + charge), tax: R(sum(L, l => l.taxAmt)), codeMsg };
}

/* ---------- replaying the ledger ---------- */
function replay(items, entries, dec = 2, today = ymd(new Date())) {
  const R = x => rnd(x, dec), by = new Map(items.map(p => [p.id, p])), all = new Map(entries.map(e => [e.id, e]));
  const gone = e => !!e && (!!e.void || (!!e.ref && (!all.has(e.ref) || gone(all.get(e.ref)))));
  const live = entries.filter(e => !gone(e));
  const stock = new Map(), moves = [], orders = new Map(), invoices = new Map(), shipments = new Map(), pos = new Map();
  const cash = { cash: 0, bank: 0, wallet: 0 }, money = [], fixes = [], losses = [], rets = [], cogs = [];

  /* stock: quantity and moving average cost */
  const st = id => {
    if (!stock.has(id)) {
      const p = by.get(id) || {};
      stock.set(id, { q: p.oq || 0, avg: p.oc ?? p.cost ?? 0, reserved: 0, incoming: 0, sold: 0, last: '' });
      if (p.oq) moves.push({ p: id, date: p.made || '', q: p.oq, why: 'Opening stock', bal: p.oq, val: p.oq * (p.oc ?? p.cost ?? 0) });
    }
    return stock.get(id);
  };
  let opening = 0;
  for (const p of items) if (p.type !== 'set' && p.type !== 'service') { const s = st(p.id); opening += s.q * s.avg; }
  const put = (id, q, cost, date, why, ref) => {
    const s = st(id), nq = s.q + q;
    if (s.q < 0) { fixes.push({ date, amt: s.q * s.avg + q * cost - nq * cost }); s.avg = cost; }
    else if (nq) s.avg = (s.q * s.avg + q * cost) / nq;
    s.q = nq; moves.push({ p: id, date, q, why, ref, bal: nq, val: q * cost });
  };
  const take = (id, q, date, why, ref) => { const s = st(id); s.q -= q; moves.push({ p: id, date, q: -q, why, ref, bal: s.q, val: -q * s.avg }); return q * s.avg; };
  const flow = (e, acc, amt, label, ref) => { if (!amt) return; cash[acc] = (cash[acc] || 0) + amt; money.push({ id: e.id, kind: e.kind, date: e.date, at: e.at, acc, amt, label, ref }); };

  for (const e of entries) {
    const v = gone(e);
    if (e.kind === 'so') orders.set(e.id, { ...e, void: v, shps: [], invs: [], lines: e.lines.map(l => ({ ...l, shipped: 0, packing: 0, invoiced: 0, invAmt: 0, invTax: 0, back: 0, dropped: 0, cost: 0, bits: (l.parts || (l.t === 'service' ? [] : [{ p: l.p, q: 1 }])).map(x => ({ ...x, c: 0 })) })) });
    if (e.kind === 'po') { const s = sum(e.lines, l => l.q * l.cost); pos.set(e.id, { ...e, void: v, sub: R(s), total: R(s + (e.ship || 0)), paid: 0, pays: [] }); }
  }
  for (const e of entries) {
    const o = orders.get(e.ref);
    if (e.kind === 'inv' && o) {
      const v = { ...e, void: gone(e), so: o, paid: 0, credited: 0, refunded: 0, pays: [], rets: [], lines: e.lines.map(l => ({ ...l, back: 0, backAmt: 0, backTax: 0 })) };
      invoices.set(e.id, v);
      if (!v.void) { o.invs.push(v); for (const l of e.lines) { const x = o.lines[l.i]; x.invoiced += l.q; x.invAmt += l.amt; x.invTax += l.tax; } }
    }
    if (e.kind === 'shp' && o) {
      const v = { ...e, void: gone(e), so: o }; shipments.set(e.id, v);
      if (!v.void) { o.shps.push(v); if (e.status === 'packing') for (const l of e.lines) o.lines[l.i].packing += l.q; }
    }
  }
  const key = e => e.kind === 'po' ? [e.recv, e.recvAt] : e.kind === 'shp' ? [e.shipDate || e.date, e.shipAt || e.at] : [e.date, e.at];
  const goods = live.filter(e => (e.kind === 'shp' && e.status !== 'packing') || e.kind === 'ret' || e.kind === 'adj' || (e.kind === 'po' && e.status === 'received'))
    .map(e => ({ e, k: key(e) })).sort((a, b) => a.k[0] < b.k[0] ? -1 : a.k[0] > b.k[0] ? 1 : a.k[1] - b.k[1]);
  for (const { e, k: [date] } of goods) {
    if (e.kind === 'shp') {
      const o = orders.get(e.ref); let c = 0;
      for (const { i, q } of e.lines) {
        const l = o.lines[i];
        for (const b of l.bits) {
          const x = take(b.p, b.q * q, date, 'Shipped ' + o.no, 'order-' + o.id), s = st(b.p);
          b.c = (b.c * l.shipped + x / b.q) / (l.shipped + q); l.cost += x; c += x; s.sold += b.q * q; s.last = date;
        }
        l.shipped += q;
      }
      cogs.push({ date, amt: c }); shipments.get(e.id).cost = c;
    } else if (e.kind === 'ret') {
      const v = invoices.get(e.ref), o = v.so; let c = 0;
      const back = e.lines.map(({ k, q, amt, tax }) => {
        const il = v.lines[k], l = o.lines[il.i]; il.back += q; il.backAmt += amt; il.backTax += tax;
        const had = l.t === 'service' ? 0 : Math.min(q, l.shipped - l.back); l.back += had; if (l.t !== 'service') l.dropped += q - had;
        let x = 0;
        if (e.restock && had > 0) for (const b of l.bits) { put(b.p, b.q * had, b.c, date, 'Returned ' + e.no, 'invoice-' + v.id); x += b.q * had * b.c; }
        c += x; return { p: l.p, n: l.n, t: l.t, q, net: amt - tax, cost: x };
      });
      cogs.push({ date, amt: -c });
      const r = { ...e, inv: v, items: back }; rets.push(r); v.rets.push(r); v.credited += e.value; v.refunded += e.refund || 0;
    } else if (e.kind === 'po') {
      const o = pos.get(e.id), units = sum(e.lines, l => l.q);
      for (const l of e.lines) if (l.q) put(l.p, l.q, l.cost + (o.sub ? l.cost * (e.ship || 0) / o.sub : (e.ship || 0) / units), date, 'Received ' + e.no, 'purchase-' + e.id);
    } else if (e.q > 0) { const a = st(e.p).avg; put(e.p, e.q, a, date, e.reason); losses.push({ date, amt: -e.q * a, reason: e.reason }); }
    else losses.push({ date, amt: take(e.p, -e.q, date, e.reason), reason: e.reason });
  }

  for (const e of live) {
    if (e.kind === 'pay') { const v = invoices.get(e.ref); v.paid += e.amt; v.pays.push(e); flow(e, e.acc, e.amt, 'Payment for ' + v.no, 'invoice-' + v.id); }
    else if (e.kind === 'ret') flow(e, e.acc, -(e.refund || 0), 'Refund ' + e.no, 'invoice-' + e.ref);
    else if (e.kind === 'spay') { const o = pos.get(e.ref); o.paid += e.amt; o.pays.push(e); flow(e, e.acc, -e.amt, (e.amt < 0 ? 'Refund from supplier, ' : 'Paid supplier, ') + o.no, 'purchase-' + o.id); }
    else if (e.kind === 'exp') flow(e, e.acc, -e.amt, e.cat + (e.note ? ': ' + e.note : ''));
    else if (e.kind === 'own') flow(e, e.acc, e.dir === 'in' ? e.amt : -e.amt, (e.dir === 'in' ? 'Owner put in' : 'Owner took out') + (e.note ? ': ' + e.note : ''));
    else if (e.kind === 'move') { flow(e, e.from, -e.amt, 'Moved between accounts'); flow(e, e.to, e.amt, 'Moved between accounts'); }
    else if (e.kind === 'till') flow(e, e.acc, e.diff, 'Cash count difference');
  }

  /* where every document stands */
  for (const v of invoices.values()) {
    v.left = v.void ? 0 : R(v.total - v.credited - v.paid + v.refunded);
    v.late = v.left > 0 && v.due && v.due < today ? daysBetween(v.due, today) : 0;
    v.state = v.void ? 'Void' : v.left <= 0 ? (v.credited >= v.total ? 'Credited' : 'Paid') : v.late ? 'Overdue' : v.paid > 0 ? 'Part paid' : 'Unpaid';
  }
  for (const o of orders.values()) {
    const on = !o.void && o.status === 'confirmed';
    for (const l of o.lines) {
      l.open = on && l.t !== 'service' ? Math.max(0, l.q - l.shipped - l.dropped) : 0;
      l.toPack = Math.max(0, l.open - l.packing);
      l.toBill = o.void || o.status === 'draft' ? 0 : Math.max(0, (o.status === 'closed' && l.t !== 'service' ? l.shipped : l.q) - l.invoiced);
      for (const b of l.bits) if (l.open) st(b.p).reserved += b.q * l.open;
    }
    const open = sum(o.lines, l => l.open), out = sum(o.lines, l => l.shipped);
    o.open = open; o.toPack = sum(o.lines, l => l.toPack); o.toBill = sum(o.lines, l => l.toBill);
    o.left = R(sum(o.invs, v => v.left)); o.paid = R(sum(o.invs, v => v.paid - v.refunded)); o.billed = R(sum(o.invs, v => v.total - v.credited));
    o.stage = o.void ? 'Cancelled' : o.status === 'draft' ? 'Draft' : o.status === 'closed' ? 'Closed' : open ? (out ? 'Part shipped' : o.shps.length ? 'Packing' : 'To ship') : o.shps.some(s => s.status === 'shipped') ? 'Shipped' : 'Delivered';
    o.bill = o.void || o.status === 'draft' ? '' : !o.invs.length ? 'Not invoiced' : o.left > 0 ? (o.invs.some(v => v.late) ? 'Overdue' : o.paid > 0 ? 'Part paid' : 'Unpaid') : o.toBill ? 'Part invoiced' : 'Paid';
  }
  for (const o of pos.values()) {
    o.left = o.void ? 0 : R((o.status === 'received' ? o.total : 0) - o.paid);
    if (!o.void && o.status === 'ordered') for (const l of o.lines) st(l.p).incoming += l.q;
  }
  for (const a in cash) cash[a] = R(cash[a]);
  const usesOf = {};
  for (const o of orders.values()) if (!o.void && o.status !== 'draft') for (const x of o.offs || []) { const u = usesOf[x.id] ||= { n: 0, off: 0, sales: 0 }; u.n++; u.off += x.amt; u.sales += o.total; }
  const taxDue = sum(live, e => e.kind === 'inv' ? e.tax : e.kind === 'ret' ? -e.tax : e.kind === 'exp' && e.cat === TAXCAT ? -e.amt : 0);
  return {
    stock, moves, orders, invoices, shipments, pos, rets, cash, money, losses, fixes, cogs, live, opening, taxDue, usesOf,
    own: sum(live, e => e.kind === 'own' ? (e.dir === 'in' ? e.amt : -e.amt) : 0), stockValue: sum(stock.values(), s => s.q * s.avg),
    owed: R(sum(invoices.values(), v => v.left)), owing: R(sum(pos.values(), o => o.left)), cashAll: R(sum(Object.values(cash))),
  };
}

/* invoice lines for what has not been invoiced yet; the last part of a line takes the rounding */
function buildInvoice(o, dec = 2) {
  const R = x => rnd(x, dec);
  const lines = o.lines.map((l, i) => { const last = l.invoiced + l.toBill >= l.q; return { i, q: l.toBill, amt: last ? R(l.amt - l.invAmt) : R(l.amt * l.toBill / l.q), tax: last ? R(l.taxAmt - l.invTax) : R(l.taxAmt * l.toBill / l.q) }; }).filter(l => l.q > 0);
  const ship = o.invs.some(v => v.ship) ? 0 : o.ship || 0;
  return { lines, ship, total: R(sum(lines, l => l.amt) + ship), tax: R(sum(lines, l => l.tax)) };
}
function buildCredit(v, picks, dec = 2) {
  const R = x => rnd(x, dec);
  const lines = picks.filter(p => p.q > 0).map(({ k, q }) => { const l = v.lines[k], last = l.back + q >= l.q; return { k, q, amt: last ? R(l.amt - l.backAmt) : R(l.amt * q / l.q), tax: last ? R(l.tax - l.backTax) : R(l.tax * q / l.q) }; });
  const value = R(sum(lines, l => l.amt));
  return { lines, value, tax: R(sum(lines, l => l.tax)), refund: R(Math.max(0, value - Math.max(0, v.left))) };
}

/* ---------- reports ---------- */
function profit(b, from = '', to = '9999') {
  const on = d => d >= from && d <= to, r = { sales: 0, returns: 0, cogs: 0, loss: 0, till: 0, count: 0, taken: 0, tax: 0, exp: {}, expAll: 0 };
  for (const v of b.invoices.values()) if (!v.void && on(v.date)) { r.sales += v.total - v.tax; r.taken += v.total; r.tax += v.tax; r.count++; }
  for (const x of b.rets) if (on(x.date)) { r.returns += x.value - x.tax; r.taken -= x.value; r.tax -= x.tax; }
  r.cogs = sum(b.cogs, x => on(x.date) ? x.amt : 0) + sum(b.fixes, x => on(x.date) ? x.amt : 0);
  r.loss = sum(b.losses, x => on(x.date) ? x.amt : 0);
  for (const e of b.live) if (on(e.date)) {
    if (e.kind === 'exp' && e.cat !== TAXCAT) { r.exp[e.cat] = (r.exp[e.cat] || 0) + e.amt; r.expAll += e.amt; }
    if (e.kind === 'till') r.till += e.diff;
  }
  r.revenue = r.sales - r.returns; r.gross = r.revenue - r.cogs; r.net = r.gross - r.loss - r.expAll + r.till;
  return r;
}
/* units, net sales and cost per item, from invoices */
function sellers(b, from = '', to = '9999') {
  const m = new Map(), g = l => m.get(l.p) || m.set(l.p, { p: l.p, n: l.n, t: l.t, q: 0, net: 0, cost: 0 }).get(l.p);
  const unit = l => l.shipped ? l.cost / l.shipped : sum(l.bits, x => x.q * (b.stock.get(x.p)?.avg || 0));
  for (const v of b.invoices.values()) if (!v.void && v.date >= from && v.date <= to) for (const l of v.lines) { const s = v.so.lines[l.i], x = g(s); x.q += l.q; x.net += l.amt - l.tax; x.cost += unit(s) * l.q; }
  for (const r of b.rets) if (r.date >= from && r.date <= to) for (const l of r.items) { const x = g(l); x.q -= l.q; x.net -= l.net; x.cost -= l.cost; }
  return [...m.values()];
}
function daily(b, from, to) {
  const d = {}; for (let x = from; x <= to; x = addDays(x, 1)) d[x] = 0;
  for (const v of b.invoices.values()) if (!v.void && v.date in d) d[v.date] += v.total;
  for (const r of b.rets) if (r.date in d) d[r.date] -= r.value;
  return d;
}
/* {hand, reserved, free, incoming}; a gift box is limited by its scarcest part */
function levels(b, p) {
  if (p.type === 'service') return { hand: Infinity, reserved: 0, free: Infinity, incoming: 0 };
  if (p.type === 'set') { const f = k => p.parts?.length ? Math.max(0, Math.min(...p.parts.map(x => Math.floor(k(b.stock.get(x.p) || { q: 0, reserved: 0 }) / x.q)))) : 0; const hand = f(s => s.q), free = f(s => s.q - s.reserved); return { hand, reserved: hand - free, free, incoming: 0 }; }
  const s = b.stock.get(p.id) || { q: 0, reserved: 0, incoming: 0 };
  return { hand: s.q, reserved: s.reserved, free: s.q - s.reserved, incoming: s.incoming };
}
const nextNo = (entries, kind, pre) => { let n = 0; for (const e of entries) if (e.kind === kind) n = Math.max(n, +String(e.no).replace(/\D/g, '') || 0); return pre + String(n + 1).padStart(4, '0'); };

function parseRows(text) {
  const sep = text.includes('\t') ? '\t' : text.split('\n')[0].includes(';') ? ';' : ',', rows = [[]];
  let cell = '', quoted = false;
  const end = () => { rows.at(-1).push(cell.trim()); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) end();
    else if (c === '\n') { end(); rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  end();
  return rows.filter(r => r.some(Boolean));
}

globalThis.Core = { TAXCAT, ymd, addDays, daysBetween, rnd, sum, offerState, covers, priceOrder, replay, buildInvoice, buildCredit, profit, sellers, daily, levels, nextNo, parseRows };
}
