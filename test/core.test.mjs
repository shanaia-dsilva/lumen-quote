import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { configuration } from '../src/config.mjs';
import { hashPassword, stripeSignature, verifyPassword } from '../src/security.mjs';
import { calculateQuote, workbenchHTML, workbenchJS } from '../src/ui.mjs';
import { validateState } from '../src/workspace.mjs';
import { amountInMinorUnits } from '../src/workshop-admin.mjs';

test('operator transfer amounts use the currency precision without floating-point rounding', () => {
  assert.equal(amountInMinorUnits('29.09', 'AUD'), '2909');
  assert.equal(amountInMinorUnits('29', 'JPY'), '29');
  assert.equal(amountInMinorUnits('12.345', 'KWD'), '12345');
  assert.throws(() => amountInMinorUnits('29.001', 'AUD'), /decimal places/);
  assert.throws(() => amountInMinorUnits('29', 'ABC'), /valid amount and currency/);
});

test('password hashing is salted and rejects the wrong password', async () => {
  const hash = await hashPassword('a memorable test password');
  assert.notEqual(hash, await hashPassword('a memorable test password'));
  assert.ok(await verifyPassword('a memorable test password', hash));
  assert.equal(await verifyPassword('a different test password', hash), false);
});

test('webhook signature binds timestamp and the exact bytes', () => {
  const raw = Buffer.from('{"id":"evt_test"}'), time = 1700000000, secret = 'demo';
  const hmac = createHmac('sha256', secret).update(time + '.').update(raw).digest('hex');
  const header = 't=' + time + ',v1=' + hmac;
  assert.ok(stripeSignature(raw, header, secret, time));
  assert.equal(stripeSignature(raw, header, secret, time + 301), false);
  assert.equal(stripeSignature(Buffer.from('{}'), header, secret, time), false);
});

test('configuration fails closed for production', () => {
  assert.throws(() => configuration({ NODE_ENV: 'production' }), /requires HTTPS/);
  assert.throws(() => configuration({ STRIPE_SECRET_KEY: 'sk_test_example' }), /price and webhook secret/);
  assert.throws(() => configuration({ APP_ORIGIN: 'https://example.test/subdirectory' }), /origin without a path/);
});

test('email capture is limited to loopback and Resend takes precedence', () => {
  assert.equal(configuration({}).localInbox, 'http://localhost:8025');
  assert.equal(configuration({ BIND: '0.0.0.0' }).localInbox, undefined);
  assert.equal(configuration({ APP_ORIGIN: 'https://staging.lumen.test' }).localInbox, undefined);
  assert.equal(configuration({ RESEND_API_KEY: 're_example', EMAIL_FROM: 'accounts@lumen.test' }).localInbox, undefined);
  assert.throws(() => configuration({ LOCAL_INBOX_URL: 'http://example.com:8025' }), /loopback HTTP origin/);
});

test('workbench rebrands legacy markup without changing its layout and the script compiles', async () => {
  const legacy = await readFile(new URL('../public/original.html', import.meta.url), 'utf8');
  const originalMarkup = legacy.split('<script>')[0];
  assert.ok(workbenchHTML.startsWith(originalMarkup.replaceAll('Lumen Quote, part of IDA', 'Ida Lume')
    .replaceAll('Lumen Quote', 'Ida Lume').replace('<b>LQ</b><i', '<b>LUME</b><i')));
  assert.match(workbenchHTML, /<title>Ida Lume<\/title>/);
  assert.ok(!workbenchJS.includes('LIC_DEMO'));
  assert.doesNotThrow(() => new Function(workbenchJS));
});

test('hosted job folders use workshop-scoped browser handles', () => {
  assert.ok(workbenchJS.includes("indexedDB.open('lumen-quote-folders:'+window.lumenCloud.initial.workshopId"));
  assert.ok(workbenchJS.includes("indexedDB.open('lumen-quote-drawings:'+window.lumenCloud.initial.workshopId"));
  assert.ok(!workbenchJS.includes("webHost.postMessage('fs|"));
});

const state = () => ({
  set: { biz: {}, machine: {}, discounts: [], gst: 10, operatorHr: 30, attend: 100, rush: 20 },
  draft: null, cats: null, view: 'quote', mats: [], quotes: [], jobs: [], invoices: [], customers: [], tasks: []
});

test('shared calculator keeps the same quote pricing formula', () => {
  const result = calculateQuote({ procMk: 100, matMk: 0, delivery: 10, rush: true,
    lines: [{ qty: 3, cutMin: 10, timeBasis: 'part', extra: 20 }] }, state());
  assert.equal(result.laserMin, 30);
  assert.equal(result.net, 70);
  assert.equal(result.gst, 7);
  assert.equal(result.total, 77);
});

test('workspace validation rejects unsafe image attributes, duplicate document IDs, and bad totals', () => {
  assert.ok(validateState(state()));
  assert.ok(validateState({ ...state(), view: 'home' }));
  const image = state();
  image.set.biz.logo = 'data:image/png;base64,a" onload="anything';
  assert.throws(() => validateState(image), { status: 422 });
  const duplicate = state();
  duplicate.quotes = [{ id: 'one', no: 'Q-1', lines: [] }, { id: 'two', no: 'Q-1', lines: [] }];
  assert.throws(() => validateState(duplicate), { status: 422 });
  const invoice = state();
  invoice.invoices.push({ id: 'one', no: 'I-1', cust: {}, items: [], sums: [], net: 10, gst: 1, total: 13 });
  assert.throws(() => validateState(invoice), { status: 422 });
});
