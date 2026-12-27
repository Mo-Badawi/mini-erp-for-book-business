/* The example shop: made-up people and trade, held in memory only, never saved. Dates run up to today. */
globalThis.makeDemo = () => {
  const { ymd, addDays, priceOrder } = Core;
  let seed = 11; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rand() * a.length)];
  const DAYS = 100, today = ymd(new Date()), start = addDays(today, -DAYS), E = [];
  let n = 0, clock = Date.now() - DAYS * 864e5;
  const add = e => { e.id = 'e' + (++n); e.at = clock += 1000; E.push(e); return e; };
  const categories = [['classics', 'Classics'], ['children', 'Children’s books'], ['poetry', 'Poetry and philosophy'], ['stationery', 'Stationery'], ['home', 'Home gifts'], ['bookmarks', 'Bookmarks'], ['boxes', 'Gift boxes'], ['services', 'Services']]
    .map(([id, name]) => ({ id, name, tax: 0, note: '' }));
  const suppliers = [['s1', 'Harbour Book Wholesale', 'Books'], ['s2', 'Papertrail Gifts', 'Stationery, bookmarks, mugs'], ['s3', 'Little Lamp Workshop', 'Candles and wooden gifts']].map(([id, name, note], i) => ({ id, name, note, phone: '555 014' + i, email: '', addr: '' }));
  const customers = [['Lina Haddad', 'VIP'], ['Omar Saleh', 'Retail'], ['Grace Miller', 'Retail'], ['Nadia Karim', 'VIP'], ['Tom Becker', 'Retail'], ['Greenfield School', 'Business'], ['Sara Nasser', 'Retail'], ['Yousef Amin', 'Retail'], ['Maple Street Café', 'Business'], ['Hana Suzuki', 'Retail']]
    .map(([name, group], i) => ({ id: 'c' + (i + 1), name, group, terms: group === 'Business' ? 30 : 0, phone: '555 01' + (10 + i), email: '', addr: (12 + i * 7) + ' Station Road', note: name === 'Greenfield School' ? 'Buys class sets, pays monthly' : '' }));
  const raw = [
    ['book', 'Pride and Prejudice', 'Jane Austen', 'classics', 5.2, 11.5, 12, 6], ['book', 'Jane Eyre', 'Charlotte Brontë', 'classics', 5.4, 12, 9, 4], ['book', 'Moby-Dick', 'Herman Melville', 'classics', 6.1, 13.5, 6, 1],
    ['book', 'The Prophet', 'Kahlil Gibran', 'poetry', 4.3, 10, 14, 7], ['book', 'Leaves of Grass', 'Walt Whitman', 'poetry', 5, 11, 5, 1], ['book', 'Alice in Wonderland', 'Lewis Carroll', 'children', 4.8, 11, 13, 6],
    ['book', 'The Secret Garden', 'Frances Hodgson Burnett', 'children', 4.6, 10.5, 10, 4], ['book', 'Peter Pan', 'J. M. Barrie', 'children', 4.4, 10, 9, 3], ['book', 'Frankenstein', 'Mary Shelley', 'classics', 4.9, 11, 8, 3],
    ['book', 'Dracula', 'Bram Stoker', 'classics', 5.1, 11.5, 7, 3], ['book', 'Meditations', 'Marcus Aurelius', 'poetry', 4.7, 11, 12, 5], ['book', 'The Art of War', 'Sun Tzu', 'poetry', 3.9, 9, 11, 5],
    ['book', 'One Thousand and One Nights', '', 'classics', 8.2, 18, 6, 3], ['book', 'War and Peace', 'Leo Tolstoy', 'classics', 9, 19.5, 4, 0],
    ['gift', 'Brass bookmark', '', 'bookmarks', 1.8, 5.5, 24, 7], ['gift', 'Tassel bookmark', '', 'bookmarks', .7, 2.5, 40, 9], ['gift', 'Library candle', '', 'home', 4.2, 12, 10, 5], ['gift', 'Reader mug', '', 'home', 3.6, 10.5, 12, 5],
    ['gift', 'Linen notebook', '', 'stationery', 3.1, 8.5, 16, 6], ['gift', 'Clip-on reading light', '', 'home', 4.9, 13, 8, 3], ['gift', 'Wooden bookends', '', 'home', 8.5, 22, 4, 2], ['gift', 'Greeting card', '', 'stationery', .6, 2.75, 45, 9]];
  const items = raw.map(([type, name, author, cat, cost, price, oq], i) => ({ id: 'p' + (i + 1), type, name, author, cat, sku: (type === 'book' ? 'BK-' : 'GF-') + String(i + 1).padStart(3, '0'), cost, oc: cost, price, oq, min: Math.max(2, Math.round(oq / 3)), sup: type === 'book' ? 's1' : i % 3 ? 's2' : 's3', made: start }));
  items.push({ id: 'p23', type: 'set', name: 'Cosy evening box', author: '', cat: 'boxes', sku: 'SET-01', price: 29, cost: 0, min: 0, parts: [{ p: 'p1', q: 1 }, { p: 'p17', q: 1 }, { p: 'p18', q: 1 }], made: start });
  items.push({ id: 'p24', type: 'service', name: 'Gift wrapping', author: '', cat: 'services', sku: 'WRAP', price: 2, cost: 0, min: 0, made: start });
  const O = (id, name, x) => ({ id, name, kind: 'percent', value: 0, buy: 2, get: 1, scope: 'all', cats: [], items: [], min: 0, code: '', group: '', channel: '', from: '', to: '', limit: 0, paused: false, note: '', ...x });
  const offers = [
    O('o1', 'Classics month', { value: 15, scope: 'cats', cats: ['classics'], from: addDays(today, -21), to: addDays(today, 9) }),
    O('o2', 'Bookmarks, 3 for 2', { kind: 'bxgy', scope: 'cats', cats: ['bookmarks'], from: addDays(today, -45) }),
    O('o3', 'Welcome code', { value: 10, code: 'WELCOME10', min: 20, from: addDays(today, -60), limit: 100 }),
    O('o4', 'Free delivery over 40', { kind: 'delivery', min: 40, from: addDays(today, -70) }),
    O('o5', 'Children’s book week', { value: 20, scope: 'cats', cats: ['children'], from: addDays(today, 12), to: addDays(today, 19) }),
    O('o6', 'Opening offer', { kind: 'amount', value: 3, min: 15, from: start, to: addDays(start, 14) })];
  const map = new Map(items.map(p => [p.id, p])), cust = new Map(customers.map(c => [c.id, c])), have = new Map(items.map(p => [p.id, p.oq || 0]));
  const weighted = raw.flatMap((r, i) => Array(r[7]).fill('p' + (i + 1))).concat(Array(3).fill('p23'), Array(8).fill('p24'));
  let so = 0, iv = 0, sh = 0, po = 0; const nr = (p, x) => p + String(x).padStart(4, '0'), coming = [];
  add({ kind: 'own', date: start, dir: 'in', amt: 1500, acc: 'bank', note: 'Starting money' });
  add({ kind: 'own', date: start, dir: 'in', amt: 150, acc: 'cash', note: 'Till float' });
  for (let d = 0; d <= DAYS; d++) {
    const date = addDays(start, d), dow = new Date(date + 'T12:00').getDay();
    for (const o of coming) if (o.recv === date) for (const l of o.lines) have.set(l.p, have.get(l.p) + l.q);
    if (d % 30 === 1) { add({ kind: 'exp', date, cat: 'Rent', amt: 320, acc: 'bank', note: '' }); add({ kind: 'exp', date, cat: 'Internet and phone', amt: 28, acc: 'bank', note: '' }); }
    if (d % 24 === 6) add({ kind: 'exp', date, cat: 'Packaging', amt: 18 + Math.round(rand() * 14), acc: 'cash', note: 'Wrapping paper and ribbon' });
    if (d % 31 === 12) add({ kind: 'exp', date, cat: 'Marketing', amt: 40, acc: 'bank', note: 'Instagram promotion' });
    if (dow === 1 && d > 6 && d < 97) {
      const low = items.filter(p => p.oq && have.get(p.id) <= p.min + 1 && !coming.some(o => o.recv > date && o.lines.some(l => l.p === p.id)));
      for (const s of suppliers) {
        const ps = low.filter(p => p.sup === s.id); if (!ps.length) continue;
        const recv = addDays(date, 4), ok = recv <= today, e = add({ kind: 'po', no: nr('PO-', ++po), date, sup: s.id, lines: ps.map(p => ({ p: p.id, n: p.name, q: Math.max(6, p.oq), cost: p.cost })), ship: 6, eta: addDays(date, 6), status: ok ? 'received' : 'ordered', note: '' });
        if (ok) { e.recv = recv; e.recvAt = e.at; } coming.push({ recv, lines: e.lines });
        if (d < 84) add({ kind: 'spay', date: addDays(date, 5), ref: e.id, amt: +(e.lines.reduce((a, l) => a + l.q * l.cost, 6)).toFixed(2), acc: 'bank' });
      }
    }
    const count = d === DAYS ? 5 : Math.round((dow === 5 || dow === 6 ? 6 : dow === 0 ? 2 : 3.4) * (.6 + rand() * .8) * (.75 + d / 260));
    for (let k = 0; k < count; k++) {
      const channel = pick(['shop', 'shop', 'shop', 'instagram', 'instagram', 'whatsapp', 'website']), away = channel !== 'shop', c = away || rand() < .3 ? pick(customers) : null, lines = [];
      for (let j = 0, m = 1 + Math.floor(rand() * 3); j < m; j++) {
        const p = map.get(pick(weighted)); if (lines.some(l => l.p === p.id) || (p.type === 'service' && !lines.length)) continue;
        let q = p.cat === 'bookmarks' && rand() < .4 ? 3 : 1; const need = p.parts || (p.type === 'service' ? [] : [{ p: p.id, q: 1 }]);
        while (q && need.some(x => have.get(x.p) < x.q * q)) q--;
        if (!q) continue;
        need.forEach(x => have.set(x.p, have.get(x.p) - x.q * q));
        lines.push({ p: p.id, n: p.name, t: p.type, q, price: p.price, tax: 0, ...(p.parts ? { parts: p.parts } : {}) });
      }
      if (!lines.length) continue;
      const r = priceOrder({ lines, items: map, offers, code: rand() < .12 ? 'WELCOME10' : '', group: c?.group || '', channel, ship: away ? 3 : 0, date });
      const o = add({ kind: 'so', no: nr('SO-', ++so), date, cust: c?.id || '', channel, status: 'confirmed', lines: r.lines, offs: r.offs, goods: r.goods, disc: 0, ship: r.ship, total: r.total, tax: 0, code: '', addr: away ? c.addr : '', note: d === DAYS && k === 1 ? 'Gift message: Happy birthday, from all of us.' : '' });
      const goods = lines.map((l, i) => ({ i, q: l.q })).filter(l => lines[l.i].t !== 'service'), late = away && d > 97;
      if (d === DAYS && away && k > 2) { o.status = 'draft'; goods.forEach(l => (lines[l.i].parts || [{ p: lines[l.i].p, q: 1 }]).forEach(x => have.set(x.p, have.get(x.p) + x.q * l.q))); continue; }
      if (!(late && d === DAYS)) add({ kind: 'shp', no: nr('SHP-', ++sh), date, ref: o.id, lines: goods, status: late ? (d === 99 ? 'packing' : 'shipped') : 'delivered', shipDate: date, carrier: away ? pick(['City Courier', 'Post']) : '', tracking: '', addr: o.addr });
      const terms = c?.terms || 0; if (late && !terms && rand() < .3) continue;
      const v = add({ kind: 'inv', no: nr('INV-', ++iv), date, ref: o.id, lines: r.lines.map((l, i) => ({ i, q: l.q, amt: l.amt, tax: 0 })), ship: r.ship, total: r.total, tax: 0, due: addDays(date, terms) });
      const settle = terms ? 26 : 0; if (d + settle <= DAYS && !(terms && d > 52 && (d < 58 || rand() < .15))) add({ kind: 'pay', date: addDays(date, settle), ref: v.id, amt: r.total, acc: away ? pick(['bank', 'wallet']) : pick(['cash', 'cash', 'bank']) });
      if (d === 80 && k === 1) add({ kind: 'ret', no: 'CN-0001', date: addDays(date, 2), ref: v.id, lines: [{ k: 0, q: r.lines[0].q, amt: r.lines[0].amt, tax: 0 }], restock: false, value: r.lines[0].amt, tax: 0, refund: terms ? 0 : r.lines[0].amt, acc: 'cash' });
    }
    if (d % 28 === 20) add({ kind: 'move', date, from: 'cash', to: 'bank', amt: 200 });
  }
  add({ kind: 'adj', date: addDays(today, -20), p: 'p19', q: -1, reason: 'Damaged' });
  return { settings: { currency: 'USD', dec: 2, name: 'Example shop', addr: '12 Market Street', phone: '555 0100', taxNo: '', terms: 14, foot: 'Thank you for shopping with us.' }, items, categories, customers, suppliers, offers, entries: E };
};
