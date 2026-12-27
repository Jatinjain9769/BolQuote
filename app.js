const $ = id => document.getElementById(id);
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let q = null, busy = false;

const FIELDS = ['name','biz','phone','address','upi'];
const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
let db = { profile: {}, docs: [], lastQuote: 0, lastInvoice: 0 };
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
const who = () => q.sample && profileError() ? DEMO : db.profile;
const pad = (p, n) => p + '-' + String(n).padStart(3, '0');
function store() {
  if (q.sample) return;
  const { missing, sample, ...doc } = q;
  const at = db.docs.findIndex(d => d.quoteNo === q.quoteNo);
  at < 0 ? db.docs.unshift({ ...doc, total: total(), balance: balance() }) : db.docs[at] = { ...doc, total: total(), balance: balance() };
  save(); list();
}
function list() {
  $('docs').innerHTML = db.docs.map((d, n) => `<button data-n="${n}">${esc(d.invoiceNo || d.quoteNo)}, ${esc(d.customer)}, ${money(d.total)}</button>`).join('') || '<p>Nothing saved yet.</p>';
}
let current = 'home', returnTo = 'home';
const progress = id => {
  const at = { home: 0, review: 1, result: q?.invoiceNo ? 3 : 2 }[id];
  document.querySelectorAll('#steps li').forEach((li, n) => li.classList.toggle('on', n <= at));
};
function show(id) {
  current = id;
  const swap = () => {
    document.querySelectorAll('.screen').forEach(s => s.hidden = s.id !== id);
    document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.go === (['history','profile'].includes(id) ? id : 'home')));
    document.body.dataset.screen = id; progress(id); scrollTo(0, 0);
  };
  document.startViewTransition && !calm ? document.startViewTransition(swap) : swap();
}
document.querySelector('nav').onclick = e => { const b = e.target.closest('button'); if (b && !busy && !rec) show(b.dataset.go); };
function celebrate() {
  if (calm) return;
  for (let n = 0; n < 36; n++) {
    const bit = document.body.appendChild(document.createElement('i'));
    bit.className = 'spark'; bit.style.background = ['#ff9f1c','#5b4fd1','#1fae7a'][n % 3];
    bit.animate([{ transform: 'none' }, { transform: `translate(${(Math.random() - .5) * 340}px, ${Math.random() * 420 - 180}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' }).onfinish = () => bit.remove();
  }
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

function review(d) {
  q = { ...d, quoteNo: null, invoiceNo: null, date: null };
  $('customer').value = q.customer || ''; $('job').value = q.job || ''; $('advance').value = q.advance ?? '';
  $('hint').textContent = (q.missing || []).join(' ');
  rows(); show('review');
}
function rows() {
  $('items').innerHTML = q.items.map((i, n) => `<div class="item" style="animation-delay:${n * 90}ms" data-n="${n}">
    <input data-k="name" aria-label="Item" placeholder="Item" value="${esc(i.name)}">
    <input data-k="qty" aria-label="Quantity" type="number" min="0" value="${esc(i.qty)}">
    <input data-k="price" aria-label="Price" type="number" min="0" placeholder="Price?" class="${noPrice(i) ? 'missing' : ''}" value="${esc(i.price)}">
    <button aria-label="Remove item">✕</button></div>`).join('');
  count($('live'), total());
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
  count($('live'), total());
};
$('items').onclick = e => { if (e.target.tagName === 'BUTTON') { q.items.splice(e.target.parentNode.dataset.n, 1); rows(); } };
$('add').onclick = () => { q.items.push({ name: '', qty: 1, price: null }); rows(); };

$('create').onclick = () => {
  Object.assign(q, { customer: $('customer').value.trim(), job: $('job').value.trim(), advance: +$('advance').value || 0 });
  if (!q.sample && !ready()) return;
  if (!q.customer) return say('Add the customer name.');
  if (!q.items.length) return say('Add at least one item.');
  if (q.items.some(i => !String(i.name).trim() || !(i.qty > 0) || noPrice(i) || i.price < 0)) return say('Fill every item name, quantity and price.');
  if (!(total() > 0)) return say('The total must be more than zero.');
  if (q.advance < 0 || balance() < 0) return say('Advance cannot be more than the total.');
  q.quoteNo ||= q.sample ? 'QT-SAMPLE' : pad('QT', ++db.lastQuote);
  q.date ||= new Date().toLocaleDateString('en-IN');
  store(); paper(); show('result');
};
function paper() {
  const p = who(), inv = q.invoiceNo;
  let qr = '';
  if (inv && balance() > 0) {
    if (upiOk(p.upi)) {
      const code = qrcode(0, 'M');
      code.addData(`upi://pay?pa=${p.upi}&pn=${encodeURIComponent(p.biz)}&am=${balance().toFixed(2)}&cu=INR&tn=${inv}`); code.make();
      qr = code.createSvgTag(4, 8) + `<p style="text-align:center">Pay to ${esc(p.upi)}</p>`;
    } else qr = '<p class="warn">Add your UPI ID in Profile to show the payment QR.</p>';
  }
  $('paper').innerHTML = `<h2>${esc(p.biz)}</h2><p>${esc([p.name, p.phone, p.address].filter(Boolean).join(', '))}</p>
    <p><b>${inv ? 'Invoice ' + esc(inv) : 'Quote ' + esc(q.quoteNo)}</b>${q.sample ? ' (sample data)' : ''}<br>${esc(inv ? q.invoiceDate : q.date)}<br>For: ${esc(q.customer)}<br>${esc(q.job)}</p>
    <table>${q.items.map(i => `<tr><td>${esc(i.name)}<br><small>${+i.qty} × ${money(i.price)}</small></td><td>${money(i.qty * i.price)}</td></tr>`).join('')}
    <tr><td>Total</td><td>${money(total())}</td></tr><tr><td>Advance</td><td>${money(q.advance)}</td></tr><tr><td><b>Balance due</b></td><td><b>${money(balance())}</b></td></tr></table>${qr}`;
  $('convert').hidden = !!inv;
  progress(current);
}
$('convert').onclick = () => {
  if (!q.sample && !ready()) return;
  if (!q.sample && balance() > 0 && !upiOk(db.profile.upi)) { returnTo = 'result'; show('profile'); return say('Add your UPI ID, then save and continue.'); }
  q.invoiceNo = q.sample ? 'INV-SAMPLE' : pad('INV', ++db.lastInvoice);
  q.invoiceDate = new Date().toLocaleDateString('en-IN');
  store(); paper(); say('✅ Invoice ready'); celebrate();
};
$('edit').onclick = () => { $('customer').value = q.customer; $('job').value = q.job; $('advance').value = q.advance; $('hint').textContent = ''; rows(); show('review'); };
$('logo').onclick = () => show('home');
$('pdf').onclick = () => print();
$('share').onclick = () => {
  const p = who();
  const lines = [`*${p.biz}*`, q.invoiceNo ? 'Invoice ' + q.invoiceNo : 'Quote ' + q.quoteNo, 'For: ' + q.customer, q.job,
    ...q.items.map(i => `• ${i.name}: ${money(i.qty * i.price)}`), 'Total: ' + money(total()), 'Advance: ' + money(q.advance), '*Balance due: ' + money(balance()) + '*',
    q.invoiceNo && balance() > 0 && p.upi && 'UPI ID: ' + p.upi, p.phone];
  open('https://wa.me/?text=' + encodeURIComponent(lines.filter(Boolean).join('\n')), '_blank');
};
$('docs').onclick = e => {
  const d = db.docs[e.target.dataset.n];
  if (!d) return;
  q = structuredClone(d); paper(); show('result');
};
function download(name, data) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('saveProfile').onclick = () => download('profile.json', db.profile);
$('saveDocs').onclick = () => download('invoices.json', { lastQuote: db.lastQuote, lastInvoice: db.lastInvoice, docs: db.docs });
$('restore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text()), str = v => String(v ?? '');
    if (Array.isArray(d.docs)) {
      const docs = d.docs.map(x => {
        if (!/^QT-\d+$/.test(x.quoteNo) || !Array.isArray(x.items)) throw 0;
        return { quoteNo: x.quoteNo, invoiceNo: /^INV-\d+$/.test(x.invoiceNo) ? x.invoiceNo : null, date: str(x.date), invoiceDate: str(x.invoiceDate),
          customer: str(x.customer), job: str(x.job), advance: +x.advance || 0, total: +x.total || 0, balance: +x.balance || 0,
          items: x.items.map(i => ({ name: str(i.name), qty: +i.qty || 0, price: +i.price || 0 })) };
      });
      if (db.docs.length && !confirm('Replace the saved quotes on this device?')) return;
      db.docs = docs;
      db.lastQuote = Math.max(db.lastQuote, +d.lastQuote || 0, ...docs.map(x => +x.quoteNo.slice(3)));
      db.lastInvoice = Math.max(db.lastInvoice, +d.lastInvoice || 0, ...docs.map(x => +(x.invoiceNo || '-0').split('-')[1]));
    } else if (d.biz !== undefined) {
      for (const k of FIELDS) $(k).value = db.profile[k] = str(d[k]);
    } else throw 0;
    save(); list(); say('Restored.');
  } catch { say('That is not a BolQuote backup file.'); }
};
list();
$('done').onclick = () => { const err = profileError(); if (err) return say(err); const to = returnTo; returnTo = 'home'; say('Saved'); show(to); };
show('home');
const paperEl = $('paper');
paperEl.onpointermove = e => { if (calm) return; const r = paperEl.getBoundingClientRect(); paperEl.style.setProperty('--y', ((e.clientX - r.left) / r.width - .5) * 6 + 'deg'); paperEl.style.setProperty('--x', (.5 - (e.clientY - r.top) / r.height) * 6 + 'deg'); };
paperEl.onpointerleave = () => paperEl.removeAttribute('style');

$('make').onclick = () => { if (!ready()) return; const text = $('text').value.trim(); text ? ask({ text }) : say('Type the job first, or tap the mic.'); };
$('sample').onclick = () => review({ sample: true, customer: 'Sharma ji', job: 'Painting two rooms', advance: 2000, missing: ['What is the price of the primer?'],
  items: [{ name: 'Labour', qty: 1, price: 8000 }, { name: 'Paint material', qty: 1, price: 3500 }, { name: 'Primer', qty: 1, price: null }] });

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
