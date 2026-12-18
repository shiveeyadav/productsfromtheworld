// Products from the World — shop front end (home, shop with country/range filters, product pages, basket, order page,
// info pages) and a small admin (import the Amazon listings file, edit products, see orders).
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '£' + (+n).toFixed(2), pmoney = p => '£' + (p / 100).toFixed(2);
let C = { products: [], countries: [], ranges: [], over: 100, pct: 25 }, cart = JSON.parse(localStorage.getItem('pfw_cart') || '[]');
const byId = id => C.products.find(p => p.id === id);
const VS = p => (p.variants && p.variants.length ? p.variants : [{ sku: p.id, n: 1, price: p.price, stock: p.stock }]), VAR = (p, sku) => VS(p).find(v => v.sku === sku) || VS(p)[0];
const pack = n => (n > 1 ? `Pack of ${n}` : 'Single'), firstVar = p => VS(p).find(v => v.stock !== 0) || VS(p)[0], soldOut = p => VS(p).every(v => v.stock === 0);
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2400); }
function go(p) { history.pushState(null, '', p); route(); }
document.addEventListener('click', e => { const a = e.target.closest('a[data-nav]'); if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); const h = a.getAttribute('href'); if (h.includes('#') && h.split('#')[0] === location.pathname) { document.getElementById(h.split('#')[1])?.scrollIntoView({ behavior: 'smooth' }); return; } go(h); } });
window.addEventListener('popstate', route);
const RNG = k => C.ranges.find(r => r.k === k) || { n: k, i: '🛒' }, CTY = k => C.countries.find(c => c.k === k) || { n: k, f: '🌍' };
const pimg = (p, cls = '') => p.img ? `<img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy" class="${cls}">` : `<div class="ph" aria-hidden="true">${RNG(p.range).i}</div>`;
const SOON = [['es', 'Spain', '🇪🇸'], ['it', 'Italy', '🇮🇹'], ['gr', 'Greece', '🇬🇷'], ['fr', 'France', '🇫🇷']];

// ---------- basket ----------
function saveCart() { cart = cart.filter(l => byId(l.id)); cart.forEach(l => { l.v = VAR(byId(l.id), l.v).sku; }); localStorage.setItem('pfw_cart', JSON.stringify(cart)); $('#bagn').textContent = cart.reduce((n, l) => n + l.qty, 0); }
function add(id, q = 1, sku) { const p = byId(id); if (!p) return; const v = sku ? VAR(p, sku) : firstVar(p), l = cart.find(x => x.id === id && x.v === v.sku), max = v.stock ?? 99; if (l) l.qty = Math.min(max, l.qty + q); else cart.push({ id, v: v.sku, qty: Math.min(max, q) }); saveCart(); openBag(); }
function totals() { const sub = cart.reduce((n, l) => n + Math.round(VAR(byId(l.id), l.v).price * 100) * l.qty, 0), disc = sub >= C.over * 100 ? Math.round(sub * C.pct / 100) : 0; return { sub, disc, total: sub - disc }; }
// products to suggest in the basket so it reaches the 25% off: same ranges as what's in it, best fit for what's missing
function upsell(left) {
  const inCart = new Set(cart.map(l => l.id)), ranges = new Set(cart.map(l => (byId(l.id) || {}).range));
  const pool = C.products.filter(p => !inCart.has(p.id) && !soldOut(p) && p.img).map(p => ({ p, v: firstVar(p) }));
  const fit = x => (ranges.has(x.p.range) ? 0 : 1) * 1e6 + Math.abs(x.v.price * 100 - Math.min(left, 2500));
  const pick = pool.sort((a, b) => fit(a) - fit(b)).slice(0, 3); if (!pick.length) return '';
  return `<div class="ups"><b>Add one of these to get closer</b>${pick.map(({ p, v }) => `<div class="up"><img src="${esc(p.img)}" alt=""><a href="/p/${p.slug}" data-nav>${esc(p.name)}</a><span>${money(v.price)}</span><button class="btn small go" data-up="${p.id}" aria-label="Add ${esc(p.name)}">+ Add</button></div>`).join('')}</div>`;
}
function openBag() {
  saveCart(); const t = totals(), left = Math.max(0, C.over * 100 - t.sub);
  $('#dpanel').innerHTML = `<div class="dh"><h2>Your basket</h2><button class="btn small" id="bx" aria-label="Close basket">✕</button></div>
    <div class="dl">${cart.map((l, i) => { const p = byId(l.id), v = VAR(p, l.v); return `<div class="li"><div class="t">${p.img ? `<img src="${esc(p.img)}" alt="">` : RNG(p.range).i}</div><div><b>${esc(p.name)}</b><span class="dim small">${VS(p).length > 1 || v.n > 1 ? pack(v.n) + ' · ' : ''}${money(v.price)}</span><br><div class="qty"><button data-dec="${i}" aria-label="One less">−</button><span>${l.qty}</span><button data-inc="${i}" aria-label="One more">+</button></div></div><div style="text-align:right"><b>${money(v.price * l.qty)}</b><button class="rm" data-rm="${i}">Remove</button></div></div>`; }).join('') || '<p class="dim" style="padding:30px 0;text-align:center">Your basket is empty.</p>'}</div>
    ${cart.length ? `<div class="df">${t.disc ? `<div class="prog">🎉 You're saving <b>${C.pct}%</b> on this order.</div>` : `<div class="prog">Add <b>${pmoney(left)}</b> more to get <b>${C.pct}% off</b> your whole order.<div class="bar"><i style="width:${Math.min(100, t.sub / C.over)}%"></i></div></div>${upsell(left)}`}
      <div class="tot"><span>Subtotal</span><span>${pmoney(t.sub)}</span></div>${t.disc ? `<div class="tot off"><span>${C.pct}% off (over £${C.over})</span><span>−${pmoney(t.disc)}</span></div>` : ''}<div class="tot"><span>Delivery</span><span>Free</span></div>
      <div class="tot big"><span>Total</span><span>${pmoney(t.total)}</span></div><p class="dim small" style="margin:4px 0 12px">Prices include VAT where it applies.</p>
      <button class="btn go wide" id="co" ${C.checkout ? '' : 'disabled'}>${C.checkout ? 'Checkout securely' : 'Checkout coming soon'}</button></div>` : ''}`;
  $('#drawer').hidden = false; $('#bx').onclick = closeBag; $('#dbg').onclick = closeBag;
  $$('[data-inc]').forEach(b => b.onclick = () => { const l = cart[+b.dataset.inc]; if (l && l.qty < (VAR(byId(l.id), l.v).stock ?? 99)) l.qty++; openBag(); });
  $$('[data-dec]').forEach(b => b.onclick = () => { const l = cart[+b.dataset.dec]; if (!l) return; l.qty--; if (l.qty < 1) cart = cart.filter(x => x !== l); openBag(); });
  $$('[data-rm]').forEach(b => b.onclick = () => { const l = cart[+b.dataset.rm]; cart = cart.filter(x => x !== l); openBag(); });
  $$('[data-up]').forEach(b => b.onclick = () => add(b.dataset.up));
  $$('#dpanel [data-nav]').forEach(a => a.addEventListener('click', closeBag));
  if ($('#co')) $('#co').onclick = async () => { $('#co').disabled = true; $('#co').textContent = 'Opening secure checkout…'; try { const r = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: cart }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); location.href = j.url; } catch (e) { toast(e.message); $('#co').disabled = false; $('#co').textContent = 'Checkout securely'; } };
}
function closeBag() { $('#drawer').hidden = true; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBag(); });
$('#bag').onclick = openBag;
$('#sf').onsubmit = e => { e.preventDefault(); go('/shop?q=' + encodeURIComponent($('#sq').value.trim())); };
const card = p => `<div class="pc"><a class="im" href="/p/${p.slug}" data-nav aria-label="${esc(p.name)}">${pimg(p)}<span class="fl">${CTY(p.country).f} ${esc(CTY(p.country).n)}</span>${soldOut(p) ? '<span class="so">Sold out</span>' : ''}</a>
  <div class="in"><a class="nm" href="/p/${p.slug}" data-nav>${esc(p.name)}</a><span class="sz">${[p.size, VS(p).length > 1 ? VS(p).map(v => v.n > 1 ? v.n : 1).join(' · ') + ' pack' : VS(p)[0].n > 1 ? pack(VS(p)[0].n) : ''].filter(Boolean).map(esc).join(' — ')}</span><div class="bt"><span class="price">${VS(p).length > 1 ? '<small>from</small> ' : ''}${money(firstVar(p).price)}</span>${VS(p).length > 1 ? `<a class="add" href="/p/${p.slug}" data-nav aria-label="Choose a size of ${esc(p.name)}">Choose</a>` : `<button class="add" data-add="${p.id}" ${soldOut(p) ? 'disabled' : ''} aria-label="Add ${esc(p.name)} to basket">Add</button>`}</div></div></div>`;
const bindAdd = () => $$('[data-add]').forEach(b => b.onclick = () => add(b.dataset.add));

// ---------- pages ----------
const firstMatch = (res, pool) => { const out = []; for (const re of res) { const p = pool.find(x => re.test(x.name) && x.img && !soldOut(x) && !out.includes(x)); if (p) out.push(p); } return out; };
const HERO = [/sardines in (?:olive|vegetable) oil/i, /gallo .*olive oil/i, /delta gold espresso|delta chavena filter/i, /regina chocolate/i, /compal.*peach|compal.*orange/i, /pastel|palmier/i];
const PICKS = [/bom petisco tuna in olive oil 120/i, /gallo olive oil classico extra virgin 750/i, /delta gold espresso/i, /feijoada/i, /qta jugais honey/i, /piri piri hot sauce 100/i, /sumol orange/i, /panicruzeiro palmiers 175/i, /macarico black olives/i, /cuetara maria biscuits/i, /dom duarte francesinha/i, /regina chocolate orange/i];
const saving = p => { const s = VS(p).find(v => v.n === 1), b = VS(p)[VS(p).length - 1]; return s && b.n > 1 && b.stock !== 0 ? Math.round((1 - b.price / b.n / s.price) * 100) : 0; };
function home() {
  const pt = C.countries.find(c => c.k === 'pt'), live = C.products.filter(p => !soldOut(p));
  const picks0 = firstMatch(PICKS, live), hero = firstMatch(HERO, live).concat(picks0).filter((p, i, a) => a.indexOf(p) === i).slice(0, 6), picks = picks0.concat(live.filter(p => p.featured)).filter((p, i, a) => a.indexOf(p) === i).slice(0, 8);
  const deals = live.filter(p => saving(p) >= 10).sort((a, b) => saving(b) - saving(a)).slice(0, 4);
  const rimg = k => (live.find(p => p.range === k && p.img) || {}).img;
  $('#view').innerHTML = `<section class="offer" aria-label="Our offers"><div class="of"><span class="ofi" aria-hidden="true">🚚</span><div><b>FREE SHIPPING</b><span>on every order, anywhere in the UK</span></div></div><div class="of hot"><span class="ofi" aria-hidden="true">🏷️</span><div><b>${C.pct}% OFF</b><span>every order over £${C.over}</span></div></div></section>
  <section class="hero"><div><h1>Good food, from the places it's made.</h1><p>Tinned fish, olive oil, biscuits, Delta coffee, Compal juices and the ready meals Portuguese families grow up with. More countries coming soon.</p>
      <div class="row"><a class="btn go" href="/shop" data-nav>Shop all products</a><a class="btn" href="/shop?country=pt" data-nav>🇵🇹 From Portugal</a></div>
      <ul class="hl"><li><b>${pt ? pt.count : C.products.length}</b> products</li><li><b>Free</b> UK delivery</li><li><b>${C.pct}% off</b> over £${C.over}</li></ul></div>
    <div class="azul" role="img" aria-label="Portuguese products on an azulejo tile background">${hero.map((p, i) => `<a class="tile t${i}" href="/p/${p.slug}" data-nav aria-label="${esc(p.name)}"><img src="${esc(p.img)}" alt=""></a>`).join('')}
      <div class="stamp"><span class="fl">🇵🇹</span><div><b>Now in: Portugal</b><span class="dim">${pt ? pt.count + ' products' : 'Products arriving soon'} · free UK delivery</span></div></div></div></section>
  <section class="sec" id="ranges"><div class="sech"><h2>Shop by range</h2><a href="/shop" data-nav>All products →</a></div><div class="ranges">${C.ranges.map(r => { const im = rimg(r.k); return `<a class="rng" href="/shop?range=${r.k}" data-nav><span class="ri">${im ? `<img src="${esc(im)}" alt="" loading="lazy">` : `<i>${r.i}</i>`}</span><b>${esc(r.n)}</b><span>${r.count} product${r.count === 1 ? '' : 's'}</span></a>`; }).join('') || '<p class="dim">Products are being added.</p>'}</div></section>
  ${picks.length ? `<section class="sec"><div class="sech"><h2>Portuguese favourites</h2><a href="/shop" data-nav>See everything →</a></div><div class="grid">${picks.map(card).join('')}</div></section>` : ''}
  <section class="sec"><div class="band"><div><h2>${C.pct}% off your whole order over £${C.over}</h2><p>Fill the cupboard: the discount comes off automatically at checkout, and delivery is always free.</p></div><a class="btn" href="/shop" data-nav>Start shopping</a></div></section>
  ${deals.length ? `<section class="sec"><div class="sech"><h2>Save more by the pack</h2><a href="/shop?sort=low" data-nav>All products →</a></div><div class="grid">${deals.map(p => card(p).replace('<span class="fl">', `<span class="sv">Save ${saving(p)}%</span><span class="fl">`)).join('')}</div></section>` : ''}
  ${(() => { const seen = JSON.parse(localStorage.getItem('pfw_seen') || '[]').map(id => C.products.find(p => p.id === id)).filter(p => p && !soldOut(p)).slice(0, 4);
    return seen.length ? `<section class="sec"><div class="sech"><h2>Recently viewed</h2></div><div class="grid">${seen.map(card).join('')}</div></section>` : ''; })()}
  <section class="sec"><div class="sech"><h2>Shop by country</h2></div><div class="countries">
    ${C.countries.map(c => `<a class="cty" href="/shop?country=${c.k}" data-nav><span class="fl">${c.f}</span><b>${esc(c.n)}</b><span>${c.count} product${c.count === 1 ? '' : 's'}</span></a>`).join('')}
    ${SOON.filter(([k]) => !C.countries.some(c => c.k === k)).slice(0, Math.max(1, 4 - C.countries.length)).map(([, n, f]) => `<div class="cty soon"><span class="fl">${f}</span><b>${n}</b><span>Coming soon</span></div>`).join('')}</div></section>`;
  bindAdd();
}
function shop() {
  const q = new URLSearchParams(location.search), st = { country: q.get('country') || '', ranges: (q.get('range') || '').split(',').filter(Boolean), q: q.get('q') || '', sort: q.get('sort') || 'popular' };
  const sync = () => { const s = new URLSearchParams(); if (st.country) s.set('country', st.country); if (st.ranges.length) s.set('range', st.ranges.join(',')); if (st.q) s.set('q', st.q); if (st.sort !== 'popular') s.set('sort', st.sort); history.replaceState(null, '', '/shop' + (s.toString() ? '?' + s : '')); draw(); };
  const draw = () => {
    const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    let list = C.products.filter(p => (!st.country || p.country === st.country) && (!st.ranges.length || st.ranges.includes(p.range)) && words.every(w => (p.name + ' ' + p.brand + ' ' + RNG(p.range).n).toLowerCase().includes(w)));
    list = st.sort === 'low' ? list.sort((a, b) => a.price - b.price) : st.sort === 'high' ? list.sort((a, b) => b.price - a.price) : st.sort === 'new' ? list.sort((a, b) => b.created - a.created) : st.sort === 'az' ? list.sort((a, b) => a.name.localeCompare(b.name)) : list.sort((a, b) => (b.featured - a.featured) || (soldOut(a) - soldOut(b)));
    const inCountry = C.products.filter(p => !st.country || p.country === st.country), title = st.q ? `“${esc(st.q)}”` : st.ranges.length === 1 ? esc(RNG(st.ranges[0]).n) : st.country ? `${CTY(st.country).f} ${esc(CTY(st.country).n)}` : 'All products';
    $('#view').innerHTML = `<div class="shop"><aside class="filters" id="fil" aria-label="Filters"><h3>COUNTRY</h3><label><input type="radio" name="c" value="" ${!st.country ? 'checked' : ''}> All countries <span>${C.products.length}</span></label>
        ${C.countries.map(c => `<label><input type="radio" name="c" value="${c.k}" ${st.country === c.k ? 'checked' : ''}> ${c.f} ${esc(c.n)} <span>${c.count}</span></label>`).join('')}
        <h3>RANGE</h3>${C.ranges.map(r => { const n = inCountry.filter(p => p.range === r.k).length; return n ? `<label><input type="checkbox" value="${r.k}" data-r ${st.ranges.includes(r.k) ? 'checked' : ''}> ${r.i} ${esc(r.n)} <span>${n}</span></label>` : ''; }).join('')}
        ${st.country || st.ranges.length || st.q ? '<p><a href="/shop" data-nav>Clear filters</a></p>' : ''}</aside>
      <section><div class="fbar"><div><h1>${title}</h1><span class="dim">${list.length} product${list.length === 1 ? '' : 's'}</span></div><div class="row"><button class="btn small mfil" id="mf">Filters</button>
        <select id="sort" aria-label="Sort">${[['popular', 'Most popular'], ['new', 'New in'], ['low', 'Price: low to high'], ['high', 'Price: high to low'], ['az', 'Name A–Z']].map(([v, n]) => `<option value="${v}" ${st.sort === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
        <div class="grid">${list.map(card).join('') || `<div class="empty" style="grid-column:1/-1">No products match. <a href="/shop" data-nav>See all products</a></div>`}</div></section></div>`;
    $$('[name=c]').forEach(r => r.onchange = () => { st.country = r.value; st.ranges = []; sync(); });
    $$('[data-r]').forEach(c => c.onchange = () => { st.ranges = $$('[data-r]').filter(x => x.checked).map(x => x.value); sync(); });
    $('#sort').onchange = e => { st.sort = e.target.value; sync(); }; $('#mf').onclick = () => $('#fil').classList.toggle('open'); bindAdd();
  };
  $('#sq').value = st.q; draw();
}
function product(slug) {
  const p = C.products.find(x => x.slug === slug); if (!p) return notFound(); let q = 1, cur = firstVar(p); const multi = VS(p).length > 1 || VS(p)[0].n > 1;
  const rel = C.products.filter(x => x.id !== p.id && x.range === p.range && !soldOut(x)).slice(0, 4);
  $('#view').innerHTML = `<div class="pp"><div class="pim">${pimg(p)}</div><div><div class="crumbs"><a href="/shop?country=${p.country}" data-nav>${CTY(p.country).f} ${esc(CTY(p.country).n)}</a> · <a href="/shop?range=${p.range}" data-nav>${esc(RNG(p.range).n)}</a></div>
    <h1>${esc(p.name)}</h1>${p.brand ? `<p class="dim">by ${esc(p.brand)}${p.size ? ' · ' + esc(p.size) : ''}</p>` : p.size ? `<p class="dim">${esc(p.size)}</p>` : ''}
    ${multi ? `<div class="packs" role="radiogroup" aria-label="Pack size">${VS(p).map(v => `<button role="radio" data-v="${esc(v.sku)}" ${v.stock === 0 ? 'disabled' : ''}><b>${pack(v.n)}</b><span>${money(v.price)}</span>${v.n > 1 ? `<i>${money(v.price / v.n)} each</i>` : ''}</button>`).join('')}</div>` : ''}
    <div class="price" id="pp">${money(cur.price)}</div><div class="vat">Price includes VAT where it applies</div>
    <div class="poff"><div>🚚 <b>FREE SHIPPING</b> on this order</div><div>🏷️ <b>${C.pct}% OFF</b> when your basket is over £${C.over}</div></div>
    <div class="row" style="margin-top:20px">${soldOut(p) ? '<b>Sold out</b>' : `<div class="qty"><button id="qd" aria-label="One less">−</button><span id="qv">1</span><button id="qi" aria-label="One more">+</button></div><button class="btn go" id="pa">Add to basket</button>`}</div>
    <ul class="ticks"><li>Free delivery on every UK order</li><li>${C.pct}% off your whole order over £${C.over}</li><li>Made in ${esc(CTY(p.country).n)}</li></ul>
    ${p.bullets.length ? `<div class="info"><ul>${p.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul></div>` : ''}${p.desc ? `<div class="info"><p>${esc(p.desc)}</p></div>` : ''}</div></div>
    ${rel.length ? `<section class="sec"><h2>More ${esc(RNG(p.range).n.toLowerCase())}</h2><div class="grid">${rel.map(card).join('')}</div></section>` : ''}`;
  const pick = v => { cur = v; const im = $('.pim img'), src = v.img || p.img; if (im && src && im.getAttribute('src') !== src) im.src = src; $$('[data-v]').forEach(b => b.setAttribute('aria-checked', b.dataset.v === v.sku)); $('#pp').textContent = money(v.price); q = Math.min(q, v.stock ?? 99); if ($('#qv')) $('#qv').textContent = q; }; $$('[data-v]').forEach(b => b.onclick = () => pick(VAR(p, b.dataset.v))); if (multi) pick(cur);
  if ($('#pa')) { $('#qi').onclick = () => { q = Math.min(cur.stock ?? 99, q + 1); $('#qv').textContent = q; }; $('#qd').onclick = () => { q = Math.max(1, q - 1); $('#qv').textContent = q; }; $('#pa').onclick = () => add(p.id, q, cur.sku); }
  const seen = JSON.parse(localStorage.getItem('pfw_seen') || '[]').filter(x => x !== p.id); seen.unshift(p.id); localStorage.setItem('pfw_seen', JSON.stringify(seen.slice(0, 12)));
  // phones: a bar with the price and Add to basket stays at the bottom once the main button scrolls away
  if ($('#pa')) { const bar = document.createElement('div'); bar.className = 'sticky-add'; bar.innerHTML = `<div><b>${esc(p.name)}</b><span id="sap">${money(cur.price)}</span></div><button class="btn go">Add to basket</button>`; $('#view').appendChild(bar);
    bar.querySelector('button').onclick = () => add(p.id, q, cur.sku); const chk = () => { const b = document.getElementById('pa'); if (!b || !bar.isConnected) return removeEventListener('scroll', chk); bar.classList.toggle('on', b.getBoundingClientRect().bottom < 0); }; addEventListener('scroll', chk, { passive: true }); chk();
    $$('[data-v]').forEach(b => b.addEventListener('click', () => { $('#sap').textContent = money(cur.price); })); }
  bindAdd(); document.title = p.name + ' · Products from the World';
}
async function order() {
  const s = new URLSearchParams(location.search).get('s'); $('#view').innerHTML = '<div class="page"><p class="dim">Confirming your order…</p></div>';
  try { const r = await fetch('/api/order?s=' + encodeURIComponent(s)); const j = await r.json(); if (!r.ok) throw new Error(j.error); const o = j.order; cart = []; saveCart();
    $('#view').innerHTML = `<div class="page"><h1>Thank you${o.name ? ', ' + esc(o.name.split(' ')[0]) : ''}!</h1><p>Your order <b>${esc(o.no)}</b> is confirmed. We've e-mailed a receipt to ${esc(o.email)}.</p>
      <div class="card">${o.items.map(i => `<div class="tot"><span>${i.qty} × ${esc(i.name)}</span><span>${pmoney(i.amount)}</span></div>`).join('')}${o.disc ? `<div class="tot off"><span>Discount</span><span>−${pmoney(o.disc)}</span></div>` : ''}<div class="tot"><span>Delivery</span><span>Free</span></div><div class="tot big"><span>Total paid</span><span>${pmoney(o.total)}</span></div></div>
      <p class="dim">We pack orders within 1–2 working days. <a href="/shop" data-nav>Keep shopping</a></p></div>`;
  } catch (e) { $('#view').innerHTML = `<div class="page"><h1>Hmm</h1><p>${esc(e.message)}</p><p>If you were charged, please <a href="/contact" data-nav>contact us</a>.</p></div>`; }
}
const info = { delivery: ['Delivery & returns', `<h3>Free UK delivery</h3><p>Every order ships free to any UK address, with no minimum spend. We pack orders within 1–2 working days; most arrive 2–4 working days after dispatch.</p><h3>${'{pct}'}% off orders over £${'{over}'}</h3><p>When your basket reaches £${'{over}'}, ${'{pct}'}% comes off the whole order automatically.</p><h3>Returns</h3><p>Food can't be returned once opened. If something arrives damaged or isn't what you ordered, contact us within 14 days with a photo and we'll replace it or refund you.</p><h3>Prices</h3><p>Prices are final and include VAT where it applies (most food is zero-rated in the UK).</p>`],
  about: ['About us', `<p>Products from the World brings food from the countries it comes from to kitchens across the UK. We started with Portugal: the tinned fish, olive oil, biscuits, sweets and coffee that Portuguese families buy every week.</p><p>More countries are on the way. If there's something from home you miss, <a href="/contact" data-nav>tell us</a> and we'll try to bring it in.</p>`] };
function infoPage(k) { const [t, h] = info[k]; $('#view').innerHTML = `<div class="page"><h1>${t}</h1>${h.replace(/\{pct\}/g, C.pct).replace(/\{over\}/g, C.over)}</div>`; }
function contact() {
  $('#view').innerHTML = `<div class="page"><h1>Contact us</h1><p class="dim">Questions about an order or a product? We reply within one working day.</p><form id="cf" class="card"><label>Name<input id="cn" type="text" maxlength="80" autocomplete="name"></label><br><label>Email<input id="ce" type="email" required autocomplete="email"></label><br><label>Message<textarea id="ct" rows="5" required maxlength="3000"></textarea></label><br><button class="btn go">Send</button></form></div>`;
  $('#cf').onsubmit = async e => { e.preventDefault(); const r = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: $('#cn').value, email: $('#ce').value, text: $('#ct').value }) }); const j = await r.json(); if (!r.ok) return toast(j.error); $('#cf').innerHTML = '<p><b>Thanks!</b> We got your message and will reply soon.</p>'; };
}
function notFound() { $('#view').innerHTML = '<div class="page"><h1>Not found</h1><p>That page doesn\'t exist. <a href="/shop" data-nav>Browse the shop</a></p></div>'; }

// ---------- admin ----------
let tok = localStorage.getItem('pfw_admin') || '';
async function aapi(path, opts = {}) { const r = await fetch('/api/admin/' + path, { method: opts.method || (opts.body !== undefined || opts.raw ? 'POST' : 'GET'), headers: { ...(opts.raw ? {} : { 'Content-Type': 'application/json' }), Authorization: 'Bearer ' + tok }, body: opts.raw || (opts.body !== undefined ? JSON.stringify(opts.body) : undefined) });
  const j = await r.json().catch(() => ({})); if (r.status === 401) { tok = ''; localStorage.removeItem('pfw_admin'); } if (!r.ok) throw new Error(j.error || 'Error'); return j; }
async function admin() {
  if (!tok) { $('#view').innerHTML = `<div class="page" style="max-width:420px"><h1>Shop admin</h1><form id="al" class="card"><label>Password<input id="ap" type="password" autocomplete="current-password" required></label><br><button class="btn go">Log in</button><p id="ae" style="color:var(--red)"></p></form></div>`;
    $('#al').onsubmit = async e => { e.preventDefault(); try { const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('#ap').value }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); tok = j.token; localStorage.setItem('pfw_admin', tok); admin(); } catch (er) { $('#ae').textContent = er.message; } }; return; }
  let D; try { D = await aapi('data'); } catch (e) { return admin(); } let tab = 'products', filt = '';
  const draw = () => {
    $('#view').innerHTML = `<div class="adm"><div class="row" style="justify-content:space-between"><h1 style="margin:0">Shop admin</h1><span class="dim">${D.products.length} products · ${D.orders.length} orders · payments ${D.checkout ? 'on' : '<b>off</b> (add STRIPE_SECRET_KEY)'}</span></div>
      <div class="atabs">${[['products', 'Products'], ['import', 'Import'], ['orders', 'Orders (' + D.orders.length + ')'], ['messages', 'Messages (' + D.messages.length + ')']].map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</div><div id="ab"></div></div>`;
    $$('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; draw(); }); const A = $('#ab');
    if (tab === 'import') { A.innerHTML = `<div class="card"><h3>Import products</h3><p class="dim">Upload Amazon's <b>All Listings Report</b> (.txt), an Amazon upload flat file (.txt/.csv) or any CSV with a name and price column. Pack sizes of the same product (e.g. PTG-10121-X3 and PTG-10121-X6) become one product with a size choice. Existing products are updated, new ones are added. Prices are used exactly as they are (final, VAT already in).</p>
        <div class="row"><label>Country for these products <select id="icn">${D.countries.map(c => `<option value="${c.k}" ${c.k === 'pt' ? 'selected' : ''}>${c.f} ${c.n}</option>`).join('')}</select></label><label>Only SKUs starting with <input id="ionly" placeholder="e.g. PTG-, TREVI- (blank = all)" style="width:220px"></label><input type="file" id="if" accept=".txt,.csv,.tsv"><button class="btn go" id="igo">Import</button></div><p id="ir"></p></div>`;
      $('#igo').onclick = async () => { const f = $('#if').files[0]; if (!f) return toast('Pick a file'); $('#ir').textContent = 'Importing…'; try { const r = await aapi('import?country=' + $('#icn').value + '&only=' + encodeURIComponent($('#ionly').value), { raw: await f.arrayBuffer() }); $('#ir').innerHTML = `✓ <b>${r.added}</b> added, <b>${r.updated}</b> updated, ${r.skipped} skipped. ${r.total} products in the shop.`; D = await aapi('data'); C = await (await fetch('/api/catalog')).json(); } catch (e) { $('#ir').textContent = '⚠ ' + e.message; } }; }
    if (tab === 'products') { const L = D.products.filter(p => !filt || (p.name + p.sku + p.asin).toLowerCase().includes(filt.toLowerCase()));
      A.innerHTML = `<div class="row" style="margin-bottom:10px"><input type="search" id="af" placeholder="Search name, SKU, ASIN" value="${esc(filt)}" style="max-width:320px"><span class="dim small">Changes save automatically. Click a picture to upload a new one.</span></div>
        <table class="t"><thead><tr><th></th><th>Product</th><th>Price £</th><th>Country</th><th>Range</th><th>Stock</th><th>Shown</th><th>Featured</th></tr></thead><tbody>${L.slice(0, 400).map(p => `<tr data-id="${p.id}"><td><label class="th" title="Upload picture">${p.img ? `<img src="${esc(p.img)}" alt="">` : '📷'}<input type="file" accept="image/*" data-img hidden></label></td>
          <td><input data-k="name" value="${esc(p.name)}" style="min-width:260px"><div class="dim small">${esc(p.sku)}${p.asin ? ' · ' + esc(p.asin) : ''}</div></td><td>${p.variants.length > 1 || p.variants[0].n > 1 ? p.variants.map(v => `<div class="vrow"><span class="dim small">${pack(v.n)}</span><input data-vp="${esc(v.sku)}" type="number" step="0.01" min="0.01" value="${v.price}" style="width:80px" aria-label="${pack(v.n)} price"></div>`).join('') : `<input data-k="price" type="number" step="0.01" min="0.01" value="${p.price}" style="width:90px">`}</td>
          <td><select data-k="country">${D.countries.map(c => `<option value="${c.k}" ${p.country === c.k ? 'selected' : ''}>${c.f} ${c.n}</option>`).join('')}</select></td><td><select data-k="range">${D.ranges.map(r => `<option value="${r.k}" ${p.range === r.k ? 'selected' : ''}>${r.i} ${r.n}</option>`).join('')}</select></td>
          <td><input data-k="stock" type="number" min="0" value="${p.stock ?? ''}" placeholder="∞" style="width:70px"></td><td><input type="checkbox" data-b="visible" ${p.visible ? 'checked' : ''} aria-label="Shown"></td><td><input type="checkbox" data-b="featured" ${p.featured ? 'checked' : ''} aria-label="Featured"></td></tr>`).join('')}</tbody></table>${L.length > 400 ? `<p class="dim">Showing 400 of ${L.length}. Search to find others.</p>` : ''}${!D.products.length ? '<div class="empty">No products yet. Use the Import tab.</div>' : ''}`;
      $('#af').oninput = e => { filt = e.target.value; clearTimeout(window._ft); window._ft = setTimeout(() => { draw(); $('#af').focus(); $('#af').setSelectionRange(filt.length, filt.length); }, 300); };
      $$('tr[data-id]').forEach(tr => { const pid = tr.dataset.id, upd = async body => { try { const x = await aapi('products/' + pid, { method: 'PUT', body }); Object.assign(D.products.find(p => p.id === pid), x); toast('Saved'); } catch (e) { toast(e.message); } };
        $$('[data-k]', tr).forEach(i => i.onchange = () => upd({ [i.dataset.k]: i.dataset.k === 'stock' && i.value === '' ? null : i.value })); $$('[data-b]', tr).forEach(i => i.onchange = () => upd({ [i.dataset.b]: i.checked })); $$('[data-vp]', tr).forEach(i => i.onchange = () => upd({ variant: i.dataset.vp, price: i.value }));
        $('[data-img]', tr).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const x = await aapi('image/' + pid, { raw: f }); Object.assign(D.products.find(p => p.id === pid), x); draw(); toast('Picture saved'); } catch (er) { toast(er.message); } }; }); }
    if (tab === 'orders') A.innerHTML = D.orders.map(o => `<div class="card"><div class="row" style="justify-content:space-between"><b>${esc(o.no)} · ${pmoney(o.total)}</b><span class="dim">${new Date(o.at).toLocaleString('en-GB')}</span></div>
        <p>${esc(o.name)} · ${esc(o.email)} · ${esc(o.phone || '')}<br><span class="dim">${esc([o.address.line1, o.address.line2, o.address.city, o.address.postal_code].filter(Boolean).join(', '))}</span></p>
        ${o.items.map(i => `<div>${i.qty} × ${esc(i.name)} — ${pmoney(i.amount)}</div>`).join('')}${o.disc ? `<div class="dim">Discount −${pmoney(o.disc)}</div>` : ''}
        <div class="row" style="margin-top:8px"><select data-os="${o.id}">${['paid', 'packed', 'shipped', 'cancelled'].map(s => `<option ${o.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select><input data-ot="${o.id}" placeholder="Tracking number" value="${esc(o.tracking || '')}" style="max-width:240px"></div></div>`).join('') || '<div class="empty">No orders yet.</div>';
    if (tab === 'messages') A.innerHTML = D.messages.map(m => `<div class="card"><b>${esc(m.name || 'Someone')}</b> · <a href="mailto:${esc(m.email)}">${esc(m.email)}</a> <span class="dim small">${new Date(m.at).toLocaleString('en-GB')}</span><p>${esc(m.text)}</p></div>`).join('') || '<div class="empty">No messages yet.</div>';
    $$('[data-os]').forEach(s => s.onchange = () => aapi('orders/' + s.dataset.os, { method: 'PUT', body: { status: s.value } }).then(() => toast('Saved')));
    $$('[data-ot]').forEach(s => s.onchange = () => aapi('orders/' + s.dataset.ot, { method: 'PUT', body: { tracking: s.value } }).then(() => toast('Saved')));
  };
  draw();
}

// ---------- router ----------
function route() {
  const p = location.pathname; closeBag(); scrollTo(0, 0); let m;
  $$('.nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === p + location.search));
  if (p === '/') home(); else if (p === '/shop') shop(); else if ((m = p.match(/^\/p\/([\w-]+)$/))) product(m[1]); else if (p === '/basket') { shop(); openBag(); } else if (p === '/order') order();
  else if (p === '/delivery' || p === '/about') infoPage(p.slice(1)); else if (p === '/contact') contact(); else if (p === '/admin') admin(); else notFound();
  if (p !== '/' && !p.startsWith('/p/')) document.title = 'Products from the World';
}
(async () => { try { C = await (await fetch('/api/catalog')).json(); } catch (_) {} saveCart(); route(); })();
