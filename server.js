// Products from the World — an online food shop (UK, GBP). Products are grouped by country and by range.
// Prices are final (VAT already included where it applies), delivery is free, and orders of £100 or more get 25% off.
// Zero dependencies: Node 18+. Data in DATA_DIR (db.json + product images).
//
//   ADMIN_PASSWORD      password for /admin (products, import, orders)
//   STRIPE_SECRET_KEY   card payments with Stripe Checkout (GBP); without it the shop shows "checkout coming soon"
//   PUBLIC_URL          e.g. https://productsfromtheworld.com
//   DISCOUNT_OVER / DISCOUNT_PCT   (default 100 / 25)
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const PORT = process.env.PORT || 3000, DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data'), PUB = path.join(__dirname, 'public');
const IMG = path.join(DATA_DIR, 'img'); fs.mkdirSync(IMG, { recursive: true });
const ADMIN_PW = process.env.ADMIN_PASSWORD || '', STRIPE = process.env.STRIPE_SECRET_KEY || '', PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const OVER = +(process.env.DISCOUNT_OVER || 100), PCT = +(process.env.DISCOUNT_PCT || 25);

const DB_FILE = path.join(DATA_DIR, 'db.json');
let db = { products: {}, orders: {}, sessions: {}, countries: {}, ranges: {} };
try { db = { ...db, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; } catch (_) {}
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db)); fs.renameSync(DB_FILE + '.tmp', DB_FILE); }, 150); };
const id = (n = 8) => crypto.randomBytes(n).toString('base64url');
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
const slug = s => clean(s, 120).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'product';
const pence = n => Math.round(+n * 100);

// ---------- countries and ranges ----------
const COUNTRIES = { pt: ['Portugal', '🇵🇹'], es: ['Spain', '🇪🇸'], it: ['Italy', '🇮🇹'], fr: ['France', '🇫🇷'], gr: ['Greece', '🇬🇷'], br: ['Brazil', '🇧🇷'], in: ['India', '🇮🇳'], jp: ['Japan', '🇯🇵'], mx: ['Mexico', '🇲🇽'], tr: ['Turkey', '🇹🇷'], de: ['Germany', '🇩🇪'], pl: ['Poland', '🇵🇱'], gb: ['United Kingdom', '🇬🇧'], us: ['USA', '🇺🇸'], th: ['Thailand', '🇹🇭'], cn: ['China', '🇨🇳'], kr: ['Korea', '🇰🇷'], lb: ['Lebanon', '🇱🇧'], ma: ['Morocco', '🇲🇦'], ng: ['Nigeria', '🇳🇬'] };
const RANGES = [ // [key, name, icon, keywords used to sort imported products]
  ['fish', 'Tinned fish & seafood', '🐟', /sardin|tuna|atum|mackerel|cavala|octopus|polvo|squid|lula|cod|bacalh|anchov|fish|peixe|mussel|mexilh|clam|ameij|conserv|seafood|eel|enguia|salmon/i],
  ['oil', 'Olive oil & vinegar', '🫒', /olive oil|azeite|vinegar|vinagre|oil\b/i],
  ['olives', 'Olives & preserves', '🫙', /olive|azeitona|pickle|preserve|tremo|lupin/i],
  ['sweets', 'Sweets & biscuits', '🍪', /biscuit|bolacha|cookie|chocolate|sweet|doce|candy|caramel|wafer|pastel|cake|bolo|torr[aã]o|nougat|marzipan|ovos moles|sugar|açúcar|jam\b/i],
  ['spreads', 'Jams, honey & spreads', '🍯', /jam|compota|marmalade|marmelada|honey|mel\b|spread|doce de|quince/i],
  ['coffee', 'Coffee & tea', '☕', /coffee|caf[eé]|tea\b|ch[aá]\b|infusion|delta|nicola/i],
  ['spices', 'Spices & sauces', '🌶️', /piri|peri|spice|tempero|sauce|molho|salt\b|sal\b|pepper|pimenta|paprika|massa de|seasoning|garlic|alho|herb/i],
  ['pantry', 'Rice, pasta & pantry', '🍚', /rice|arroz|pasta|massa|flour|farinha|bean|feij|chickpea|grão|soup|sopa|cereal|bread|p[aã]o|cracker|tosta/i],
  ['cheese', 'Cheese & charcuterie', '🧀', /cheese|queijo|chouri|sausage|salami|presunto|ham\b|enchido|alheira|chorizo/i],
  ['drinks', 'Drinks', '🥤', /juice|sumo|soda|water|água|drink|beverage|lemonade|sumol|compal|wine|vinho|port\b|beer|cerveja|liqueur|licor/i],
  ['snacks', 'Snacks', '🥨', /snack|crisp|chips|batata frita|nut|amendo|almond|amêndoa|seed|popcorn|pretzel/i],
  ['gifts', 'Gift boxes', '🎁', /gift|hamper|box|cabaz|selection|kit\b|pack of|assort/i],
];
const guessRange = name => (RANGES.find(r => r[3].test(name)) || ['pantry'])[0];
const rangeName = k => (RANGES.find(r => r[0] === k) || [k, k])[1];

// ---------- product import (Amazon reports / flat files / CSV) ----------
function parseTable(text) {
  text = text.replace(/^\uFEFF/, ''); const first = text.split(/\r?\n/)[0] || ''; const sep = first.split('\t').length > first.split(',').length ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"' && cell === '') q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
function importRows(text, defaults) {
  const rows = parseTable(text); if (!rows.length) throw new Error('The file is empty.');
  // Amazon flat files have 1–2 template rows before the real header: find the header row by its column names
  let hi = rows.findIndex(r => r.some(c => /^(item[-_ ]name|title|product[-_ ]name|name)$/i.test(c.trim())) && r.some(c => /price/i.test(c)));
  if (hi < 0) hi = rows.findIndex(r => r.some(c => /item[-_ ]name|title|name/i.test(c))); if (hi < 0) throw new Error('Could not find a header row with a product name and a price.');
  const H = rows[hi].map(h => h.trim().toLowerCase().replace(/[\s-]+/g, '_')), col = (...ns) => { for (const n of ns) { const i = H.findIndex(h => h === n || h.startsWith(n)); if (i >= 0) return i; } return -1; };
  const c = { name: col('item_name', 'title', 'product_name', 'name'), sku: col('seller_sku', 'item_sku', 'sku', 'contribution_sku'), price: col('your_price', 'price', 'standard_price', 'purchasable_offer'), qty: col('quantity', 'fulfillment_availability', 'stock'),
    asin: col('asin1', 'asin'), ean: col('external_product_id', 'product_id', 'ean', 'gtin', 'barcode'), img: col('main_image_url', 'main_product_image_locator', 'image_url', 'image'), brand: col('brand_name', 'brand'), desc: col('product_description', 'item_description', 'description'),
    b1: col('bullet_point1', 'bullet_point'), b2: col('bullet_point2'), b3: col('bullet_point3'), country: col('country_of_origin', 'country'), range: col('range', 'category'), weight: col('item_weight', 'net_content', 'size_name', 'size'), status: col('status') };
  if (c.name < 0 || c.price < 0) throw new Error('The file needs a name column and a price column.');
  const ccode = v => { v = String(v || '').trim().toLowerCase(); if (COUNTRIES[v]) return v; const f = Object.entries(COUNTRIES).find(([, [n]]) => n.toLowerCase() === v); return f ? f[0] : null; };
  let added = 0, updated = 0, skipped = 0;
  for (const r of rows.slice(hi + 1)) {
    const g = k => (c[k] >= 0 ? clean(r[c[k]], 4000) : ''); const name = g('name'), price = parseFloat(g('price').replace(/[£,]/g, '').replace(/[^0-9.]/g, ''));
    if (!name || !(price > 0) || /^(inactive|incomplete)$/i.test(g('status'))) { skipped++; continue; }
    const sku = g('sku') || g('asin') || slug(name), ex = Object.values(db.products).find(p => p.sku === sku);
    const p = ex || { id: id(6), created: Date.now(), visible: true, country: defaults.country || 'pt', range: null };
    p.sku = sku; p.name = name.slice(0, 200); p.price = Math.round(price * 100) / 100; p.asin = g('asin') || p.asin || ''; p.ean = g('ean') || p.ean || ''; p.brand = g('brand') || p.brand || '';
    if (g('desc')) p.desc = g('desc').replace(/<[^>]+>/g, ' ').slice(0, 3000); const bullets = ['b1', 'b2', 'b3'].map(g).filter(Boolean); if (bullets.length) p.bullets = bullets;
    if (g('img') && /^https?:\/\//.test(g('img'))) p.imgUrl = g('img'); if (g('weight')) p.size = g('weight').slice(0, 40);
    const qty = g('qty'); p.stock = qty === '' ? (p.stock ?? null) : /amazon|afn|fba/i.test(qty) ? null : Math.max(0, parseInt(qty) || 0);
    p.country = ccode(g('country')) || p.country || defaults.country || 'pt'; p.range = (g('range') && RANGES.some(x => x[0] === g('range')) ? g('range') : null) || p.range || guessRange(name + ' ' + (p.brand || ''));
    if (!p.slug) { let s = slug(name), i = 2; while (Object.values(db.products).some(x => x.slug === s && x.id !== p.id)) s = slug(name) + '-' + i++; p.slug = s; }
    p.updated = Date.now(); if (!ex) { db.products[p.id] = p; added++; } else updated++;
  }
  save(); return { added, updated, skipped, total: Object.keys(db.products).length };
}
async function cacheImage(p) { // keep a copy of each product photo on our own server
  if (!p.imgUrl || p.img) return; try { const r = await fetch(p.imgUrl, { signal: AbortSignal.timeout(15000) }); if (!r.ok) return; const b = Buffer.from(await r.arrayBuffer()); const ext = b[0] === 0x89 ? 'png' : b[0] === 0xff ? 'jpg' : b.slice(8, 12).toString() === 'WEBP' ? 'webp' : null; if (!ext) return;
    const f = p.id + '-' + id(3) + '.' + ext; fs.writeFileSync(path.join(IMG, f), b); p.img = '/img/' + f; save(); } catch (_) {}
}
let imgQueue = false; async function fetchImages() { if (imgQueue) return; imgQueue = true; for (const p of Object.values(db.products)) if (p.imgUrl && !p.img) await cacheImage(p); imgQueue = false; }

// ---------- cart pricing (always worked out on the server) ----------
function quote(items) {
  const lines = []; for (const it of (Array.isArray(items) ? items : []).slice(0, 100)) { const p = db.products[it.id]; const q = Math.max(1, Math.min(99, Math.round(+it.qty || 1))); if (!p || !p.visible) continue; if (p.stock !== null && p.stock !== undefined && p.stock < q) continue; lines.push({ p, q }); }
  const sub = lines.reduce((n, l) => n + pence(l.p.price) * l.q, 0), disc = sub >= OVER * 100 ? Math.round(sub * PCT / 100) : 0;
  return { lines, sub, disc, total: sub - disc };
}
const pubP = p => ({ id: p.id, slug: p.slug, name: p.name, price: p.price, country: p.country, range: p.range, brand: p.brand || '', size: p.size || '', img: p.img || p.imgUrl || null, stock: p.stock ?? null, featured: !!p.featured, desc: p.desc || '', bullets: p.bullets || [], created: p.created });

// ---------- http ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain' };
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
async function rawBody(req, lim) { let n = 0; const ch = []; for await (const c of req) { n += c.length; if (n > lim) throw Object.assign(new Error('too big'), { code: 413 }); ch.push(c); } return Buffer.concat(ch); }
const rate = new Map(); const limited = (k, max, ms) => { const a = (rate.get(k) || []).filter(t => Date.now() - t < ms); if (a.length >= max) return true; a.push(Date.now()); rate.set(k, a); return false; };
const base = req => PUBLIC_URL || `${(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${req.headers['x-forwarded-host'] || req.headers.host}`;
const isAdmin = req => { const t = (req.headers.authorization || '').replace(/^Bearer /, ''); return !!(t && db.sessions[t] && db.sessions[t] > Date.now()); };
async function stripe(pathname, form) {
  const r = await fetch((process.env.STRIPE_API || 'https://api.stripe.com/v1/') + pathname, { method: form ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + STRIPE, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, body: form ? new URLSearchParams(form) : undefined });
  const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'Payment service error'); return j;
}

const ASSET_V = Date.now().toString(36);
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname;
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    if (p.startsWith('/api/')) {
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim(), admin = isAdmin(req);
      const M = (m, re) => req.method === m && (typeof re === 'string' ? p === re : p.match(re)); let m;
      const isFile = p === '/api/admin/import' || p.startsWith('/api/admin/image/');
      const raw = ['POST', 'PUT', 'DELETE'].includes(req.method) ? await rawBody(req, isFile ? 2e7 : 2e5) : Buffer.alloc(0);
      let b = {}; if (!isFile && raw.length) { try { b = JSON.parse(raw.toString()); } catch (_) { return send(res, 400, { error: 'Bad request' }); } }

      if (M('GET', '/api/catalog')) {
        const list = Object.values(db.products).filter(x => x.visible), used = new Set(list.map(x => x.country)), usedR = new Set(list.map(x => x.range));
        return send(res, 200, { products: list.map(pubP), countries: Object.entries(COUNTRIES).filter(([k]) => used.has(k)).map(([k, [n, f]]) => ({ k, n, f, count: list.filter(x => x.country === k).length, blurb: (db.countries[k] || {}).blurb || '' })),
          ranges: RANGES.filter(r => usedR.has(r[0])).map(([k, n, i]) => ({ k, n, i, count: list.filter(x => x.range === k).length })), over: OVER, pct: PCT, checkout: !!STRIPE });
      }
      if (M('POST', '/api/quote')) { const q = quote(b.items); return send(res, 200, { sub: q.sub, disc: q.disc, total: q.total, lines: q.lines.map(l => ({ id: l.p.id, qty: l.q })) }); }
      if (M('POST', '/api/checkout')) {
        if (!STRIPE) return send(res, 400, { error: 'Online payment is being set up. Please check back soon.' });
        if (limited('co:' + ip, 30, 36e5)) return send(res, 429, { error: 'Too many tries. Please wait a bit.' });
        const q = quote(b.items); if (!q.lines.length) return send(res, 400, { error: 'Your basket is empty.' });
        const form = { mode: 'payment', success_url: base(req) + '/order?s={CHECKOUT_SESSION_ID}', cancel_url: base(req) + '/basket', 'shipping_address_collection[allowed_countries][0]': 'GB', 'phone_number_collection[enabled]': 'true',
          'shipping_options[0][shipping_rate_data][type]': 'fixed_amount', 'shipping_options[0][shipping_rate_data][fixed_amount][amount]': '0', 'shipping_options[0][shipping_rate_data][fixed_amount][currency]': 'gbp', 'shipping_options[0][shipping_rate_data][display_name]': 'Free delivery',
          'metadata[shop]': 'productsfromtheworld', 'metadata[items]': JSON.stringify(q.lines.map(l => [l.p.id, l.q])).slice(0, 490) };
        q.lines.forEach((l, i) => { form[`line_items[${i}][quantity]`] = String(l.q); form[`line_items[${i}][price_data][currency]`] = 'gbp'; form[`line_items[${i}][price_data][unit_amount]`] = String(pence(l.p.price)); form[`line_items[${i}][price_data][product_data][name]`] = l.p.name.slice(0, 250); if (l.p.img && /^https:/.test(base(req) + l.p.img)) form[`line_items[${i}][price_data][product_data][images][0]`] = (l.p.img.startsWith('/') ? base(req) : '') + l.p.img; });
        try { if (q.disc) { const c = await stripe('coupons', { percent_off: String(PCT), duration: 'once', name: `${PCT}% off orders over £${OVER}`, max_redemptions: '1' }); form['discounts[0][coupon]'] = c.id; }
          const s = await stripe('checkout/sessions', form); return send(res, 200, { url: s.url }); } catch (e) { return send(res, 502, { error: e.message }); }
      }
      if (M('GET', '/api/order')) { // back from Stripe: record the paid order once
        const sid = clean(url.searchParams.get('s'), 200); if (!/^cs_\w+$/.test(sid) || !STRIPE) return send(res, 400, { error: 'Order not found' });
        if (db.orders[sid]) return send(res, 200, { order: orderPub(db.orders[sid]) });
        try { const s = await stripe('checkout/sessions/' + encodeURIComponent(sid) + '?expand[]=line_items'); if (s.payment_status !== 'paid' || (s.metadata || {}).shop !== 'productsfromtheworld') return send(res, 400, { error: 'Payment not completed.' });
          const ship = s.collected_information && s.collected_information.shipping_details || s.shipping_details || {}, cust = s.customer_details || {};
          const o = { id: sid, no: 'PFW-' + String(Object.keys(db.orders).length + 1001), at: Date.now(), status: 'paid', email: cust.email || '', phone: cust.phone || '', name: ship.name || cust.name || '', address: ship.address || cust.address || {}, total: s.amount_total, sub: s.amount_subtotal, disc: (s.total_details || {}).amount_discount || 0,
            items: ((s.line_items || {}).data || []).map(li => ({ name: li.description, qty: li.quantity, amount: li.amount_total })) };
          for (const [pid, qn] of JSON.parse((s.metadata || {}).items || '[]')) { const pr = db.products[pid]; if (pr && pr.stock !== null && pr.stock !== undefined) pr.stock = Math.max(0, pr.stock - qn); }
          db.orders[sid] = o; save(); return send(res, 200, { order: orderPub(o) }); } catch (e) { return send(res, 502, { error: e.message }); }
      }
      if (M('POST', '/api/contact')) { if (limited('ct:' + ip, 5, 36e5)) return send(res, 429, { error: 'Please wait a bit.' }); const msg = { at: Date.now(), name: clean(b.name, 80), email: clean(b.email, 120), text: clean(b.text, 3000) }; if (!msg.text || !/@/.test(msg.email)) return send(res, 400, { error: 'Add your email and a message.' }); (db.messages = db.messages || []).unshift(msg); db.messages = db.messages.slice(0, 500); save(); return send(res, 200, { ok: true }); }

      // ----- admin -----
      if (M('POST', '/api/admin/login')) { if (limited('adm:' + ip, 10, 6e5)) return send(res, 429, { error: 'Too many tries.' }); if (!ADMIN_PW || String(b.password || '') !== ADMIN_PW) return send(res, 401, { error: ADMIN_PW ? 'Wrong password.' : 'Set ADMIN_PASSWORD on the server first.' }); const t = id(24); db.sessions[t] = Date.now() + 30 * 864e5; save(); return send(res, 200, { token: t }); }
      if (p.startsWith('/api/admin/') && !admin) return send(res, 401, { error: 'Please log in.' });
      if (M('GET', '/api/admin/data')) return send(res, 200, { products: Object.values(db.products).sort((a, c) => (a.name > c.name ? 1 : -1)).map(x => ({ ...pubP(x), sku: x.sku, asin: x.asin, ean: x.ean, visible: !!x.visible })), orders: Object.values(db.orders).sort((a, c) => c.at - a.at), messages: db.messages || [],
        countries: Object.entries(COUNTRIES).map(([k, [n, f]]) => ({ k, n, f })), ranges: RANGES.map(([k, n, i]) => ({ k, n, i })), checkout: !!STRIPE });
      if (M('POST', '/api/admin/import')) { try { const r = importRows(raw.toString('utf8'), { country: clean(url.searchParams.get('country'), 2) || 'pt' }); fetchImages(); return send(res, 200, r); } catch (e) { return send(res, 400, { error: e.message }); } }
      if ((m = M('PUT', /^\/api\/admin\/products\/([\w-]+)$/))) { const x = db.products[m[1]]; if (!x) return send(res, 404, { error: 'Not found' });
        if (b.name !== undefined) x.name = clean(b.name, 200) || x.name; if (b.price !== undefined && +b.price > 0) x.price = Math.round(+b.price * 100) / 100; if (b.country && COUNTRIES[b.country]) x.country = b.country; if (b.range && RANGES.some(r => r[0] === b.range)) x.range = b.range;
        if (b.visible !== undefined) x.visible = !!b.visible; if (b.featured !== undefined) x.featured = !!b.featured; if (b.stock !== undefined) x.stock = b.stock === null || b.stock === '' ? null : Math.max(0, parseInt(b.stock) || 0);
        if (b.desc !== undefined) x.desc = clean(b.desc, 3000); if (b.size !== undefined) x.size = clean(b.size, 40); if (b.brand !== undefined) x.brand = clean(b.brand, 80); x.updated = Date.now(); save(); return send(res, 200, pubP(x)); }
      if ((m = M('POST', /^\/api\/admin\/image\/([\w-]+)$/))) { const x = db.products[m[1]]; if (!x) return send(res, 404, { error: 'Not found' }); const ext = raw[0] === 0x89 ? 'png' : raw[0] === 0xff ? 'jpg' : raw.slice(8, 12).toString() === 'WEBP' ? 'webp' : null; if (!ext) return send(res, 400, { error: 'Use a PNG, JPG or WebP image.' });
        const f = x.id + '-' + id(3) + '.' + ext; fs.writeFileSync(path.join(IMG, f), raw); x.img = '/img/' + f; save(); return send(res, 200, pubP(x)); }
      if ((m = M('DELETE', /^\/api\/admin\/products\/([\w-]+)$/))) { delete db.products[m[1]]; save(); return send(res, 200, { ok: true }); }
      if ((m = M('PUT', /^\/api\/admin\/orders\/([\w-]+)$/))) { const o = db.orders[m[1]]; if (!o) return send(res, 404, { error: 'Not found' }); if (['paid', 'packed', 'shipped', 'cancelled'].includes(b.status)) o.status = b.status; if (b.tracking !== undefined) o.tracking = clean(b.tracking, 120); save(); return send(res, 200, o); }
      return send(res, 404, { error: 'Not found' });
    }
    if (p.startsWith('/img/')) { const f = path.join(IMG, path.basename(p)); if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' }); return fs.createReadStream(f).pipe(res); }
    if (p === '/sitemap.xml') { const b2 = base(req); res.writeHead(200, { 'Content-Type': 'application/xml' }); return res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/shop', ...Object.values(db.products).filter(x => x.visible).map(x => '/p/' + x.slug)].map(u => `<url><loc>${b2}${u}</loc></url>`).join('')}</urlset>`); }
    if (p === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end(`User-agent: *\nDisallow: /admin\nSitemap: ${base(req)}/sitemap.xml\n`); }
    let f = path.normalize(path.join(PUB, p));
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, 'index.html');
    const ext = path.extname(f); let buf = fs.readFileSync(f);
    if (ext === '.html') { let h = buf.toString().replace(/(src|href)="(\/[\w./-]+\.(?:js|css))"/g, `$1="$2?v=${ASSET_V}"`);
      const pm = p.match(/^\/p\/([\w-]+)$/), pr = pm && Object.values(db.products).find(x => x.slug === pm[1] && x.visible); // shared links show the product
      if (pr) { const e = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); const img = pr.img ? base(req) + pr.img : pr.imgUrl || '';
        h = h.replace(/<title>[^<]*<\/title>/, `<title>${e(pr.name)} · Products from the World</title>`).replace('</head>', `<meta property="og:title" content="${e(pr.name)}"><meta property="og:description" content="£${pr.price.toFixed(2)} · Free UK delivery">${img ? `<meta property="og:image" content="${e(img)}">` : ''}<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: pr.name, image: img || undefined, brand: pr.brand || undefined, sku: pr.sku, offers: { '@type': 'Offer', priceCurrency: 'GBP', price: pr.price.toFixed(2), availability: pr.stock === 0 ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' } }).replace(/</g, '\\u003c')}</script></head>`); }
      buf = Buffer.from(h); }
    const head = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600' };
    if (/\.(js|css|html|svg|json)$/.test(ext) && /gzip/.test(req.headers['accept-encoding'] || '')) { res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' }); return res.end(zlib.gzipSync(buf)); }
    res.writeHead(200, head); res.end(buf);
  } catch (e) { if (e.code === 413) return send(res, 413, { error: 'File too big' }); console.error(e); if (!res.headersSent) send(res, 500, { error: 'Server error' }); }
});
const orderPub = o => ({ no: o.no, at: o.at, email: o.email, name: o.name, total: o.total, sub: o.sub, disc: o.disc, items: o.items, status: o.status });
if (require.main === module) server.listen(PORT, () => { console.log(`Products from the World on :${PORT} — payments: ${STRIPE ? 'Stripe' : 'off'}`); fetchImages(); });
module.exports = { importRows, quote, db, guessRange };
