const $ = id => document.getElementById(id);
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let q = null, busy = false;

const FIELDS = ['name','biz','phone','address','upi'];
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
let db = { profile: {} };
try { db = { ...db, ...JSON.parse(read('bolquote')) }; } catch {}
for (const k of FIELDS) {
  $(k).value = db.profile[k] ?? read(k) ?? '';
  db.profile[k] = $(k).value;
  $(k).oninput = () => { db.profile[k] = $(k).value.trim(); save(); };
}
function save() { try { localStorage.setItem('bolquote', JSON.stringify(db)); return true; } catch { say('This browser could not save your data.'); return false; } }
const phoneOk = p => /^[6-9]\d{9}$/.test(String(p || '').replace(/[\s-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0)/, ''));
const upiOk = u => /^[\w.\-]{2,}@[a-zA-Z][\w]+$/.test(u || '');
function profileError() {
  const p = db.profile;
  if (!p.name || !p.biz) return 'Add your name and business name first.';
  if (!phoneOk(p.phone)) return 'Enter a valid 10-digit mobile number.';
  if (p.upi && !upiOk(p.upi)) return 'Check your UPI ID. It should look like name@bank.';
}
function ready() {
  const err = profileError();
  if (err) { if (current !== 'profile') returnTo = current; show('profile'); say(err); }
  return !err;
}
const DEMO = { biz: 'Demo Painting Works', phone: '9999999999', upi: '', address: '' };

const pad = (p, n) => p + '-' + String(n).padStart(3, '0');

let current = 'home', returnTo = 'home';
const progress = id => {
  const at = { home: 0, review: 1, result: doc?.kind === 'invoice' ? 3 : 2 }[id];
  document.querySelectorAll('#steps li').forEach((li, n) => li.classList.toggle('on', n <= at));
};
function show(id) {
  current = id;
  const swap = () => {
    document.querySelectorAll('.screen').forEach(s => s.hidden = s.id !== id);
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.go === (['history','dashboard','profile','clients'].includes(id) ? id : 'home')));
    document.body.dataset.screen = id; $('back').hidden = !['review','result'].includes(id); greet(); progress(id); scrollTo(0, 0); if (id === 'dashboard') dash(); if (id === 'clients') clients(); if (id === 'history') list();
  };
  document.startViewTransition && !calm ? document.startViewTransition(swap) : swap();
}
document.querySelector('nav').onclick = e => { const b = e.target.closest('button'); if (b && !busy && !rec) show(b.dataset.go); };
function greet() {
  const p = db.profile;
  $('mine').innerHTML = p.biz ? `<small>Your business</small><b>${esc(p.biz)}</b><span>${esc([p.phone, p.upi].filter(Boolean).join(', '))}</span>` : '<b>Set up your business</b><span>Name and number appear on every quote</span>';
}
let timer;
function say(msg, stay) { clearTimeout(timer); $('status').textContent = msg; $('status').hidden = !msg; if (!stay) timer = setTimeout(() => $('status').hidden = true, 5000); }
const total = () => q.items.reduce((s, i) => s + Math.round((+i.qty || 0) * (+i.price || 0) * 100) / 100, 0);
const balance = () => total() - (+q.advance || 0);
const noPrice = i => i.price === null || i.price === '';

async function ask(payload) {
  if (busy) return;
  busy = true; document.body.classList.add('busy'); $('make').disabled = true; say('Reading your job…', true);
  try {
    const r = await fetch('/api/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    say(''); review(d);
  } catch (e) { say(e.message || 'No connection. Try again.'); }
  busy = false; document.body.classList.remove('busy'); $('make').disabled = false;
}


function count(el, to) {
  if (calm) return el.textContent = money(to);
  const start = performance.now();
  cancelAnimationFrame(el.frame);
  const step = t => { const p = Math.min(1, Math.max(0, t - start) / 500); el.textContent = money(Math.round(to * p * 100) / 100); if (p < 1) el.frame = requestAnimationFrame(step); };
  el.frame = requestAnimationFrame(step);
}

$('items').oninput = e => {
  const i = q.items[e.target.closest('.item').dataset.n], k = e.target.dataset.k;
  i[k] = k === 'name' ? e.target.value : e.target.value === '' ? null : +e.target.value;
  if (k === 'price') e.target.classList.toggle('missing', noPrice(i));
  e.target.closest('.item').querySelector('.amt').textContent = money(i.qty * i.price); totals();
};
$('advance').oninput = () => totals();
$('items').onclick = e => { if (e.target.tagName === 'BUTTON') { q.items.splice(e.target.closest('.item').dataset.n, 1); rows(); } };
$('add').onclick = () => { q.items.push({ name: '', qty: 1, price: null }); rows(); };


$('mine').onclick = () => show('profile');
$('logo').onclick = () => show('home');
$('pdf').onclick = () => print();
$('back').onclick = () => show(current === 'review' && editing ? 'clients' : 'home');

function download(name, data) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('saveProfile').onclick = () => download('profile.json', db.profile);

$('done').onclick = () => { const err = profileError(); if (err) return say(err); const to = returnTo; returnTo = 'home'; say('Saved'); show(to); };

$('make').onclick = () => { if (!ready()) return; const text = $('text').value.trim(); text ? ask({ text }) : say('Type the job first, or tap the mic.'); };
$('sample').onclick = () => review({ sample: true, customer: 'Sharma ji', phone: '', address: '', job: 'Painting two rooms', work: 'Putty, primer and two coats of paint in two rooms.', advance: 2000, missing: ['What is the price of the primer?'],
  items: [{ name: 'Labour', qty: 1, price: 8000 }, { name: 'Paint material', qty: 1, price: 3500 }, { name: 'Primer', qty: 1, price: null }] });
$('demo').onclick = () => $('sample').onclick();
$('photo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || !ready()) return;
  try {
    const img = await createImageBitmap(f), s = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    ask({ file: { mime: 'image/jpeg', data: c.toDataURL('image/jpeg', .8).split(',')[1] } });
  } catch { say('That photo could not be opened. Try a JPG.'); }
};

// Voice: record, show the waveform, convert to 16 kHz mono WAV
let rec, starting = false;
const bars = [...document.querySelectorAll('#wave i')];
$('mic').onclick = async () => {
  if (rec) return rec.stop();
  if (!ready()) return;
  if (busy || starting) return;
  starting = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ctx = new AudioContext(), an = ctx.createAnalyser(), levels = new Uint8Array(32), chunks = [];
    an.fftSize = 64; ctx.createMediaStreamSource(stream).connect(an);
    rec = new MediaRecorder(stream);
    const draw = setInterval(() => { an.getByteFrequencyData(levels); bars.forEach((b, n) => b.style.height = 6 + levels[n + 1] / 8 + 'px'); }, 80);
    const limit = setTimeout(() => rec?.stop(), 60000);
    rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = async () => {
      clearInterval(draw); clearTimeout(limit); stream.getTracks().forEach(t => t.stop()); rec = null;
      bars.forEach(b => b.style.height = ''); $('mic').classList.remove('on'); $('micLabel').textContent = 'Tap to speak';
      try {
        const audio = await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer());
        ask({ file: { mime: 'audio/wav', data: await wav(audio) } });
      } catch { say('The recording failed. Please try again.'); }
      ctx.close();
    };
    rec.start(); $('mic').classList.add('on'); $('micLabel').textContent = 'Listening. Tap to stop.';
  } catch { rec = null; say('Allow microphone access, or type the job instead.'); }
  starting = false;
};
async function wav(buffer) {
  const rate = 16000, off = new OfflineAudioContext(1, Math.ceil(Math.min(buffer.duration, 60) * rate), rate), src = off.createBufferSource();
  src.buffer = buffer; src.connect(off.destination); src.start();
  const data = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + data.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); v.setUint32(4, 36 + data.length * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, data.length * 2, true);
  data.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.readAsDataURL(new Blob([v])); });
}


// ---- Jobs: quotation → work started → completed → payment pending → paid ----
const now = () => new Date().toISOString();
const day = d => d ? new Date(d).toLocaleDateString('en-IN') : '';
const sumItems = items => items.reduce((s, i) => s + Math.round((+i.qty || 0) * (+i.price || 0) * 100) / 100, 0);
const live = j => j.payments.filter(p => !p.void);
const got = j => live(j).reduce((s, p) => s + p.amount, 0);
const due = j => Math.round((sumItems(j.items) - got(j)) * 100) / 100;
const spent = j => j.expenses.reduce((s, c) => s + c.amount, 0);
const status = j => j.cancelled ? 'Cancelled' : !j.started ? 'Quotation' : !j.completed ? 'Work started' : due(j) <= 0 ? 'Paid' : !j.invoiceNo ? 'Work completed' : 'Payment pending';
const find = id => db.jobs.find(j => j.id === id);
const receipt = (j, amount) => { const p = { no: pad('RCP', ++db.seq.rcp), amount, date: now() }; j.payments.push(p); return p; };

// Upgrade records saved by the earlier version, or an old backup
function upgrade(docs) {
  const iso = s => { const [d, m, y] = String(s || '').split('/').map(Number); return y ? new Date(y, m - 1, d, 12).toISOString() : now(); };
  for (const x of docs) {
    const inv = x.invoiceNo ? iso(x.invoiceDate) : null;
    const j = { id: pad('JOB', ++db.seq.job), quoteNo: x.quoteNo, customer: x.customer || '', phone: x.cphone || '', address: '', job: x.job || '', work: x.job || '',
      items: x.items || [], advance: +x.advance || 0, date: iso(x.date), started: inv, completed: inv, cancelled: null, invoiceNo: x.invoiceNo || null, invoiceDate: inv, payments: [], expenses: (x.expenses || []).map(c => ({ ...c, date: inv })) };
    if (inv && j.advance > 0) receipt(j, j.advance);
    if (inv && x.paid && due(j) > 0) receipt(j, due(j));
    db.jobs.push(j);
  }
}
if (!db.jobs) {
  const old = db.docs || [];
  try { if (old.length) localStorage.setItem('bolquote-v1', JSON.stringify(db)); } catch {}
  db.jobs = []; db.seq = { job: 0, rcp: 0, inv: db.lastInvoice || 0, quote: db.lastQuote || 0 };
  upgrade(old); delete db.docs; save();
}

// Review screen (quotation only)
let editing = null;
function review(d) {
  q = { ...d }; editing = null;
  for (const k of ['customer','phone','address','job','work']) $(k === 'phone' ? 'cphone' : k === 'address' ? 'site' : k).value = q[k] || '';
  $('advance').value = q.advance ?? '';
  $('heard').textContent = q.heard ? 'What I heard: ' + q.heard : '';
  $('hint').textContent = (q.missing || []).join(' ');
  $('create').textContent = 'Create quotation';
  rows(); show('review');
}
function rows() {
  $('items').innerHTML = q.items.map((i, n) => `<div class="item" data-n="${n}">
    <input data-k="name" aria-label="Item" placeholder="Item name" value="${esc(i.name)}">
    <label>Qty<input data-k="qty" type="number" min="0" value="${esc(i.qty)}"></label>
    <label>Rate (₹)<input data-k="price" type="number" min="0" placeholder="Price needed" class="${noPrice(i) ? 'missing' : ''}" value="${esc(i.price)}"></label>
    <span class="amt">${money(i.qty * i.price)}</span><button class="link danger">Remove</button></div>`).join('');
  totals();
}
function totals() { count($('live'), total()); $('due').textContent = money(total() - (+$('advance').value || 0)); $('customer').classList.toggle('missing', !$('customer').value.trim()); }
$('customer').oninput = totals;
$('create').onclick = () => {
  Object.assign(q, { customer: $('customer').value.trim(), phone: $('cphone').value.trim(), address: $('site').value.trim(), job: $('job').value.trim(), work: $('work').value.trim(), advance: +$('advance').value || 0 });
  if (!q.sample && !ready()) return;
  if (!q.customer) return say('Add the client’s name.');
  if (q.phone && !phoneOk(q.phone)) return say('Check the client’s mobile number.');
  if (!q.items.length || q.items.some(i => !String(i.name).trim() || !(i.qty > 0) || noPrice(i) || i.price < 0)) return say('Fill every item name, quantity and price.');
  if (!q.work) return say('Describe the work you will do.');
  if (!(total() > 0)) return say('The total must be more than zero.');
  if (q.advance < 0 || q.advance > total()) return say('Advance cannot be more than the total.');
  const data = { customer: q.customer, phone: q.phone, address: q.address, job: q.job, work: q.work, advance: q.advance, items: q.items.map(i => ({ name: i.name, qty: +i.qty, price: +i.price })) };
  let j = editing && find(editing);
  if (j && !j.started) Object.assign(j, data);
  else {
    j = { ...data, id: pad('JOB', ++db.seq.job), quoteNo: pad('QT', ++db.seq.quote), date: now(), started: null, completed: null, cancelled: null, invoiceNo: null, invoiceDate: null, payments: [], expenses: [], sample: !!q.sample };
    db.jobs.unshift(j);
  }
  editing = null; save(); view('quote', j.id);
};

// Documents: quotation, receipt, final invoice
let doc = null;
function view(kind, id, no) { doc = { kind, id, no }; paper(); show('result'); }
const who = j => j.sample && profileError() ? DEMO : db.profile;
const line = (a, b) => `<p class="line"><span>${a}</span><span>${b}</span></p>`;
function paper() {
  const j = find(doc.id), p = who(j), k = doc.kind, pay = j.payments.find(x => x.no === doc.no);
  const no = k === 'quote' ? j.quoteNo : k === 'receipt' ? pay.no : j.invoiceNo;
  let body = j.items.map(i => line(`${esc(i.name)}<small>${i.qty} × ${money(i.price)}${i.extra ? ', extra, approved ' + day(i.extra) : ''}</small>`, money(i.qty * i.price))).join('') + '<hr>' + line('Total', money(sumItems(j.items)));
  if (k === 'quote') body = `<p>${esc(j.work)}</p><hr>` + body + line('Advance to start', money(j.advance));
  if (k === 'receipt') body = line('Total job value', money(sumItems(j.items))) + `<p class="line total">${pay.void ? 'Cancelled' : 'Received'}<b>${money(pay.amount)}</b></p>` + line('Balance now', money(due(j))) + (pay.void ? `<p class="warn">${esc(pay.void)}</p>` : '');
  if (k === 'invoice') {
    body += live(j).map(x => line(`${x.no}, ${day(x.date)}`, '− ' + money(x.amount))).join('') + `<p class="line total">${due(j) > 0 ? 'Balance due' : 'Paid in full'}<b>${money(Math.max(0, due(j)))}</b></p>`;
    if (due(j) > 0 && upiOk(p.upi)) {
      const code = qrcode(0, 'M'); code.addData(`upi://pay?pa=${p.upi}&pn=${encodeURIComponent(p.biz)}&am=${due(j).toFixed(2)}&cu=INR&tn=${j.invoiceNo}`); code.make();
      body += `<div class="pay">Scan and pay by UPI${code.createSvgTag(4, 8)}<code>${esc(p.upi)}</code></div>`;
    } else if (due(j) > 0) body += '<p class="warn">Add your UPI ID in Profile to show the QR.</p>';
  }
  $('paper').innerHTML = `<div class="top"><div><h2>${esc(p.biz)}</h2><small>${esc([p.name, p.phone, p.address].filter(Boolean).join(', '))}</small></div>
    <div><em class="chip">${{ quote: 'Quotation', receipt: 'Receipt', invoice: 'Invoice' }[k]}</em><small>${day(k === 'quote' ? j.date : k === 'receipt' ? pay.date : j.invoiceDate)}</small></div></div>
    <p class="for"><small>${no}, ${j.id}${j.sample ? ', sample' : ''}</small><b>${esc(j.customer)}</b><small>${esc([j.phone, j.address, j.job].filter(Boolean).join(', '))}</small></p>${body}`;
}
function send(j, text) {
  const to = phoneOk(j.phone) ? '91' + j.phone.replace(/\D/g, '').slice(-10) : '';
  open(`https://wa.me/${to}?text=` + encodeURIComponent(text), '_blank');
}
$('share').onclick = () => send(find(doc.id), $('paper').innerText.replace(/Scan and pay by UPI/, 'Pay by UPI:'));
$('openJob').onclick = () => openJob(doc.id);

// Documents tab
let tab = 'quote';
$('views').onclick = e => { if (e.target.dataset.v) { tab = e.target.dataset.v; list(); } };
function list() {
  const term = $('search').value.toLowerCase();
  document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === tab));
  const all = db.jobs.flatMap(j => tab === 'quote' ? [[j, j.quoteNo, j.date, sumItems(j.items)]] : tab === 'receipt' ? j.payments.map(p => [j, p.no, p.date, p.amount, p.void]) : j.invoiceNo ? [[j, j.invoiceNo, j.invoiceDate, sumItems(j.items)]] : []);
  $('docs').innerHTML = all.filter(([j, no]) => `${j.customer} ${no}`.toLowerCase().includes(term)).map(([j, no, d, amount, cancelled]) =>
    `<button data-id="${j.id}" data-no="${no}"><span><b>${esc(j.customer)}</b><small>${no}, ${day(d)}${cancelled ? ', cancelled' : ''}</small></span><b>${money(amount)}</b></button>`).join('') || '<p>Nothing here yet.</p>';
}
$('search').oninput = () => list();
$('docs').onclick = e => { const b = e.target.closest('button'); if (b) view(tab, b.dataset.id, b.dataset.no); };

// Clients tab: one job open at a time
let openId = null;
function openJob(id) { openId = id; $('find').value = ''; clients(); show('clients'); }
const btn = (act, label, cls = 'btn') => `<button class="${cls}" data-act="${act}">${label}</button>`;
const field = (f, hint, value = '', type = 'text') => `<input data-f="${f}" type="${type}" placeholder="${hint}" aria-label="${hint}" value="${esc(value)}">`;
function detail(j) {
  const s = status(j), working = s === 'Work started', events = [[j.date, `Quotation ${j.quoteNo}`]];
  if (j.started) events.push([j.started, 'Work started, price locked']);
  j.items.filter(i => i.extra).forEach(i => events.push([i.extra, `Extra approved: ${i.name}, ${money(i.qty * i.price)}`]));
  j.payments.forEach(p => events.push([p.date, `${p.no}: ${money(p.amount)} received${p.void ? ' (cancelled: ' + p.void + ')' : ''}`, p.no]));
  j.expenses.forEach(c => events.push([c.date, `Expense: ${c.note}, ${money(c.amount)}`]));
  if (j.completed) events.push([j.completed, 'Work completed']);
  if (j.invoiceDate) events.push([j.invoiceDate, `Final invoice ${j.invoiceNo}`]);
  if (j.cancelled) events.push([j.cancelled, 'Job cancelled']);
  let h = `<p>${esc(j.work)}</p>${line('Job value', money(sumItems(j.items)))}${line('Received', money(got(j)))}${j.started ? line('Balance', money(due(j))) + line('Expenses', money(spent(j))) + line('Left after expenses', money(got(j) - spent(j))) : ''}
    <ol class="time">${events.sort((a, b) => String(a[0]).localeCompare(b[0])).map(([d, t, no]) => `<li><small>${day(d)}</small>${esc(t)}${no ? ` <button class="link" data-act="receipt" data-no="${no}">View</button>${j.payments.find(p => p.no === no).void ? '' : `<button class="link danger" data-act="void" data-no="${no}">Cancel receipt</button>`}` : ''}</li>`).join('')}</ol>`;
  if (s === 'Quotation') h += `${field('phone', 'Client mobile (required to start)', j.phone, 'tel')}${field('address', 'Site address (required to start)', j.address)}<label>Advance received now (₹)${field('adv', '0', j.advance, 'number')}</label>${btn('start', 'Start work', 'main')}<div class="row">${btn('edit', 'Edit')}${btn('delete', 'Delete', 'btn danger')}</div>`;
  if (j.started && !j.cancelled && due(j) > 0) h += `<h3>Payment</h3>${field('amount', 'Amount received (₹)', '', 'number')}<div class="row">${btn('part', 'Partially paid')}${btn('full', 'Mark as complete payment')}</div>`;
  if (j.cancelled && due(j) > 0) h += `<h3>Settlement</h3>${field('amount', 'Amount received (₹)', '', 'number')}${btn('part', 'Record payment')}`;
  if (working) h += `<h3>Extra work</h3>${field('xname', 'What was added')}<div class="row">${field('xqty', 'Qty', 1, 'number')}${field('xrate', 'Rate (₹)', '', 'number')}</div>${btn('extra', 'Add client-approved extra')}`;
  if (j.started) h += `<h3>Expense</h3>${field('note', 'Paint, helper, travel')}${field('cost', 'Amount (₹)', '', 'number')}${btn('expense', 'Add expense')}`;
  h += btn('quote', 'View quotation');
  if (working) h += btn('complete', 'Mark work completed', 'main') + btn('cancel', 'Cancel job', 'btn danger');
  if (j.completed && !j.invoiceNo) h += btn('issue', 'Issue final invoice', 'main');
  if (j.invoiceNo) h += btn('invoice', 'View final invoice', 'main');
  if (s === 'Payment pending') h += btn('remind', 'Send reminder', 'btn wa');
  return h;
}
function clients() {
  const term = $('find').value.toLowerCase();
  $('jobs').innerHTML = db.jobs.filter(j => `${j.customer} ${j.id} ${j.phone}`.toLowerCase().includes(term)).map(j => `<div class="card" data-id="${j.id}">
    <button class="head" data-act="toggle" aria-expanded="${openId === j.id}"><span><b>${esc(j.customer)}</b><small>${j.id}${j.job ? ', ' + esc(j.job) : ''}</small></span><span><em class="chip ${status(j) === 'Paid' ? 'ok' : ''}">${status(j)}</em>${j.started && !j.completed && due(j) <= 0 ? '<small>Paid in full</small>' : ''}</span></button>
    ${openId === j.id ? `<small>${esc([j.phone, j.address].filter(Boolean).join(', '))}</small>${detail(j)}` : ''}</div>`).join('') || '<p>No clients yet. Create a quotation to add one.</p>';
}
$('find').oninput = () => clients();
$('jobs').onclick = e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const card = b.closest('[data-id]'), j = find(card.dataset.id), act = b.dataset.act;
  const val = f => card.querySelector(`[data-f="${f}"]`)?.value.trim() || '';
  const done = msg => { save(); clients(); if (msg) say(msg); };
  if (act === 'toggle') { openId = openId === j.id ? null : j.id; return clients(); }
  if (act === 'quote' || act === 'invoice') return view(act, j.id);
  if (act === 'receipt') return view('receipt', j.id, b.dataset.no);
  if (act === 'edit' && !j.started) { review(structuredClone(j)); editing = j.id; $('create').textContent = 'Save changes'; return; }
  if (act === 'delete' && !j.started && confirm(`Delete ${j.quoteNo}? This cannot be undone.`)) { db.jobs = db.jobs.filter(x => x !== j); return done('Deleted'); }
  if (act === 'start' && !j.started) {
    const phone = val('phone'), address = val('address'), adv = +val('adv') || 0;
    if (!phoneOk(phone)) return say('Enter the client’s 10-digit mobile number.');
    if (address.length < 8) return say('Enter the full site address.');
    if (adv < 0 || adv > sumItems(j.items)) return say('Advance cannot be more than the total.');
    if (!confirm(`Start work? Price and scope will be locked. Advance received: ${money(adv)}`)) return;
    Object.assign(j, { phone, address, started: now() }); if (adv) receipt(j, adv); return done('Work started');
  }
  if ((act === 'part' || act === 'full') && j.started && due(j) > 0) {
    const amount = act === 'full' ? due(j) : +val('amount');
    if (!(amount > 0) || amount > due(j)) return say('Enter an amount up to the balance.');
    if (act === 'part' && !j.cancelled && amount === due(j)) return say('That is the full balance. Use Mark as complete payment.');
    if (!confirm(`Record ${money(amount)} as received?`)) return;
    receipt(j, amount); return done('Receipt created');
  }
  if (act === 'void') { const why = (prompt('Why is this receipt wrong?') || '').trim(); if (why) { j.payments.find(p => p.no === b.dataset.no).void = why; done('Receipt cancelled'); } return; }
  if (act === 'extra' && status(j) === 'Work started') {
    const name = val('xname'), qty = +val('xqty'), rate = val('xrate');
    if (!name || !(qty > 0) || !(+rate > 0)) return say('Enter the extra work, quantity and rate.');
    if (!confirm('Has the client approved this? It cannot be changed later.')) return;
    j.items.push({ name, qty, price: +rate, extra: now() }); return done('Extra work added');
  }
  if (act === 'expense' && j.started) {
    const note = val('note'), amount = +val('cost');
    if (!note || !(amount > 0)) return say('Enter the expense and its amount.');
    j.expenses.push({ note, amount, date: now() }); return done('Expense saved');
  }
  if (act === 'complete' && confirm('Mark the work as completed?')) { j.completed = now(); return done('Work completed'); }
  if (act === 'cancel' && confirm('Cancel this job? The record and money are kept.')) { j.cancelled = now(); return done('Job cancelled'); }
  if (act === 'issue' && j.completed && !j.invoiceNo) { j.invoiceNo = pad('INV', ++db.seq.inv); j.invoiceDate = now(); save(); return view('invoice', j.id); }
  if (act === 'remind') { const p = who(j); send(j, [`Namaste ${j.customer},`, `${money(due(j))} is pending on invoice ${j.invoiceNo}.`, upiOk(p.upi) && 'UPI ID: ' + p.upi, `Thank you, ${p.biz}`].filter(Boolean).join('\n')); }
};

// Dashboard
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function options(id, all, list) { const old = $(id).value; $(id).innerHTML = `<option value="">${all}</option>` + list.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(''); $(id).value = list.some(x => String(x[0]) === old) ? old : ''; return $(id).value; }
function dash() {
  const at = j => new Date(j.started || j.date);
  const client = options('client', 'All clients', [...new Set(db.jobs.map(j => j.customer))].map(c => [c, c]));
  const one = options('jobPick', 'All jobs', db.jobs.filter(j => !client || j.customer === client).map(j => [j.id, `${j.id} ${j.job || j.customer}`]));
  const year = options('year', 'All years', [...new Set(db.jobs.map(j => at(j).getFullYear()))].map(y => [y, y]));
  const month = options('month', 'All months', MONTHS.map((m, i) => [i + 1, m]));
  const set = db.jobs.filter(j => (!client || j.customer === client) && (!one || j.id === one) && (!year || at(j).getFullYear() === +year) && (!month || at(j).getMonth() + 1 === +month));
  const sum = (f, only = () => true) => set.filter(only).reduce((t, j) => t + f(j), 0);
  const active = j => j.started && !j.cancelled;
  const open = sum(j => sumItems(j.items), j => !j.started), value = sum(j => sumItems(j.items), active), received = sum(got), pending = sum(due, active), cost = sum(spent);
  const slices = [['Kept', Math.max(0, received - cost), '#15803d'], ['Expenses', cost, '#15157d'], ['Pending', pending, '#fe932c']];
  const all = slices.reduce((t, x) => t + x[1], 0) || 1;
  let a = 0;
  $('report').innerHTML = `<div class="card"><div class="pie" role="img" aria-label="Kept, expenses and pending" style="background:conic-gradient(${slices.map(([, v, c]) => `${c} ${a}% ${a += v / all * 100}%`).join(',')},#e5e2dd 0)"><div><small>Job value</small><b>${money(value)}</b></div></div>
    ${slices.map(([n, v, c]) => line(`<i style="background:${c}"></i>${n}`, money(v))).join('')}<hr>${line('Received', money(received))}${line('Received minus expenses', money(received - cost))}${line('Open quotations', money(open))}</div>
    <h3>Waiting for payment</h3>${set.filter(j => active(j) && j.completed && due(j) > 0).map(j => `<button class="card head" data-id="${j.id}"><span><b>${esc(j.customer)}</b><small>${j.id}</small></span><b>${money(due(j))}</b></button>`).join('') || '<p>Nothing pending.</p>'}`;
}
for (const id of ['client','jobPick','year','month']) $(id).onchange = dash;
$('report').onclick = e => { const b = e.target.closest('[data-id]'); if (b) openJob(b.dataset.id); };

// Backup, restore, reset
$('saveDocs').onclick = () => download('jobs.json', { jobs: db.jobs, seq: db.seq });
$('restore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.biz !== undefined) for (const k of FIELDS) $(k).value = db.profile[k] = String(d[k] ?? '');
    else {
      const ok = Array.isArray(d.jobs) ? d.jobs.every(j => /^JOB-\d+$/.test(j.id) && /^QT-\d+$/.test(j.quoteNo) && [j.items, j.payments, j.expenses].every(Array.isArray) && j.payments.every(p => /^RCP-\d+$/.test(p.no))) : Array.isArray(d.docs);
      if (!ok) throw 0;
      if (db.jobs.length && !confirm('Replace the records on this device?')) return;
      if (d.jobs) {
        for (const j of d.jobs) { j.items.forEach(i => { i.qty = +i.qty || 0; i.price = +i.price || 0; }); [...j.payments, ...j.expenses].forEach(x => x.amount = +x.amount || 0); if (!/^INV-\d+$/.test(j.invoiceNo)) j.invoiceNo = null; }
        db.jobs = d.jobs; for (const k in db.seq) db.seq[k] = Math.max(db.seq[k], +d.seq?.[k] || 0);
      } else { db.jobs = []; upgrade(d.docs); }
    }
    save(); say('Restored.');
  } catch { say('That is not a BolQuote backup file.'); }
};
$('reset').onclick = () => {
  if (!confirm('Delete your profile and all jobs from this device? Download a backup first.')) return;
  try { ['bolquote', 'bolquote-v1', ...FIELDS].forEach(k => localStorage.removeItem(k)); } catch { return say('This browser could not reset your data.'); }
  location.reload();
};

show(db.profile.biz || db.jobs.length ? 'home' : 'profile');
