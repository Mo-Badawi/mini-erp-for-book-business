/* Events and start-up. */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (!e.target.closest('.drop') && b?.dataset.do !== 'menu' && $('newmenu')) menus();
  if (!e.target.closest('.picker')) for (const h of document.querySelectorAll('.hits')) h.replaceChildren();
  if (b && !b.disabled) { e.preventDefault(); return Do[b.dataset.do]?.(b); }
  if (e.target.closest('a')) return menus();
  const r = e.target.closest('tr[data-go]'); if (r && !getSelection().toString()) go(r.dataset.go);
});
document.addEventListener('submit', e => e.preventDefault());
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset;
  if (d.list) { const s = listState(d.list); s.q = t.value; s.n = 50; fillList(d.list); }
  else if (d.pick) fillPicker(d.pick);
  else if (t.id === 'gq') globalHits();
  else if (t.id === 'posq') { ui.posQ = t.value; fillPos(); }
  else if (d.c) { cart[d.c] = t.type === 'checkbox' ? t.checked : t.value; if (d.c === 'deliver') $('cdel').hidden = !t.checked; const a = Cus.get(t.value)?.addr; if (d.c === 'cust' && a && !cart.addr) $('c-addr').value = cart.addr = a; if (d.c === 'code' || d.c === 'cust' || d.c === 'channel') drawCart(); else { drawCartSum(); keepCart(); } }
  else if (d.cq) { const l = cart.lines.find(x => x.p === d.cq), n = Math.floor(num(t.value)); if (n >= 1) l.q = n; drawCartSum(); keepCart(); }
  else if (d.cp) { const l = cart.lines.find(x => x.p === d.cp), n = num(t.value); if (n >= 0) l.price = n; drawCartSum(); keepCart(); }
  else if (d.e) { draft[d.e] = t.value; const a = Cus.get(t.value)?.addr; if (d.e === 'cust' && a && !draft.addr) $('e-addr').value = draft.addr = a; if (['code', 'cust', 'channel', 'date'].includes(d.e)) drawDraft(); else drawDraftSum(); }
  else if (d.eq) { const n = Math.floor(num(t.value)); if (n >= 1) draft.lines[d.eq].q = n; drawDraftSum(); }
  else if (d.ep) { const n = num(t.value); if (n >= 0) draft.lines[d.ep].price = n; drawDraftSum(); }
  else if (d.row != null) D.st.lines[d.row][d.f] = t.value;
  else if (d.cat) { const c = D.st.cats, i = c.indexOf(d.cat); i < 0 ? c.push(d.cat) : c.splice(i, 1); }
  if (D) Dlg[D.name].live?.(D.st);
});
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset;
  if (d.cq || d.cp) drawCart(); if (d.eq || d.ep) drawDraft(); if (d.r) { ui[d.r] = t.value; Views.reports.fill(); }
  if (D && ['d-type', 'd-kind', 'd-scope'].includes(t.id)) { drawDlg(true); $(t.id)?.focus(); }
  if (t.id === 'restore' && t.files[0]) { const b = await readBackup(t.files[0]); t.value = ''; if (!b) return toast('That file is not a backup from this app.'); if (mode === 'demo') return toast('Close the example first.'); pendingBackup = b; Open('restore'); }
});
function globalHits() {
  const q = $('gq').value.trim(), hit = (l, t, f, g) => l.filter(f).slice(0, 4).map(x => H`<a href="#${g(x)[0]}"><span>${g(x)[1]}<small>${t}</small></span><span class="num">${g(x)[2]}</span></a>`);
  if (!q) return show($('gq-hits'), '');
  const r = [hit(S.items, 'Item', p => has(q, p.name, p.author, p.sku), p => ['item-' + p.id, p.name, money(p.price)]), hit(S.customers, 'Customer', c => has(q, c.name, c.phone), c => ['customer-' + c.id, c.name, c.phone]), hit([...B.orders.values()].reverse(), 'Sales order', o => has(q, o.no, who(o.cust)), o => ['order-' + o.id, o.no + ', ' + who(o.cust), money(o.total)]), hit([...B.invoices.values()].reverse(), 'Invoice', v => has(q, v.no, who(v.so.cust)), v => ['invoice-' + v.id, v.no + ', ' + who(v.so.cust), money(v.total)]), hit(S.offers, 'Offer', o => has(q, o.name, o.code), o => ['offer-' + o.id, o.name, o.code]), hit([...B.pos.values()].reverse(), 'Purchase order', o => has(q, o.no, Sup.get(o.sup)?.name), o => ['purchase-' + o.id, o.no + ', ' + Sup.get(o.sup)?.name, money(o.total)])].flat();
  show($('gq-hits'), r.length ? r : H`<p>Nothing found.</p>`);
}
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && $('gq')) { e.preventDefault(); return $('gq').focus(); }
  if (e.key === 'Escape') { menus(); const h = document.querySelector('.hits:not(:empty)'); if (h) { e.preventDefault(); h.replaceChildren(); } return; }
  const box = t.closest?.('.picker'); if (box && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const l = [box.querySelector('input'), ...box.querySelectorAll('.hits>button,.hits>a')], i = l.indexOf(t) + (e.key === 'ArrowDown' ? 1 : -1); if (l[i]) { e.preventDefault(); l[i].focus(); } return; }
  if (e.key !== 'Enter' || t.tagName !== 'INPUT') return;
  if (t.dataset.pick || t.id === 'gq') { e.preventDefault(); t.closest('.picker').querySelector('.hits>button,.hits>a')?.click(); }
  else if (t.id === 'posq') { e.preventDefault(); const l = findItems(ui.posQ); if (ui.posQ.trim() && l.length === 1) { addCart(l[0].id); ui.posQ = t.value = ''; fillPos(); } else toast(l.length ? 'More than one item matches. Tap the right one.' : 'No item matches.'); }
  else if (t.id === 'w-name') { e.preventDefault(); document.querySelector('[data-do=createShop]').click(); }
  else if (D && !['d-sku', 'd-cat'].includes(t.id) && t.type !== 'checkbox') { e.preventDefault(); $('d-save')?.click(); }
});
addEventListener('hashchange', () => { menus(); if ($('gq')) { $('gq').value = ''; $('gq-hits').replaceChildren(); } draw(); scrollTo(0, 0); });
for (const ev of ['pointermove', 'pointerdown']) document.addEventListener(ev, e => { const s = e.target.closest?.('[data-tip]'), T = $('tip'); if (!s) return T.style.opacity = 0; T.textContent = s.dataset.tip; const r = s.getBoundingClientRect(), w = T.offsetWidth; T.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; T.style.top = r.top - 14 + 'px'; T.style.opacity = 1; }, { passive: true });
{ const s = document.createElement('style'); s.textContent = PAPER; document.head.append(s); }
/* inside Claude, a new version of the page reloads it: put back what was being typed */
{
  const h = window.claude?.hot, ids = ['name', 'addr', 'phone', 'taxNo', 'currency', 'dial', 'terms', 'foot'].map(x => 's-' + x).concat('w-name', 'w-cur', 'promo');
  const snap = () => ({ demo: mode === 'demo' && S, cart, draft, ui, f: ids.filter($).map(i => [i, $(i).value]), dlg: D && D.name !== 'restore' ? { ...D, v: vals() } : null });
  const boot = d => {
    d ||= {}; if (d.cart) cart = d.cart; if (d.draft) draft = d.draft; if (d.ui) Object.assign(ui, d.ui);
    if (d.demo) { S = d.demo; mode = 'demo'; refresh(); } connect();
    let n = 0; const t = setInterval(() => { if (++n > 100) return clearInterval(t); if (mode === 'wait') return; clearInterval(t); for (const [i, v] of d.f || []) if ($(i)) $(i).value = v; if (d.dlg && Dlg[d.dlg.name]) try { D = d.dlg; drawDlg(); for (let k = 0; k < 2; k++) { putVals(d.dlg.v); drawDlg(true); } dlg.showModal(); } catch (e) { console.error(e); D = null; } }, 100);
  };
  h?.snapshot?.(snap); h?.ready ? h.ready(boot) : boot(h?.data);
}
