const $ = id => document.getElementById(id);
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let q = null, busy = false;

for (const id of ['biz','phone','upi']) {
  try { $(id).value = localStorage.getItem(id) || ''; } catch {}
  $(id).oninput = () => { try { localStorage.setItem(id, $(id).value.trim()); } catch {} };
}
const show = id => { document.querySelectorAll('.screen').forEach(s => s.hidden = s.id !== id); scrollTo(0, 0); };
let timer;
function say(msg, stay) { clearTimeout(timer); $('status').textContent = msg; $('status').hidden = !msg; if (!stay) timer = setTimeout(() => $('status').hidden = true, 5000); }
const total = () => q.items.reduce((s, i) => s + Math.round((+i.qty || 0) * (+i.price || 0) * 100) / 100, 0);
const balance = () => total() - (+q.advance || 0);
const noPrice = i => i.price === null || i.price === '';

async function ask(payload) {
  if (busy) return;
  busy = true; $('make').disabled = true; say('Reading your job…', true);
  try {
    const r = await fetch('/api/quote', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    say(''); review(d);
  } catch (e) { say(e.message || 'No connection. Try again.'); }
  busy = false; $('make').disabled = false;
}

function review(d) {
  q = { ...d, invoice: null };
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
  if (!q.items.length) return say('Add at least one item.');
  if (q.items.some(i => !i.name || !(i.qty > 0) || noPrice(i) || i.price < 0)) return say('Fill every item name, quantity and price.');
  if (q.advance < 0 || balance() < 0) return say('Advance cannot be more than the total.');
  paper(); show('result');
};
function paper() {
  const upi = $('upi').value.trim(), inv = q.invoice;
  let qr = '';
  if (inv && balance() > 0) {
    if (/^[\w.\-]+@[\w.\-]+$/.test(upi)) {
      const link = `upi://pay?pa=${upi}&pn=${encodeURIComponent($('biz').value || 'Payee')}&am=${balance().toFixed(2)}&cu=INR&tn=${inv}`;
      const code = qrcode(0, 'M'); code.addData(link); code.make();
      qr = code.createSvgTag(4, 8) + '<p style="text-align:center">Scan with any UPI app to pay</p>';
    } else qr = '<p class="warn">Add a valid UPI ID on the home screen to show the payment QR.</p>';
  }
  $('paper').innerHTML = `<h2>${esc($('biz').value || 'Your business')}</h2><p>${esc($('phone').value)}</p>
    <p><b>${inv ? 'Invoice ' + inv : 'Quote'}</b>${q.sample ? ' (sample data)' : ''}<br>${new Date().toLocaleDateString('en-IN')}<br>For: ${esc(q.customer || 'Customer')}<br>${esc(q.job)}</p>
    <table>${q.items.map(i => `<tr><td>${esc(i.name)}<br><small>${i.qty} × ${money(i.price)}</small></td><td>${money(i.qty * i.price)}</td></tr>`).join('')}
    <tr><td>Total</td><td>${money(total())}</td></tr><tr><td>Advance</td><td>${money(q.advance)}</td></tr><tr><td><b>Balance due</b></td><td><b>${money(balance())}</b></td></tr></table>${qr}`;
  $('convert').hidden = !!inv;
}
$('convert').onclick = () => { q.invoice = 'INV-' + Date.now().toString().slice(-6); paper(); say('✅ Invoice ready'); };
$('edit').onclick = () => { q.invoice = null; rows(); show('review'); };
$('logo').onclick = () => show('home');
$('pdf').onclick = () => print();
$('share').onclick = () => {
  const lines = [`*${$('biz').value || 'Quote'}*`, q.invoice ? 'Invoice ' + q.invoice : 'Quote', q.customer && 'For: ' + q.customer, q.job,
    ...q.items.map(i => `• ${i.name}: ${money(i.qty * i.price)}`), 'Total: ' + money(total()), 'Advance: ' + money(q.advance), '*Balance due: ' + money(balance()) + '*',
    q.invoice && $('upi').value && 'UPI ID: ' + $('upi').value, $('phone').value];
  open('https://wa.me/?text=' + encodeURIComponent(lines.filter(Boolean).join('\n')), '_blank');
};
const paperEl = $('paper');
paperEl.onpointermove = e => { if (calm) return; const r = paperEl.getBoundingClientRect(); paperEl.style.setProperty('--y', ((e.clientX - r.left) / r.width - .5) * 6 + 'deg'); paperEl.style.setProperty('--x', (.5 - (e.clientY - r.top) / r.height) * 6 + 'deg'); };
paperEl.onpointerleave = () => paperEl.removeAttribute('style');

$('make').onclick = () => { const text = $('text').value.trim(); text ? ask({ text }) : say('Type the job first, or tap the mic.'); };
$('sample').onclick = () => review({ sample: true, customer: 'Sharma ji', job: 'Painting two rooms', advance: 2000, missing: ['What is the price of the primer?'],
  items: [{ name: 'Labour', qty: 1, price: 8000 }, { name: 'Paint material', qty: 1, price: 3500 }, { name: 'Primer', qty: 1, price: null }] });

$('photo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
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
