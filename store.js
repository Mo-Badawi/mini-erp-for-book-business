/* Where the records live. Inside Claude: the page's own database. Anywhere else: this browser's IndexedDB,
   wrapped to answer the same calls, so nothing above this file knows the difference.
   Another database can be added by returning an object with the same collection() and doc(). */
const COLS = ['items', 'categories', 'customers', 'suppliers', 'offers'], blank = () => ({ settings: null, items: [], categories: [], customers: [], suppliers: [], offers: [], entries: [] });
let mode = 'wait', place = 'browser', DB = null, files = null, stale = false, S = blank(), B = null;
let I = new Map(), Cat = new Map(), Cus = new Map(), Sup = new Map(), Off = new Map(), Ent = new Map();
const today = () => Core.ymd(new Date()), clean = o => JSON.parse(JSON.stringify(o));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dec = () => S.settings?.dec ?? 2;
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

function openBrowserDb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('mini-erp', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('docs'); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
    r.onsuccess = async () => {
      const idb = r.result, cache = new Map(), heard = [], tabs = 'BroadcastChannel' in self ? new BroadcastChannel('mini-erp') : null;
      const load = () => new Promise((ok, no) => { cache.clear(); const c = idb.transaction('docs').objectStore('docs').openCursor(); c.onerror = () => no(c.error); c.onsuccess = () => { const x = c.result; if (!x) return ok(); cache.set(x.key, x.value); x.continue(); }; });
      const snap = c => { const docs = [...cache].filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => ({ id: k.slice(c.length + 1), exists: true, data: () => v })); return { docs, size: docs.length, metadata: { fromCache: false } }; };
      const tell = c => heard.forEach(h => { if (!c || h.c === c) h.f(snap(h.c)); });
      const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) ? merge(o[k], b[k]) : b[k]; return o; };
      /* read, change and write in one transaction, so two tabs cannot undo each other */
      const write = (path, change) => new Promise((ok, no) => {
        const t = idb.transaction('docs', 'readwrite', { durability: 'strict' }), s = t.objectStore('docs'), g = s.get(path); let out;
        g.onsuccess = () => { try { out = change(g.result); } catch (e) { t.abort(); return no(e); } out === undefined ? s.delete(path) : s.put(out, path); };
        t.oncomplete = () => { out === undefined ? cache.delete(path) : cache.set(path, out); tabs?.postMessage({ path, data: out }); tell(path.split('/')[0]); ok(); };
        t.onerror = t.onabort = () => no({ code: t.error?.name === 'QuotaExceededError' ? 'quota_exceeded' : 'unavailable' });
      });
      if (tabs) tabs.onmessage = async ({ data: m }) => { if (m.all) { await load(); return tell(); } m.data === undefined ? cache.delete(m.path) : cache.set(m.path, m.data); tell(m.path.split('/')[0]); };
      idb.onversionchange = () => idb.close();
      try { await load(); } catch (e) { return no(e); }
      ok({
        collection: c => ({ onSnapshot(f) { const h = { c, f }; heard.push(h); queueMicrotask(() => heard.includes(h) && f(snap(c))); return () => { const i = heard.indexOf(h); if (i >= 0) heard.splice(i, 1); }; } }),
        doc: p => ({ get: async () => ({ exists: cache.has(p), data: () => cache.get(p), metadata: { fromCache: false } }), set: d => write(p, () => d), update: d => write(p, old => { if (!old) throw { code: 'invalid_argument' }; return merge(old, d); }), delete: () => write(p, () => undefined) }),
        replaceAll: docs => new Promise((ok, no) => { const t = idb.transaction('docs', 'readwrite', { durability: 'strict' }), s = t.objectStore('docs'); s.clear(); for (const [k, v] of docs) s.put(v, k); t.oncomplete = async () => { await load(); tabs?.postMessage({ all: 1 }); tell(); ok(); }; t.onerror = t.onabort = () => no({ code: 'unavailable' }); })
      });
    };
  });
}

/* Ledger entries are grouped in one document per day and device, {e:{id:entry}}: far fewer documents,
   and two devices never overwrite each other. */
let dev = ls.get('erp-device'); if (!dev) ls.set('erp-device', dev = uid());
const where = new Map(), sizes = new Map(), known = new Set(); let chain = Promise.resolve();
const queue = f => (chain = chain.then(f, f));
async function once(f) { try { return await f(); } catch (e) { if (e?.code !== 'unavailable') throw e; await new Promise(r => setTimeout(r, 400 + Math.random() * 600)); return f(); } }
const whyNot = e => ({ invalid_argument: 'This was not saved. You need Editor access to change this business.', quota_exceeded: 'This was not saved: the storage is full.', resource_exhausted: 'This was not saved: too many changes at once. Wait a few seconds and try again.' }[e?.code] || 'This was not saved. Check your connection and try again.');
/* show a change as soon as it is stored; the next snapshot brings the stored copy */
const Echo = {
  save(col, id, d) { if (col === 'config') S.settings = d; else S[col] = S[col].some(x => x.id === id) ? S[col].map(x => x.id === id ? d : x) : [...S[col], d]; if (mode === 'new' && col === 'config') mode = 'live'; refresh(); },
  remove(col, id) { S[col] = S[col].filter(x => x.id !== id); refresh(); },
  add(list, k) { if (k) for (const e of list) where.set(e.id, k); const fresh = list.filter(e => !Ent.has(e.id)); if (fresh.length) { S.entries = [...S.entries, ...fresh]; refresh(); } },
  patch(id, c) { S.entries = S.entries.map(e => e.id === id ? { ...e, ...c } : e); refresh(); }
};
const Store = {
  save(col, id, d) { d = clean({ ...d, id }); if (mode === 'demo') return Echo.save(col, id, d), Promise.resolve(); return queue(async () => { await once(() => DB.doc(col + '/' + id).set(d)); Echo.save(col, id, d); }); },
  remove(col, id) { if (mode === 'demo') return Echo.remove(col, id), Promise.resolve(); return queue(async () => { await once(() => DB.doc(col + '/' + id).delete()); Echo.remove(col, id); }); },
  /* all entries in one call are stored together or not at all */
  add(list) {
    const now = Date.now(); list = [list].flat().map((e, i) => clean({ id: uid() + i, at: now + i, date: today(), ...e }));
    if (mode === 'demo') return Echo.add(list), Promise.resolve(list);
    return queue(async () => {
      let n = 0, k; do k = today() + '~' + dev + '~' + n++; while ((sizes.get(k) || 0) > 220);
      let ref = DB.doc('ledger/' + k); const body = { e: Object.fromEntries(list.map(e => [e.id, e])) };
      if (!known.has(k)) { const s = await once(() => ref.get()); if (s.exists) known.add(k); else if (s.metadata.fromCache) { k += '~' + uid(); ref = DB.doc('ledger/' + k); } }
      await once(() => known.has(k) ? ref.update(body) : ref.set(body)); known.add(k); Echo.add(list, k); return list;
    });
  },
  patch(id, c) { c = clean(c); if (mode === 'demo') return Echo.patch(id, c), Promise.resolve(); return queue(async () => { await once(() => DB.doc('ledger/' + where.get(id)).update({ e: { [id]: c } })); Echo.patch(id, c); }); }
};
const mapOf = l => new Map(l.map(x => [x.id, x]));
function refresh() { I = mapOf(S.items); Cat = mapOf(S.categories); Cus = mapOf(S.customers); Sup = mapOf(S.suppliers); Off = mapOf(S.offers); Ent = mapOf(S.entries); B = Core.replay(S.items, S.entries, dec(), today()); draw(); }

let subs = [];
function listen() {
  const got = new Set(), need = ['config', ...COLS, 'ledger'];
  const timer = setTimeout(() => { stale = true; banner(); if (mode === 'wait') show($('main'), H`<div class="wait"><h1>Still trying to reach your data</h1><p>Check your connection. This page opens by itself as soon as the data arrives.</p></div>`); }, 10000);
  for (const col of need) subs.push(DB.collection(col).onSnapshot(snap => {
    if (col === 'config') S.settings = snap.docs.find(d => d.id === 'shop')?.data() || null;
    else if (col === 'ledger') { S.entries = []; where.clear(); known.clear(); sizes.clear(); for (const d of snap.docs) { const e = d.data().e || {}, ids = Object.keys(e); sizes.set(d.id, ids.length); known.add(d.id); for (const i of ids) { where.set(i, d.id); S.entries.push(e[i]); } } }
    else S[col] = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    if (!snap.metadata.fromCache || snap.size) got.add(col);
    if (!snap.metadata.fromCache) { got.add(col + '!'); if (need.every(c => got.has(c + '!'))) { clearTimeout(timer); stale = false; } }
    if (!need.every(c => got.has(c))) return;
    if (mode === 'wait' || mode === 'new' || (mode === 'live' && !S.settings && got.has('config!'))) mode = S.settings ? 'live' : got.has('config!') ? 'new' : 'wait';
    if (mode !== 'wait') refresh();
  }, e => { clearTimeout(timer); console.error(e); mode = 'off'; draw(); }));
  subs.push(() => clearTimeout(timer));
}
const hush = () => { subs.forEach(f => f()); subs = []; stale = false; };
async function connect() {
  if (window.claude?.use) {
    place = 'claude'; claude.use('downloads').then(d => { files = d; });
    const slow = setTimeout(() => { if (mode === 'wait') show($('main'), H`<div class="wait"><h1>Still opening your business</h1><p>This can take up to a minute. You can look around an example meanwhile.</p><p><button data-do="demo">Open the example</button></p></div>`); }, 9000);
    DB = await claude.use('db'); clearTimeout(slow);
  } else try { DB = await openBrowserDb(); navigator.storage?.persist?.().catch(() => {}); } catch (e) { console.error(e); }
  if (mode === 'demo') return;
  if (!DB) { mode = 'off'; return draw(); }
  listen();
}

/* ---------- files and backups ---------- */
async function saveFile(name, data, type = 'text/plain') {
  if (place === 'claude') { if (!files) return toast('Saving files works when you open this page signed in on claude.ai.'), false; try { await files.save({ filename: name, data }); return true; } catch (e) { console.error(e); return toast('The file was not saved.'), false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); return true;
}
const APP = 'mini-erp-books';
async function backup() { if (await saveFile('mini-erp-backup-' + today() + '.json', JSON.stringify({ app: APP, v: 2, saved: today(), ...S }), 'application/json') && mode === 'live') { ls.set('erp-backup', today()); banner(); } }
async function readBackup(f) { let d; try { d = JSON.parse(await f.text()); } catch {} return d?.app === APP && d.v === 2 && d.settings?.name && Array.isArray(d.entries) && COLS.every(c => Array.isArray(d[c])) ? d : null; }
async function restore(d) {
  const good = a => a.filter(x => x && typeof x.id === 'string' && /^[\w-]+$/.test(x.id)), parts = [], E = good(d.entries);
  for (let i = 0; i < E.length; i += 200) parts.push(E.slice(i, i + 200));
  if (DB.replaceAll) return DB.replaceAll([['config/shop', d.settings], ...COLS.flatMap(c => good(d[c]).map(x => [c + '/' + x.id, x])), ...parts.map((l, i) => ['ledger/restored~' + i, { e: Object.fromEntries(l.map(e => [e.id, e])) }])]);
  for (const c of COLS) for (const x of good(d[c])) if (!S[c].some(y => y.id === x.id)) await Store.save(c, x.id, x);
  const miss = E.filter(e => !Ent.has(e.id)); for (let i = 0; i < miss.length; i += 150) await Store.add(miss.slice(i, i + 150));
  if (!S.settings) await Store.save('config', 'shop', d.settings);
}
