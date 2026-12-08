// persimmon studio: serves the static site in ./public and sends the contact form through Resend.
// env: RESEND_API_KEY (required for sending), CONTACT_TO (inbox that gets the messages),
//      CONTACT_FROM (sender, default Resend's test sender), PORT (default 3000)
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const KEY = process.env.RESEND_API_KEY || '';
const TO = (process.env.CONTACT_TO || '').split(',').map(s => s.trim()).filter(Boolean);
const FROM = process.env.CONTACT_FROM || 'persimmon studio <onboarding@resend.dev>';
const ROOT = path.join(__dirname, 'public');

const TYPES = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const NEEDS = new Set(['brand identity', 'website', 'email design', 'something else']);

// simple in-memory rate limit: 5 sends per ip per 10 minutes
const hits = new Map();
const WINDOW = 10 * 60 * 1000, MAX = 5;
function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < WINDOW);
  if (list.length >= MAX) { hits.set(ip, list); return true; }
  list.push(now); hits.set(ip, list); return false;
}
setInterval(() => { const now = Date.now(); for (const [ip, l] of hits) if (!l.some(t => now - t < WINDOW)) hits.delete(ip); }, WINDOW).unref();

const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clientIp = req => (String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';

function readBody(req, limit = 20000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function contact(req, res) {
  let data;
  try { data = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'bad request' }); }
  if (!data || typeof data !== 'object') return json(res, 400, { error: 'bad request' });

  // honeypot: real people never fill this in. pretend it worked.
  if (typeof data.company === 'string' && data.company.trim()) return json(res, 200, { ok: true });

  const name = String(data.name || '').trim().slice(0, 120);
  const email = String(data.email || '').trim().slice(0, 200);
  const message = String(data.message || '').trim().slice(0, 5000);
  const need = Array.isArray(data.need) ? data.need.map(String).filter(n => NEEDS.has(n)) : [];
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || /[\r\n]/.test(email + name)) return json(res, 422, { error: 'invalid' });

  if (limited(clientIp(req))) return json(res, 429, { error: 'slow down' });
  if (!KEY || !TO.length) { console.error('contact: RESEND_API_KEY or CONTACT_TO not set'); return json(res, 503, { error: 'not configured' }); }

  const needLine = need.length ? need.join(', ') : 'not picked';
  const text = `name: ${name}\nemail: ${email}\nneeds: ${needLine}\n\n${message}\n`;
  const html = `<p><b>name:</b> ${esc(name)}<br><b>email:</b> ${esc(email)}<br><b>needs:</b> ${esc(needLine)}</p><p style="white-space:pre-wrap">${esc(message)}</p>`;

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: TO, reply_to: email, subject: `new project inquiry from ${name}`, text, html }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) { console.error('resend error', r.status, await r.text().catch(() => '')); return json(res, 502, { error: 'send failed' }); }
    return json(res, 200, { ok: true });
  } catch (e) {
    console.error('resend request failed', e.message);
    return json(res, 502, { error: 'send failed' });
  }
}

function serveStatic(req, res) {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'content-type': TYPES[ext] || 'application/octet-stream',
      'content-length': st.size,
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=604800',
      'x-content-type-options': 'nosniff',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/api/contact') {
    if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); return res.end(); }
    return contact(req, res).catch(() => json(res, 500, { error: 'server error' }));
  }
  if (url === '/healthz') return json(res, 200, { ok: true });
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res);
}).listen(PORT, () => console.log(`persimmon studio on :${PORT}${KEY && TO.length ? '' : ' (contact form not configured)'}`));
