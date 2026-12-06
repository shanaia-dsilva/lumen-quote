import { escape as e } from './security.mjs';

export function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(title)} · Lumen Quote</title><link rel="stylesheet" href="/assets/portal.css"></head><body><header><a href="/" class="brand"><span aria-hidden="true">LQ</span> Lumen Quote</a></header><main><h1>${e(title)}</h1>${body}</main></body></html>`;
}
const input = (name, label, type, auto, extra = '') =>
  `<label>${label}<input type="${type}" name="${name}" autocomplete="${auto}" required ${extra}></label>`;
const password = input('password', 'Password', 'password', 'new-password', 'minlength="12" maxlength="128"');
const email = input('email', 'Email', 'email', 'email', 'maxlength="254"');
const form = (action, fields, label) => `<form action="${action}" method="post">${fields}<button>${label}</button></form>`;
const hidden = (name, value) => `<input type="hidden" name="${name}" value="${e(value)}">`;
const terms = c => c.tosUrl
  ? `<a href="${e(c.tosUrl)}" target="_blank" rel="noopener">subscription terms</a> and <a href="${e(c.privacyUrl)}" target="_blank" rel="noopener">privacy policy</a>`
  : 'development terms for this local preview';
export const landing = () => page('Laser quoting for your workshop',
  '<p>Create quotes from drawings, turn accepted quotes into jobs, and issue invoices in Lumen Quote for Windows.</p><div class="actions"><a class="button" href="/register">Create workshop account</a><a href="/portal">Sign in or manage billing</a></div>');
export const register = c => page('Create workshop account', form('/register',
  input('workshop', 'Workshop name', 'text', 'organization', 'maxlength="120"') + email + password +
  `<label class="check"><input type="checkbox" required name="terms" value="yes"> I accept the <span>${terms(c)}</span>.</label>`, 'Create account'));
export const login = () => page('Sign in', form('/login', email + input('password', 'Password', 'password', 'current-password', 'maxlength="128"'), 'Sign in') +
  '<p><a href="/forgot">Reset password</a> · <a href="/resend">Resend verification email</a> · <a href="/register">Create account</a></p>');
export const requestLink = (path, label) => page(label, form(path, email, 'Send email'));
export const consumeLink = (kind, value) => page(kind === 'verify' ? 'Verify email' : 'Reset password',
  form('/' + kind, hidden('token', value) + (kind === 'reset' ? password : input('password', 'Signup password', 'password', 'current-password')), kind === 'verify' ? 'Verify email' : 'Save password'));
export const message = (title, detail, href = '/login', label = 'Sign in') =>
  page(title, `<p>${e(detail)}</p><p><a href="${href}">${label}</a></p>`);
export function portal(config, account, access, options) {
  const csrf = hidden('csrf', account.csrf);
  const date = access.until ? new Date(access.until).toISOString().slice(0, 10) : '';
  const status = `<p class="state">${e(access.label)}${date ? ' · Access through ' + date + ' UTC' : ''}</p>`;
  const checkout = config.stripeKey && !options.activeStripe && account.approved_at && !account.suspended_at
    ? form('/billing/checkout', csrf, 'Subscribe monthly') : '';
  const manage = config.stripeKey && options.stripeCustomer
    ? form('/billing/portal', csrf, 'Manage billing') : '';
  const pending = options.returned ? '<p>Payment confirmation can take a moment. <a href="/portal?checkout=complete">Refresh status</a>.</p>' : '';
  const manual = config.manual && account.approved_at && !account.suspended_at
    ? `<p>For bank-transfer billing, contact support and include workshop reference <code>${e(account.id)}</code>.</p>` : '';
  const download = access.download
    ? options.installerReady ? '<a class="button" href="/download">Download for Windows</a>' : '<p>The Windows installer is being prepared.</p>'
    : '';
  const entry = access.read ? '<a class="button secondary" href="/app">Open workspace</a>' : '';
  const accept = form('/terms', csrf + `<label class="check"><input type="checkbox" name="terms" required value="yes"> I accept the updated <span>${terms(config)}</span>.</label>`, 'Accept updated terms');
  return page(account.name,
    `<p class="account">${e(account.email)}</p>${status}${account.current_terms
      ? pending + '<div class="actions">' + download + entry + checkout + manage + '</div>' + manual : accept}` +
    form('/logout', csrf, 'Sign out'));
}
