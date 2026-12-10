// Tidewell Goods: a deliberately BROKEN online shop for testing wick-ag-lens and its self-healing skill.
// No dependencies.
//
//   node server.mjs                      (from this folder; port with BROKEN_SHOP_PORT, default 4400)
//
//   http://127.0.0.1:4400/               public pages: /, /products.html, /product.html, /contact.html, /help.html
//   http://127.0.0.1:4400/login.html     sign in with  shopper / Tide+Well1   (demo credentials, not real secrets)
//   http://127.0.0.1:4400/account.html   protected: redirects to the login page unless you are signed in
//   http://127.0.0.1:4400/checkout.html  protected
//
// Pages may contain {{header}}, {{footer}} and {{overlays}}: they are replaced with the files in partials/, so a fix in a
// partial fixes every page that uses it (like a shared component in a real app).
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.BROKEN_SHOP_PORT || 4400);
const VALID = { user: 'shopper', password: 'Tide+Well1' };
const COOKIE = 'tidewell_session=ok';
const PROTECTED = new Set(['/account.html', '/checkout.html']);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.vtt': 'text/vtt; charset=utf-8',
};
// help.html is deliberately served with a legacy charset (no UTF-8), to trigger the Page Encoding audit.
const TYPE_OVERRIDE = { '/help.html': 'text/html; charset=iso-8859-1' };

const partial = (name) => fs.readFileSync(path.join(here, 'partials', `${name}.html`), 'utf8');
const redirect = (res, to, headers = {}) => res.writeHead(302, { Location: to, ...headers }).end();

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const signedIn = (req.headers.cookie || '').split(/;\s*/).includes(COOKIE);

  if (req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const f = Object.fromEntries(new URLSearchParams(body));
      if (url.pathname === '/login') {
        if (f.username === VALID.user && f.password === VALID.password) {
          const next = PROTECTED.has(f.next) ? f.next : '/account.html';
          return redirect(res, next, { 'Set-Cookie': `${COOKIE}; Path=/; HttpOnly; SameSite=Lax` });
        }
        return redirect(res, '/login.html?error=1');
      }
      if (url.pathname === '/logout') {
        return redirect(res, '/', { 'Set-Cookie': 'tidewell_session=; Path=/; Max-Age=0' });
      }
      // Every other form (newsletter, contact, checkout...) just comes back to the home page.
      redirect(res, '/?sent=1');
    });
    return;
  }

  let pathname = url.pathname === '/' ? '/index.html' : url.pathname;
  if (PROTECTED.has(pathname) && !signedIn) {
    return redirect(res, `/login.html?next=${encodeURIComponent(pathname)}`);
  }

  const file = path.normalize(path.join(here, pathname));
  const ext = path.extname(file);
  const inside = file.startsWith(here + path.sep) && !file.startsWith(path.join(here, 'partials'));
  if (!inside || !TYPES[ext] || !fs.existsSync(file) || file === fileURLToPath(import.meta.url)) {
    return res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
  }

  const type = TYPE_OVERRIDE[pathname] || TYPES[ext];
  if (ext === '.html') {
    const html = fs.readFileSync(file, 'utf8')
      .replace('{{header}}', () => partial('header'))
      .replace('{{footer}}', () => partial('footer'))
      .replace('{{overlays}}', () => partial('overlays'));
    return res.writeHead(200, { 'Content-Type': type }).end(html);
  }
  res.writeHead(200, { 'Content-Type': type });
  fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => {
  console.log(`Tidewell Goods (broken on purpose) on http://127.0.0.1:${port}  (sign in: ${VALID.user} / ${VALID.password})`);
});
