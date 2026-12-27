/* The example shop: made up, held in memory only, never saved. Dates run up to today. */
{
const { ymd, addDays, saleTotals, returnValue } = Core;
globalThis.makeDemo = () => {
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)];
  const today = ymd(new Date()), start = addDays(today, -100);
  let n = 0, clock = Date.now() - 100 * 864e5;
  const id = k => k + (++n), E = [], add = e => { e.id = id('e'); e.at = clock += 1000; E.push(e); return e; };
  const suppliers = [['s1', 'Harbour Book Wholesale', 'Books'], ['s2', 'Papertrail Gifts', 'Stationery, bookmarks, mugs'], ['s3', 'Little Lamp Workshop', 'Candles and wooden gifts']]
    .map(([id, name, note], i) => ({ id, name, note, phone: '555 01' + (40 + i), email: '', addr: '' }));
  const customers = ['Lina Haddad', 'Omar Saleh', 'Grace Miller', 'Nadia Karim', 'Tom Becker', 'Greenfield School', 'Sara Nasser', 'Yousef Amin']
    .map((name, i) => ({ id: 'c' + (i + 1), name, phone: '555 01' + (10 + i), email: '', addr: i % 2 ? '' : (12 + i * 7) + ' Station Road', note: name === 'Greenfield School' ? 'Buys class sets, pays monthly' : '' }));
  const B = 'book', G = 'gift';
  const raw = [
    [B, 'Pride and Prejudice', 'Jane Austen', 'Classics', 5.2, 11.5, 12], [B, 'Jane Eyre', 'Charlotte Brontë', 'Classics', 5.4, 12, 9], [B, 'Moby-Dick', 'Herman Melville', 'Classics', 6.1, 13.5, 6],
    [B, 'The Prophet', 'Kahlil Gibran', 'Poetry', 4.3, 10, 14], [B, 'Leaves of Grass', 'Walt Whitman', 'Poetry', 5, 11, 5], [B, 'Alice in Wonderland', 'Lewis Carroll', 'Children', 4.8, 11, 13],
    [B, 'The Secret Garden', 'Frances Hodgson Burnett', 'Children', 4.6, 10.5, 10], [B, 'Peter Pan', 'J. M. Barrie', 'Children', 4.4, 10, 9], [B, 'Frankenstein', 'Mary Shelley', 'Classics', 4.9, 11, 8],
    [B, 'Dracula', 'Bram Stoker', 'Classics', 5.1, 11.5, 7], [B, 'Meditations', 'Marcus Aurelius', 'Philosophy', 4.7, 11, 12], [B, 'The Art of War', 'Sun Tzu', 'Philosophy', 3.9, 9, 11],
    [B, 'One Thousand and One Nights', '', 'Stories', 8.2, 18, 6], [B, 'War and Peace', 'Leo Tolstoy', 'Classics', 9, 19.5, 4],
    [G, 'Brass bookmark', '', 'Bookmarks', 1.8, 5.5, 24], [G, 'Tassel bookmark', '', 'Bookmarks', .7, 2.5, 40], [G, 'Library candle', '', 'Home', 4.2, 12, 10], [G, 'Reader mug', '', 'Home', 3.6, 10.5, 12],
    [G, 'Linen notebook', '', 'Stationery', 3.1, 8.5, 16], [G, 'Clip-on reading light', '', 'Reading', 4.9, 13, 8], [G, 'Wooden bookends', '', 'Home', 8.5, 22, 4], [G, 'Greeting card', '', 'Stationery', .6, 2.75, 45]];
  const products = raw.map(([type, name, author, cat, cost, price, oq], i) => ({ id: 'p' + (i + 1), type, name, author, cat, code: (type === B ? 'BK-' : 'GF-') + String(i + 1).padStart(3, '0'), cost, oc: cost, price, oq, min: Math.max(2, Math.round(oq / 3)), sup: type === B ? 's1' : i % 3 ? 's2' : 's3', made: start }));
  products.push({ id: 'p23', type: 'set', name: 'Cosy evening box', author: '', cat: 'Gift boxes', code: 'SET-01', price: 29, cost: 0, parts: [{ p: 'p1', q: 1 }, { p: 'p17', q: 1 }, { p: 'p18', q: 1 }], made: start });
  products.push({ id: 'p24', type: 'service', name: 'Gift wrapping', author: '', cat: 'Services', code: 'WRAP', price: 2, cost: 0, made: start });
  const by = new Map(products.map(p => [p.id, p])), have = new Map(products.map(p => [p.id, p.oq || 0]));
  const weight = products.flatMap((p, i) => Array(p.type === 'service' ? 9 : p.type === 'set' ? 3 : [6, 4, 0, 7, 2, 6, 4, 3, 3, 3, 5, 5, 3, 1, 7, 9, 5, 5, 6, 3, 2, 9][i] || 0).fill(p.id));
  let sn = 0, pn = 0;
  const order = (date, sup, ps, recvDays) => {
    const recv = recvDays == null ? null : addDays(date, recvDays), ok = recv && recv <= today;
    const e = add({ kind: 'po', no: 'P-' + String(++pn).padStart(4, '0'), date, sup, lines: ps.map(p => ({ p: p.id, n: p.name, q: Math.max(6, p.oq), cost: p.cost })), ship: 6, eta: addDays(date, 6), status: ok ? 'received' : 'ordered', note: '' });
    if (ok) { e.recv = recv; e.recvAt = e.at; }
    return e;
  };
  const S = { currency: 'USD', dec: 2, name: 'Example shop', taxBook: 0, taxGift: 0 };
  add({ kind: 'own', date: start, dir: 'in', amt: 1500, acc: 'bank', note: 'Starting money' });
  add({ kind: 'own', date: start, dir: 'in', amt: 150, acc: 'cash', note: 'Till float' });
  const pend = [];
  for (let d = 0; d <= 100; d++) {
    const date = addDays(start, d), dow = new Date(date + 'T12:00').getDay();
    for (const o of pend.filter(o => o.recv === date)) o.lines.forEach(l => have.set(l.p, have.get(l.p) + l.q));
    if (d % 30 === 1) { add({ kind: 'exp', date, cat: 'Rent', amt: 320, acc: 'bank', note: '' }); add({ kind: 'exp', date, cat: 'Internet and phone', amt: 28, acc: 'bank', note: '' }); }
    if (d % 24 === 6) add({ kind: 'exp', date, cat: 'Packaging', amt: 18 + Math.round(R() * 14), acc: 'cash', note: 'Wrapping paper and ribbon' });
    if (d % 31 === 12) add({ kind: 'exp', date, cat: 'Marketing', amt: 40, acc: 'bank', note: 'Instagram promotion' });
    if (dow === 1 && d > 6 && d < 95) {
      const low = products.filter(p => p.oq && have.get(p.id) <= p.min + 1 && !pend.some(o => o.status === 'received' && o.recv > date && o.lines.some(l => l.p === p.id)));
      for (const s of suppliers) { const ps = low.filter(p => p.sup === s.id); if (ps.length) { const o = order(date, s.id, ps, 4); pend.push(o); const t = o.lines.reduce((a, l) => a + l.q * l.cost, 6); if (d < 84) add({ kind: 'spay', date: addDays(date, 5), ref: o.id, amt: +t.toFixed(2), acc: 'bank' }); } }
    }
    const count = d === 100 ? 5 : Math.round((dow === 5 || dow === 6 ? 6 : dow === 0 ? 2 : 3.4) * (.6 + R() * .8) * (.75 + d / 260));
    for (let k = 0; k < count; k++) {
      const lines = [];
      for (let j = 0, m = 1 + Math.floor(R() * 3); j < m; j++) {
        const p = by.get(pick(weight)); if (lines.some(l => l.p === p.id)) continue;
        const need = p.parts || (p.type === 'service' ? [] : [{ p: p.id, q: 1 }]);
        if (p.type === 'service' && !lines.length) continue;
        if (need.some(x => have.get(x.p) < x.q)) continue;
        need.forEach(x => have.set(x.p, have.get(x.p) - x.q));
        lines.push({ p: p.id, n: p.name, t: p.type, q: 1, price: p.price, tax: 0, ...(p.parts ? { parts: p.parts } : {}) });
      }
      if (!lines.length) continue;
      const channel = pick(['shop', 'shop', 'shop', 'instagram', 'instagram', 'whatsapp', 'website']), away = channel !== 'shop';
      const cust = away ? pick(customers).id : R() < .3 ? pick(customers).id : '';
      const s = { kind: 'sale', no: 'S-' + String(++sn).padStart(4, '0'), date, cust, channel, lines, disc: 0, ship: away ? 3 : 0, stage: 'done', addr: '', note: '', acc: away ? pick(['bank', 'wallet']) : pick(['cash', 'cash', 'bank']) };
      s.paid = saleTotals(s).total;
      if (away && d > 98) { s.stage = d === 100 ? 'new' : pick(['packed', 'sent']); s.addr = customers.find(c => c.id === cust).addr || '4 Mill Lane'; if (k === 1) s.note = 'Gift message: Happy birthday, from all of us.'; }
      if (d > 85 && cust === 'c6') s.paid = 0;
      if (d === 93 && k === 0) { s.cust = 'c2'; s.paid = 5; if (s.lines[0].price < 8) s.paid = 0; }
      add(s);
      if (d === 70 && k === 1) { const f = saleTotals(s), r = returnValue(f, [{ i: 0, q: 1 }]); add({ kind: 'ret', date: addDays(date, 2), ref: s.id, lines: [{ i: 0, q: 1 }], restock: true, ...r, refund: r.value, acc: s.acc }); if (lines[0].t !== 'service') (lines[0].parts || [{ p: lines[0].p, q: 1 }]).forEach(x => have.set(x.p, have.get(x.p) + x.q)); }
    }
    if (d % 28 === 20) add({ kind: 'move', date, from: 'cash', to: 'bank', amt: 200 });
  }
  add({ kind: 'adj', date: addDays(today, -20), p: 'p18', q: -1, reason: 'Damaged' });
  return { settings: S, products, customers, suppliers, entries: E };
};
}
