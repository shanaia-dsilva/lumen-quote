import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { accounts, normalizeEmail } from './accounts.mjs';
import { accessFor, billing, checkoutReturnPath, subscriptionPath } from './billing.mjs';
import { configuration } from './config.mjs';
import { database } from './db.mjs';
import { verifyInvoices } from './invoices.mjs';
import { operatorRoutes } from './operator-routes.mjs';
import * as pages from './pages.mjs';
import { constantEqual, digest, limiter, stripeSignature } from './security.mjs';
import { calculateQuote, pricingJS, workbenchCSS, workbenchHTML, workbenchJS } from './ui.mjs';
import { drawingName, maxDrawingBytes, readDrawing, writeDrawing } from './drawings.mjs';
import { Problem, readWorkspace, saveWorkspace, scope, validateState } from './workspace.mjs';

const config = configuration();
const db = database(config.database);
const adminDB = config.operatorDatabase ? database(config.operatorDatabase) : db;
const identity = accounts(config, db);
const processor = billing(config, db);
const allowedIP = limiter(40, 15 * 60 * 1000);
const allowedAccount = limiter(15, 15 * 60 * 1000);
const allowedCheckout = limiter(12, 60 * 1000);
const assets = new Map();
for (const name of ['portal.css', 'cloud.css', 'cloud.js', 'auth.js', 'drawing-files.js', 'offline-drafts.js',
  'workshop-laser.jpg', 'app-icon-192.png', 'app-icon-512.png']) {
  assets.set('/assets/' + name, await readFile(new URL('../public/' + name, import.meta.url)));
}
assets.set('/assets/workbench.js', workbenchJS);
assets.set('/assets/workbench.css', workbenchCSS);
assets.set('/assets/pricing.js', pricingJS);
assets.set('/favicon.ico', await readFile(new URL('../public/favicon.ico', import.meta.url)));
assets.set('/ida-lume.webmanifest', await readFile(new URL('../public/ida-lume.webmanifest', import.meta.url)));
const worker = await readFile(new URL('../public/service-worker.js', import.meta.url), 'utf8');
assets.set('/service-worker.js', worker.replace('WORKBENCH_VERSION', digest(Buffer.concat([
  ...Array.from(assets.values(), value => Buffer.from(value)), Buffer.from(workbenchHTML + worker)
])).slice(0, 24)));
const offlineHTML = workbenchHTML.replace('<html ', '<html data-offline-shell ');

const eventTypes = new Set(['checkout.session.completed', 'invoice.paid', 'invoice.payment_failed', 'invoice.payment_action_required',
  'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted',
  'charge.refunded', 'charge.dispute.created']);
const appCSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src 'self'; frame-src blob:; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'";
const portalCSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'self' https://checkout.stripe.com https://billing.stripe.com; frame-ancestors 'none'; object-src 'none'";
const offlineWindow = 24 * 60 * 60;
const offlineCookie = (scope, age) => `lumen_offline_scope=${scope}; Path=/; Max-Age=${age}; SameSite=Strict${config.secure ? '; Secure' : ''}`;

function headers(response, csp) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  // HTML form submissions need an Origin header. Send only the site origin as
  // the referrer so verification and reset tokens in URLs stay private.
  response.setHeader('Referrer-Policy', 'strict-origin');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.setHeader('Content-Security-Policy', csp);
  if (config.secure) response.setHeader('Strict-Transport-Security', 'max-age=31536000');
}
function send(response, status, value, type = 'text/html; charset=utf-8') {
  response.writeHead(status, { 'Content-Type': type });
  response.end(value);
}
const json = (response, status, value) => send(response, status, JSON.stringify(value), 'application/json; charset=utf-8');
const redirect = (response, location) => { response.writeHead(303, { Location: location }); response.end(); };
const host = new URL(config.origin).host;
async function installer() {
  for (const path of [config.installer, config.legacyInstaller].filter(Boolean)) {
    const file = await stat(path).catch(() => null);
    if (file?.isFile()) return { path, size: file.size };
  }
  return null;
}

async function body(request, limit) {
  if (Number(request.headers['content-length']) > limit) { request.resume(); throw new Problem(413, 'Request too large.'); }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size <= limit) chunks.push(chunk);
      else reject(new Problem(413, 'Request too large.'));
    });
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}
async function fields(request) {
  if (!String(request.headers['content-type']).startsWith('application/x-www-form-urlencoded')) throw new Problem(415, 'Expected a form.');
  return Object.fromEntries(new URLSearchParams((await body(request, 8192)).toString()));
}
function csrf(account, supplied) {
  if (!constantEqual(account.csrf, supplied)) throw new Problem(403, 'Reload this page and try again.');
}
function checkAccountRate(request, form, group = 'account') {
  const ip = process.env.TRUST_CADDY_IP === '1' ? request.headers['x-real-ip'] || request.socket.remoteAddress : request.socket.remoteAddress;
  const key = normalizeEmail(form.email).slice(0, 254);
  if (!allowedIP(group + ':' + ip) || (key && !allowedAccount(group + ':' + key))) throw new Problem(429, 'Too many attempts. Try again later.');
}

const routeOperator = config.operatorPortal && operatorRoutes(config, adminDB, { send, redirect, fields, csrf, checkAccountRate });

async function linkPage(response, purpose, token, fields = {}, status = 200) {
  const email = await identity.linkRecipient(token, purpose);
  if (!email) return send(response, 410, pages.expiredLink(purpose));
  return send(response, status, pages.consumeLink(config, purpose, token, email, fields));
}

async function submitAccountForm(request, response, path) {
  const form = await fields(request);
  const isLink = path === '/verify' || path === '/reset';
  try {
    checkAccountRate(request, isLink ? {} : form);
    if (path === '/login') {
      response.setHeader('Set-Cookie', [await identity.login(form), offlineCookie('', 0)]);
      return redirect(response, form.next === 'app' ? '/app' : '/portal');
    }
    if (isLink) {
      const sessionCookie = await identity.consume(form, path.slice(1));
      if (path === '/verify') {
        response.setHeader('Set-Cookie', [sessionCookie, offlineCookie('', 0)]);
        return redirect(response, '/portal');
      }
      return send(response, 200, pages.message('Password updated', 'Sign in with your new password.'));
    }
    const purpose = path === '/forgot' ? 'reset' : 'verify';
    const email = normalizeEmail(form.email);
    if (path === '/register') await identity.register(form);
    else await identity.issue(email, purpose);
    return send(response, 200, pages.delivery(config, email, purpose));
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    const values = { email: normalizeEmail(form.email), workshop: String(form.workshop || ''), error: error.message };
    if (isLink) {
      if (error.status === 410) return send(response, 410, pages.expiredLink(path.slice(1)));
      return linkPage(response, path.slice(1), form.token, values, error.status);
    }
    const screen = path === '/login' ? pages.login({ ...values, openApp: form.next === 'app' }) : path === '/register' ? pages.register(values) : pages.requestLink(path, values);
    return send(response, error.status, screen);
  }
}
function refreshQuoteNumbers(state, previous) {
  // Imported quotes without an issue snapshot retain the legacy totals.
  const old = new Map(previous?.quotes.map(quote => [quote.id, quote.saved]) || []);
  for (const quote of state.quotes) {
    if (!quote.issue || quote.status === 'Draft' || (old.has(quote.id) && old.get(quote.id) === quote.saved)) continue;
    const values = calculateQuote(quote, state);
    if (![values.net, values.gst, values.total, values.cost, values.margin].every(Number.isFinite) ||
      !quote.issue.document?.items || quote.issue.document.items.length !== values.lines.length) {
      throw new Problem(422, 'The quote calculation is invalid.');
    }
    Object.assign(quote, { net: values.net, total: values.total, cost: values.cost, margin: values.margin });
    const doc = quote.issue.document;
    Object.assign(doc, { net: values.net, gst: values.gst, total: values.total, cost: values.cost });
    doc.sums = [['Subtotal', values.sub]];
    if (values.disc) doc.sums.push(['Discount', -values.disc]);
    if (values.rushAmt) doc.sums.push(['Rush service', values.rushAmt]);
    if (values.deliv) doc.sums.push(['Delivery', values.deliv]);
    if (values.minApplied) doc.sums.push(['Minimum order adjustment', Math.round((values.net - values.raw) * 100) / 100]);
    values.lines.forEach((line, i) => Object.assign(doc.items[i], { qty: line.qty, unit: line.sell / line.qty, amount: line.sell }));
  }
}
async function workspace(request, response, account) {
  const editing = request.method === 'PUT';
  if (!editing) response.setHeader('Set-Cookie', offlineCookie('', 0));
  let state, writeHash;
  if (editing) {
    csrf(account, request.headers['x-csrf']);
    if (!/^\d{1,18}$/.test(request.headers['if-match'] || '')) throw new Problem(428, 'Workspace version required.');
    if (!String(request.headers['content-type']).startsWith('application/json')) throw new Problem(415, 'Expected JSON.');
    try {
      const raw = await body(request, 8 * 1024 * 1024);
      writeHash = digest(raw);
      state = JSON.parse(raw.toString());
    }
    catch (error) { if (error instanceof Problem) throw error; throw new Problem(400, 'Invalid JSON.'); }
    validateState(state);
  }
  const result = await db.transaction(async client => {
    const workshop = (await client.query('SELECT * FROM workshops WHERE id=$1 AND owner_id=$2 FOR ' +
      (editing ? 'UPDATE' : 'SHARE'), [account.id, account.account_id])).rows[0];
    const access = await accessFor(client, workshop, config);
    if (!access[editing ? 'write' : 'read']) throw new Problem(403, access.label);
    await scope(client, workshop.id);
    if (!editing) {
      const offlineScope = access.write ? digest('offline-drafts:' + account.csrf) : null;
      const offlineUntil = offlineScope ? Math.min(Date.now() + offlineWindow * 1000, +access.until || Infinity) : null;
      return { state: await readWorkspace(client, workshop.id), revision: workshop.revision, csrf: account.csrf,
        access, email: account.email, workshop: workshop.name, workshopId: workshop.id, offlineScope, offlineUntil };
    }
    if (request.headers['if-match'] !== workshop.revision) {
      if (BigInt(workshop.revision) === BigInt(request.headers['if-match']) + 1n && workshop.last_write_hash === writeHash) {
        return { revision: workshop.revision };
      }
      throw new Problem(409, 'This workshop changed on another device.');
    }
    const previous = await readWorkspace(client, workshop.id);
    refreshQuoteNumbers(state, previous);
    verifyInvoices(state, previous);
    await saveWorkspace(client, workshop.id, state);
    return (await client.query('UPDATE workshops SET revision=revision+1,last_write_hash=$2 WHERE id=$1 RETURNING revision', [workshop.id, writeHash])).rows[0];
  });
  if (!editing) response.setHeader('Set-Cookie', offlineCookie(result.offlineScope || '', result.offlineScope ? offlineWindow : 0));
  json(response, 200, result);
}

async function drawing(request, response, account, id) {
  const editing = request.method === 'PUT';
  if (editing) csrf(account, request.headers['x-csrf']);
  const filename = editing ? drawingName(request.headers['x-drawing-name']) : null;
  if (editing && request.headers['content-type'] !== 'application/octet-stream') throw new Problem(415, 'Expected a drawing file.');
  const contents = editing ? await body(request, maxDrawingBytes) : null;
  const result = await db.transaction(async client => {
    const { rows: [workshop] } = await client.query('SELECT * FROM workshops WHERE id=$1 AND owner_id=$2 FOR ' +
      (editing ? 'UPDATE' : 'SHARE'), [account.id, account.account_id]);
    if (!workshop) throw new Problem(404, 'Workshop not found.');
    const access = await accessFor(client, workshop, config);
    if (!access[editing ? 'write' : 'read']) throw new Problem(403, access.label);
    return editing ? writeDrawing(client, workshop.id, id, filename, contents) : readDrawing(client, workshop.id, id);
  });
  if (editing) { response.writeHead(204); return response.end(); }
  response.setHeader('X-Drawing-Name', encodeURIComponent(result.filename));
  response.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(result.filename).replace(/[!'()*]/g,
    character => '%' + character.charCodeAt(0).toString(16).toUpperCase()));
  return send(response, 200, result.contents, 'application/octet-stream');
}

async function route(request, response) {
  headers(response, portalCSP);
  if (request.headers.host !== host || !/^\/(?!\/)/.test(request.url)) throw new Problem(400, 'Invalid host.');
  const url = new URL(request.url, config.origin);
  const path = url.pathname;
  const method = request.method;
  if (path === '/health' && method === 'GET') {
    await db.pool.query('SELECT 1 FROM workshops LIMIT 1');
    return json(response, 200, { ok: true });
  }
  if (path === '/webhooks/stripe' && method === 'POST') {
    if (!config.stripeKey) throw new Problem(404, 'Unavailable.');
    const raw = await body(request, 1024 * 1024);
    if (!stripeSignature(raw, request.headers['stripe-signature'], config.webhookSecret)) throw new Problem(400, 'Invalid webhook signature.');
    let event;
    try { event = JSON.parse(raw); } catch { throw new Problem(400, 'Invalid webhook body.'); }
    if (event.livemode !== /^(sk|rk)_live_/.test(config.stripeKey) ||
      event.account || !/^evt_[\w]+$/.test(event.id || '') || !event.data?.object?.id) throw new Problem(400, 'Invalid webhook event.');
    if (eventTypes.has(event.type)) {
      await db.pool.query('INSERT INTO billing_events(event_id,event_type,body) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
        [event.id, event.type, event]);
    }
    return json(response, 200, { received: true });
  }
  if (method === 'GET' && assets.has(path)) {
    const types = { ico: 'image/x-icon', jpg: 'image/jpeg', png: 'image/png', webmanifest: 'application/manifest+json',
      js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };
    if (path === '/service-worker.js') headers(response, appCSP);
    return send(response, 200, assets.get(path), types[path.split('.').at(-1)]);
  }
  if (method === 'GET' && path === '/offline-workbench') {
    headers(response, appCSP);
    return send(response, 200, offlineHTML);
  }
  if (['POST', 'PUT'].includes(method) && request.headers.origin !== config.origin) throw new Problem(403, 'Request origin rejected.');
  if (path === '/admin' || path.startsWith('/admin/')) {
    if (!routeOperator) throw new Problem(404, 'This page does not exist.');
    return routeOperator(request, response, url);
  }
  if (method === 'GET') {
    if (path === '/') return send(response, 200, pages.landing());
    if (path === '/login') {
      const openApp = url.searchParams.get('next') === 'app';
      return (await identity.session(request)) ? redirect(response, openApp ? '/app' : '/portal') : send(response, 200, pages.login({ openApp }));
    }
    if (path === '/register') return send(response, 200, pages.register());
    if (path === '/forgot' || path === '/resend') return send(response, 200, pages.requestLink(path));
    if (path === '/verify' || path === '/reset') return linkPage(response, path.slice(1), url.searchParams.get('token'));
  }
  if (method === 'POST' && ['/register', '/login', '/resend', '/forgot', '/verify', '/reset'].includes(path)) {
    return submitAccountForm(request, response, path);
  }
  const account = await identity.session(request);
  if (!account) {
    if (path === '/api/workspace' && method === 'GET') response.setHeader('Set-Cookie', offlineCookie('', 0));
    if (path.startsWith('/api/')) throw new Problem(401, 'Sign in again to access the workspace.');
    if (path === '/app') return redirect(response, '/login?next=app');
    if (['/portal', '/preview', '/download', '/billing', '/billing/checkout', '/billing/portal', '/billing/cancel', '/terms', '/logout'].includes(path)) {
      return redirect(response, '/login');
    }
    throw new Problem(404, 'This page does not exist.');
  }
  if (method === 'POST' && path === '/logout') {
    const form = await fields(request);
    csrf(account, form.csrf);
    await db.pool.query('DELETE FROM sessions WHERE digest=$1', [account.digest]);
    response.setHeader('Set-Cookie', [identity.clear(), offlineCookie('', 0)]);
    return redirect(response, '/login');
  }
  if (method === 'POST' && path === '/terms') {
    const form = await fields(request);
    csrf(account, form.csrf);
    if (form.terms !== 'yes') throw new Problem(422, 'Accept the terms to proceed.');
    await db.pool.query('INSERT INTO terms_acceptances(account_id,version) VALUES($1,$2) ON CONFLICT DO NOTHING',
      [account.account_id, config.tosVersion]);
    return redirect(response, '/portal');
  }
  if (path === '/api/workspace' && ['GET', 'PUT'].includes(method)) {
    if (!account.current_terms) {
      if (method === 'GET') response.setHeader('Set-Cookie', offlineCookie('', 0));
      throw new Problem(403, 'Accept the updated terms in the account portal.');
    }
    return workspace(request, response, account);
  }
  const drawingPath = /^\/api\/drawings\/([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.exec(path);
  if (drawingPath && ['GET', 'PUT'].includes(method)) {
    if (!account.current_terms) throw new Problem(403, 'Accept the updated terms in the account portal.');
    return drawing(request, response, account, drawingPath[1]);
  }
  const checkoutReturned = method === 'GET' && url.searchParams.get('checkout') === 'complete';
  if (checkoutReturned && account.current_terms && ['/billing', '/preview'].includes(path)) {
    return redirect(response, checkoutReturnPath);
  }
  if (method === 'GET' && path === '/portal') {
    const access = await accessFor(db.pool, account, config);
    if (checkoutReturned && account.current_terms && config.stripeKey && !account.suspended_at) {
      return access.write ? redirect(response, '/portal') : send(response, 200, pages.checkoutPending());
    }
    const billingState = account.current_terms && config.stripeKey ? await processor.portalState(account) : {};
    return send(response, 200, pages.portal(config, account, access, {
      ...billingState, desktop: url.searchParams.get('desktop') === '1', installerReady: access.download && Boolean(await installer())
    }));
  }
  if (!account.current_terms) return redirect(response, '/portal');
  if (method === 'GET' && path === '/billing') return redirect(response, subscriptionPath);
  if (method === 'GET' && ['/app', '/preview'].includes(path)) {
    const access = await accessFor(db.pool, account, config);
    if (!access.read) return redirect(response, path === '/app' ? '/portal?desktop=1' : '/portal');
    headers(response, appCSP);
    return send(response, 200, workbenchHTML);
  }
  if (method === 'GET' && path === '/download') {
    if (!(await accessFor(db.pool, account, config)).download) throw new Problem(403, 'An active trial or subscription is required.');
    const file = await installer();
    if (!file) throw new Problem(404, 'The Windows installer is not published yet.');
    response.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': file.size,
      'Content-Disposition': 'attachment; filename="Ida Lume Setup.exe"' });
    await pipeline(createReadStream(file.path), response);
    return;
  }
  if (method === 'POST' && ['/billing/checkout', '/billing/portal', '/billing/cancel'].includes(path)) {
    const form = await fields(request);
    csrf(account, form.csrf);
    if (!allowedCheckout(account.id)) throw new Problem(429, 'Try again in a minute.');
    const target = path === '/billing/checkout' ? await processor.checkout(account, account.email) : await processor.portal(account, path === '/billing/cancel');
    const destination = new URL(target);
    if (destination.protocol !== 'https:' || !['checkout.stripe.com', 'billing.stripe.com'].includes(destination.hostname)) throw new Problem(502, 'Billing returned an unexpected address.');
    return redirect(response, destination.href);
  }
  throw new Problem(404, 'This page does not exist.');
}

const server = createServer((request, response) => {
  route(request, response).catch(error => {
    if (response.headersSent) return response.destroy();
    const status = error instanceof Problem ? error.status : (error.code === '23505' ? 409 : 500);
    if (status === 500) console.error('Request failed', error.code || error.name);
    const message = error instanceof Problem ? error.message :
      status === 409 ? 'A record or document number is already in use.' : 'The service could not complete the request.';
    if (request.url.startsWith('/api/') || request.url.startsWith('/webhooks/')) return json(response, status, { error: message });
    return send(response, status, pages.message('Ida Lume', message, '/portal', 'Return to account'));
  });
});
server.requestTimeout = 30000;
server.headersTimeout = 10000;
server.listen(config.port, config.bind, () => console.log('Ida Lume listening at', config.origin));
let working = false;
const events = setInterval(async () => {
  if (working) return;
  working = true;
  try { await processor.processEvents(); }
  catch (error) { console.error('Billing worker unavailable', error.code || error.name); }
  finally { working = false; }
}, 2500);
const cleanup = setInterval(() => {
  db.pool.query(`DELETE FROM sessions WHERE expires_at<=now();
    DELETE FROM account_tokens WHERE expires_at<=now();`).catch(error => console.error('Session cleanup failed', error.code || error.name));
  if (routeOperator) adminDB.pool.query(`DELETE FROM operator_sessions WHERE expires_at<=now();
    DELETE FROM operator_setup_tokens WHERE expires_at<=now();`).catch(error => console.error('Admin session cleanup failed', error.code || error.name));
}, 3600000);
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  clearInterval(events);
  clearInterval(cleanup);
  server.close(() => {
    void db.pool.end();
    if (adminDB !== db) void adminDB.pool.end();
  });
});
