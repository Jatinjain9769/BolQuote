// Local testing only. Vercel does not use this file.
import http from 'node:http';
import fs from 'node:fs';
import handler from './api/quote.js';
try { for (const l of fs.readFileSync('.env', 'utf8').split('\n')) { const m = l.match(/^\s*(\w+)\s*=\s*(.*?)\s*$/); if (m) process.env[m[1]] = m[2]; } }
catch { console.log('No .env file found. Copy .env.example to .env and add your key.'); }
const files = { '/': ['index.html','text/html'], '/style.css': ['style.css','text/css'], '/app.js': ['app.js','text/javascript'] };
http.createServer(async (req, res) => {
  res.status = c => (res.statusCode = c, res);
  res.json = o => (res.setHeader('Content-Type','application/json'), res.end(JSON.stringify(o)));
  if (req.url === '/api/quote') {
    let body = ''; for await (const c of req) body += c;
    try { req.body = JSON.parse(body || '{}'); } catch { return res.status(400).json({ error: 'Bad request.' }); }
    return handler(req, res);
  }
  const f = files[req.url.split('?')[0]];
  if (!f) return res.status(404).end('Not found');
  res.setHeader('Content-Type', f[1] + '; charset=utf-8'); res.end(fs.readFileSync(f[0]));
}).listen(3000, 'localhost', () => console.log('BolQuote running at http://localhost:3000'));
