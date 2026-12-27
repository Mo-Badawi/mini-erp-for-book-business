/* The books of the shop. No page code here: everything is worked out from products + ledger entries.
   Entry kinds:
   sale  {no,cust,channel,lines:[{p,n,t,q,price,tax,parts?}],disc,ship,paid,acc,stage,addr,note}
   ret   {ref,lines:[{i,q}],restock,value,tax,refund,acc}
   rcpt  {ref,amt,acc}                    customer pays a sale later
   po    {no,sup,lines:[{p,n,q,cost}],ship,status:ordered|received|cancelled,recv,recvAt,eta}
   spay  {ref,amt,acc}                    we pay a supplier order
   adj   {p,q,reason}                     stock correction (signed)
   exp   {cat,amt,acc,who,note}
   own   {dir:in|out,amt,acc,note}        owner's money
   move  {from,to,amt}
   till  {acc,expected,counted,diff}
   All carry id, date (YYYY-MM-DD), at (ms), and void:true once cancelled. */
{
const TAXCAT = 'Sales tax payment';
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
const rnd = (x, dec = 2) => { const f = 10 ** dec; return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f; };

function saleTotals(s, dec = 2) {
  const gross = rnd(s.lines.reduce((a, l) => a + l.q * l.price, 0), dec);
  const disc = Math.min(s.disc || 0, gross), k = gross ? 1 - disc / gross : 0;
  let tax = 0;
  const lines = s.lines.map(l => {
    const paid = l.q * l.price * k, r = l.tax || 0, t = paid * r / (100 + r);
    tax += t;
    return { ...l, paid, taxAmt: t, net: paid - t };
  });
  return { gross, disc, lines, tax: rnd(tax, dec), total: rnd(gross - disc + (s.ship || 0), dec) };
}

function returnValue(sale, picks, dec = 2) {
  let value = 0, tax = 0;
  for (const { i, q } of picks) {
    const l = sale.lines[i];
    if (!l || !l.q) continue;
    value += l.paid * q / l.q; tax += l.taxAmt * q / l.q;
  }
  return { value: rnd(value, dec), tax: rnd(tax, dec) };
}

function replay(products, entries, dec = 2) {
  const by = new Map(products.map(p => [p.id, p])), all = new Map(entries.map(e => [e.id, e]));
  const stock = new Map(), moves = [], sales = new Map(), pos = new Map(), cash = { cash: 0, bank: 0, wallet: 0 }, money = [], fixes = [];
  const st = id => {
    if (!stock.has(id)) {
      const p = by.get(id) || {};
      stock.set(id, { q: p.oq || 0, avg: p.oc ?? p.cost ?? 0, sold: 0, last: '' });
      if (p.oq) moves.push({ p: id, date: p.made || '', q: p.oq, why: 'Opening stock', bal: p.oq });
    }
    return stock.get(id);
  };
  let opening = 0;
  for (const p of products) if (p.type !== 'set' && p.type !== 'service') { const s = st(p.id); opening += s.q * s.avg; }
  const put = (id, q, cost, date, why, ref) => {
    const s = st(id), nq = s.q + q;
    if (s.q < 0) { fixes.push({ date, amt: s.q * s.avg + q * cost - nq * cost }); s.avg = cost; }
    else if (nq) s.avg = (s.q * s.avg + q * cost) / nq;
    s.q = nq; moves.push({ p: id, date, q, why, ref, bal: nq });
  };
  const take = (id, q, date, why, ref) => { const s = st(id); s.q -= q; moves.push({ p: id, date, q: -q, why, ref, bal: s.q }); return q * s.avg; };
  const flow = (e, acc, amt, label, ref) => { if (!amt) return; cash[acc] = (cash[acc] || 0) + amt; money.push({ id: e.id, kind: e.kind, date: e.date, at: e.at, acc, amt, label, ref }); };

  const live = entries.filter(e => !e.void && !(e.ref && all.get(e.ref)?.void));
  for (const e of entries) if (e.kind === 'sale') sales.set(e.id, { ...e, ...saleTotals(e, dec), cogs: 0, got: 0, back: 0, refunded: 0, rets: [], returned: e.lines.map(() => 0) });
  for (const e of entries) if (e.kind === 'po') {
    const sub = e.lines.reduce((a, l) => a + l.q * l.cost, 0);
    pos.set(e.id, { ...e, sub: rnd(sub, dec), total: rnd(sub + (e.ship || 0), dec), paid: 0 });
  }
  const key = e => {
    if (e.kind === 'po') return [e.recv, e.recvAt];
    if (e.kind === 'ret') { const s = all.get(e.ref); return [s && s.date > e.date ? s.date : e.date, e.at]; }
    return [e.date, e.at];
  };
  const goods = live.filter(e => e.kind === 'sale' || e.kind === 'ret' || e.kind === 'adj' || (e.kind === 'po' && e.status === 'received'))
    .map(e => ({ e, k: key(e) })).sort((a, b) => a.k[0] < b.k[0] ? -1 : a.k[0] > b.k[0] ? 1 : a.k[1] - b.k[1]);
  const losses = [], rets = [];
  for (const { e, k: [date] } of goods) {
    if (e.kind === 'sale') {
      const s = sales.get(e.id);
      s.lines.forEach(l => {
        l.cost = 0; l.bits = [];
        const parts = l.parts || (l.t === 'service' ? [] : [{ p: l.p, q: 1 }]);
        for (const x of parts) {
          const c = take(x.p, x.q * l.q, date, 'Sold ' + s.no, s.id);
          l.cost += c; l.bits.push({ p: x.p, q: x.q, c: l.q ? c / (x.q * l.q) : 0 });
          const r = st(x.p); r.sold += x.q * l.q; r.last = date;
        }
        s.cogs += l.cost;
      });
    } else if (e.kind === 'ret') {
      const s = sales.get(e.ref); if (!s) continue;
      let cogs = 0;
      const items = e.lines.map(({ i, q }) => {
        const l = s.lines[i]; s.returned[i] += q;
        let c = 0;
        if (e.restock) for (const b of l.bits) { put(b.p, b.q * q, b.c, date, 'Returned ' + s.no, s.id); c += b.q * q * b.c; }
        cogs += c;
        return { i, q, p: l.p, net: l.net * q / l.q, cost: c };
      });
      const r = { ...e, date, cogs, items }; rets.push(r); s.rets.push(r); s.back += e.value; s.refunded += e.refund || 0;
    } else if (e.kind === 'po') {
      const o = pos.get(e.id), units = e.lines.reduce((a, l) => a + l.q, 0);
      for (const l of e.lines) if (l.q) {
        const landed = l.cost + (o.sub ? l.cost * (e.ship || 0) / o.sub : (e.ship || 0) / units);
        put(l.p, l.q, landed, date, 'Received ' + e.no, e.id);
      }
    } else {
      if (e.q > 0) { const a = st(e.p).avg; put(e.p, e.q, a, date, e.reason); losses.push({ date, amt: -e.q * a, reason: e.reason }); }
      else losses.push({ date, amt: take(e.p, -e.q, date, e.reason), reason: e.reason });
    }
  }
  for (const e of live) {
    if (e.kind === 'sale') { flow(e, e.acc, e.paid || 0, 'Sale ' + e.no, e.id); sales.get(e.id).got += e.paid || 0; }
    else if (e.kind === 'rcpt') { const s = sales.get(e.ref); if (s) { s.got += e.amt; flow(e, e.acc, e.amt, 'Payment for ' + s.no, s.id); } }
    else if (e.kind === 'ret') flow(e, e.acc, -(e.refund || 0), 'Refund for ' + (sales.get(e.ref)?.no || ''), e.ref);
    else if (e.kind === 'spay') { const o = pos.get(e.ref); if (o) { o.paid += e.amt; flow(e, e.acc, -e.amt, (e.amt < 0 ? 'Refund from supplier, ' : 'Paid supplier, ') + o.no, o.id); } }
    else if (e.kind === 'exp') flow(e, e.acc, -e.amt, e.cat + (e.note ? ': ' + e.note : ''));
    else if (e.kind === 'own') flow(e, e.acc, e.dir === 'in' ? e.amt : -e.amt, (e.dir === 'in' ? 'Owner put in' : 'Owner took out') + (e.note ? ': ' + e.note : ''));
    else if (e.kind === 'move') { flow(e, e.from, -e.amt, 'Moved between accounts'); flow(e, e.to, e.amt, 'Moved between accounts'); }
    else if (e.kind === 'till') flow(e, e.acc, e.diff, 'Count difference');
  }
  for (const s of sales.values()) s.due = s.void ? 0 : rnd(s.total - s.back - s.got + s.refunded, dec);
  for (const o of pos.values()) o.due = o.void ? 0 : rnd((o.status === 'received' ? o.total : 0) - o.paid, dec);
  for (const a in cash) cash[a] = rnd(cash[a], dec);
  const sum = (it, f) => { let t = 0; for (const x of it) t += f(x); return t; };
  const stockValue = sum(stock.values(), s => s.q * s.avg);
  const own = sum(live, e => e.kind === 'own' ? (e.dir === 'in' ? e.amt : -e.amt) : 0);
  const taxDue = sum(sales.values(), s => s.void ? 0 : s.tax) - sum(rets, r => r.tax) - sum(live, e => e.kind === 'exp' && e.cat === TAXCAT ? e.amt : 0);
  return {
    stock, moves, sales, pos, rets, cash, money, losses, fixes, live, opening, own, stockValue, taxDue,
    owed: sum(sales.values(), s => s.due), owing: sum(pos.values(), o => o.due), cashAll: sum(Object.values(cash), x => x),
  };
}

function profit(b, from = '', to = '9999') {
  const on = d => d >= from && d <= to;
  const r = { sales: 0, returns: 0, cogs: 0, loss: 0, till: 0, count: 0, taken: 0, tax: 0, exp: {}, expAll: 0 };
  for (const s of b.sales.values()) if (!s.void && on(s.date)) { r.sales += s.total - s.tax; r.cogs += s.cogs; r.count++; r.taken += s.total; r.tax += s.tax; }
  for (const x of b.rets) if (on(x.date)) { r.returns += x.value - x.tax; r.cogs -= x.cogs; r.taken -= x.value; r.tax -= x.tax; }
  for (const f of b.fixes) if (on(f.date)) r.cogs += f.amt;
  for (const l of b.losses) if (on(l.date)) r.loss += l.amt;
  for (const e of b.live) if (on(e.date)) {
    if (e.kind === 'exp' && e.cat !== TAXCAT) { r.exp[e.cat] = (r.exp[e.cat] || 0) + e.amt; r.expAll += e.amt; }
    if (e.kind === 'till') r.till += e.diff;
  }
  r.revenue = r.sales - r.returns; r.gross = r.revenue - r.cogs; r.net = r.gross - r.loss - r.expAll + r.till;
  return r;
}

/* units, net sales and margin per product line sold */
function sellers(b, from = '', to = '9999') {
  const m = new Map(), g = (p, n, t) => m.get(p) || m.set(p, { p, n, t, q: 0, net: 0, cost: 0 }).get(p);
  for (const s of b.sales.values()) if (!s.void && s.date >= from && s.date <= to) for (const l of s.lines) { const x = g(l.p, l.n, l.t); x.q += l.q; x.net += l.net; x.cost += l.cost || 0; }
  for (const r of b.rets) if (r.date >= from && r.date <= to) for (const i of r.items) { const l = b.sales.get(r.ref).lines[i.i], x = g(l.p, l.n, l.t); x.q -= i.q; x.net -= i.net; x.cost -= i.cost; }
  return [...m.values()];
}

function daily(b, from, to) {
  const d = {};
  for (let x = from; x <= to; x = addDays(x, 1)) d[x] = 0;
  for (const s of b.sales.values()) if (!s.void && s.date in d) d[s.date] += s.total;
  for (const r of b.rets) if (r.date in d) d[r.date] -= r.value;
  return d;
}

function onHand(b, p, by) {
  if (p.type === 'service') return Infinity;
  if (p.type === 'set') return p.parts?.length ? Math.min(...p.parts.map(x => Math.floor((b.stock.get(x.p)?.q || 0) / x.q))) : 0;
  return b.stock.get(p.id)?.q || 0;
}

const nextNo = (entries, kind, pre) => {
  let n = 0;
  for (const e of entries) if (e.kind === kind) n = Math.max(n, +String(e.no).replace(/\D/g, '') || 0);
  return pre + String(n + 1).padStart(4, '0');
};

function parseRows(text) {
  const tab = text.includes('\t'), sep = tab ? '\t' : text.split('\n')[0].includes(';') ? ';' : ',', rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows.at(-1).push(cell.trim()); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell.trim());
  return rows.filter(r => r.some(Boolean));
}

globalThis.Core = { TAXCAT, ymd, addDays, rnd, saleTotals, returnValue, replay, profit, sellers, daily, onHand, nextNo, parseRows };
}
