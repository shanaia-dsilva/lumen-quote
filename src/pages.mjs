import { escape as e } from './security.mjs';
import { checkoutReturnPath, subscriptionPath, trialDays } from './billing.mjs';

function document(title, body, auth = false) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#13272a"><title>${e(title)} · Ida Lume</title><link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/assets/portal.css">${auth ? '<script src="/assets/auth.js" defer></script>' : ''}</head><body>${body}</body></html>`;
}

const brand = '<a href="/" class="brand"><span class="brand-mark" aria-hidden="true">IL</span> Ida Lume</a>';
const nav = link => `<header><div class="nav">${brand}${link}</div></header>`;
const signInLink = '<a href="/login" class="nav-link">Sign in</a>';
const signupLink = '<a href="/register" class="nav-link">Create account</a>';

export function page(title, body, { wide = false, script = false } = {}) {
  return document(title, `${nav('')}<main class="portal-panel${wide ? ' operator-panel' : ''}"><h1>${e(title)}</h1>${body}</main>`, script);
}

function authPage(title, intro, body, link = signInLink, error = '') {
  const alert = error ? `<p class="form-error" role="alert">${e(error)}</p>` : '';
  return document(title, `${nav(link)}<main class="auth-layout">
    <aside class="product" aria-label="About Ida Lume">
      <div class="product-intro"><p class="product-label">For laser cutting workshops</p>
        <h2>From drawing to invoice.</h2>
        <p>Price work using your material, machine and labour costs. Keep quotes, jobs and invoices together as each order moves through your shop.</p>
      </div>
      <ul class="product-features"><li>Import drawings and build quotes</li><li>Turn accepted quotes into jobs</li><li>Export invoices and reports</li></ul>
    </aside>
    <section class="auth-content" aria-labelledby="page-title"><div class="auth-inner">
      <h1 id="page-title">${e(title)}</h1><p class="intro">${intro}</p>
      ${alert}${body}
    </div></section>
  </main>`, true);
}

const field = (name, label, type, auto, { value = '', extra = '', hint = '' } = {}) =>
  `<div class="field"><label for="${name}">${label}</label><input id="${name}" type="${type}" name="${name}" value="${e(value)}" autocomplete="${auto}" ${hint ? `aria-describedby="${name}-hint"` : ''} required ${extra}>${hint ? `<small id="${name}-hint">${hint}</small>` : ''}</div>`;
const emailInput = (value, auto = 'email') => field('email', 'Email address', 'email', auto,
  { value, extra: 'maxlength="254" autocapitalize="none" spellcheck="false"' });
const passwordInput = (current = false) => `<div class="field"><label for="password">Password</label>
  <div class="password-box"><input id="password" name="password" type="password"
    autocomplete="${current ? 'current-password' : 'new-password'}" maxlength="128" required
    ${current ? '' : 'minlength="12" aria-describedby="password-hint"'}>
    <button class="password-toggle" type="button" aria-controls="password" hidden>Show</button>
  </div>${current ? '' : '<small id="password-hint">Use at least 12 characters.</small>'}</div>`;
const form = (action, fields, label, buttonClass = '') => `<form action="${action}" method="post">${fields}<button type="submit"${buttonClass ? ` class="${buttonClass}"` : ''}>${label}</button></form>`;
const hidden = (name, value) => `<input type="hidden" name="${name}" value="${e(value)}">`;
const terms = c => c.tosUrl
  ? `<a href="${e(c.tosUrl)}" target="_blank" rel="noopener noreferrer">subscription terms</a> and <a href="${e(c.privacyUrl)}" target="_blank" rel="noopener noreferrer">privacy policy</a>`
  : 'development terms for this local preview';

export const landing = () => authPage('Quoting for laser workshops',
  'Build a quote from your drawings, track the job, and send the invoice from one workshop workspace.',
  '<div class="actions"><a class="button" href="/register">Create an account</a></div>');
export const register = ({ email = '', error = '' } = {}) => authPage('Set up your workshop',
  'Enter your email to get a setup link. The link takes you to the page where you name your workshop and choose a password.',
  form('/register', emailInput(email), 'Continue with email') +
  '<p class="auth-note">Already have a workshop? <a href="/login">Sign in</a></p>', signInLink, error);
export const login = ({ email = '', error = '', openApp = false } = {}) => authPage('Sign in to your workshop',
  'Pick up your quotes, jobs and invoices where you left off.',
  form('/login', (openApp ? hidden('next', 'app') : '') + emailInput(email, 'username') + passwordInput(true) +
  '<a class="reset-link" href="/forgot">Forgot your password?</a>', 'Sign in') +
  '<p class="auth-note">New to Ida Lume? <a href="/register">Create an account</a></p>' +
  '<p class="auth-note">Still setting up your workshop? <a href="/resend">Send a new setup link</a></p>', signupLink, error);

export function requestLink(path, { email = '', error = '' } = {}) {
  const reset = path === '/forgot';
  return authPage(reset ? 'Reset your password' : 'Get a new setup link',
    reset ? 'Enter your account email and we’ll send you a secure reset link.' : 'Enter the email you used to start setting up your workshop.',
    form(path, emailInput(email), reset ? 'Send reset link' : 'Send setup link') +
    '<p class="auth-note"><a href="/login">Back to sign in</a></p>', signInLink, error);
}

export function delivery(config, email, purpose) {
  const reset = purpose === 'reset';
  const next = reset ? '/forgot' : '/resend';
  const action = reset ? 'Request a new reset link' : 'Resend setup link';
  const local = config.localInbox;
  const intro = `If this address is eligible, the ${reset ? 'password reset' : 'workshop setup'} link was sent to <strong>${e(email)}</strong>.`;
  const inbox = local
    ? `<p class="mail-note">This local app delivers messages to the test inbox.</p><a class="button" href="${e(local)}" target="_blank" rel="noopener noreferrer">Open local inbox</a>`
    : '<p class="mail-note">The link expires in 30 minutes. Check your spam folder if the message hasn’t arrived.</p>';
  return authPage(local ? 'Open your local inbox' : 'Check your email', intro,
    inbox + `<p class="auth-note"><a href="${next}">${action}</a> · <a href="/login">Back to sign in</a></p>`);
}

export function consumeLink(config, purpose, token, email, { workshop = '', error = '' } = {}) {
  const reset = purpose === 'reset';
  const fields = hidden('token', token) +
    field('email', 'Email address', 'email', 'username', { value: email, extra: 'readonly' }) +
    (reset ? '' : field('workshop', 'Workshop name', 'text', 'organization',
      { value: workshop, extra: 'maxlength="120"' })) + passwordInput() +
    (reset ? '' : `<label class="check"><input type="checkbox" required name="terms" value="yes"> <span>I accept the ${terms(config)}.</span></label>`);
  return authPage(reset ? 'Choose a new password' : 'Create your workshop',
    reset ? 'Set a new password for your Ida Lume account.' : 'Name your workshop and choose the password you’ll use to sign in.',
    form('/' + purpose, fields, reset ? 'Save password' : 'Create workshop'), signInLink, error);
}

export function expiredLink(purpose) {
  const reset = purpose === 'reset';
  return authPage('This link has expired', 'The link has expired or already been used.',
    `<div class="actions"><a class="button" href="${reset ? '/forgot' : '/resend'}">Request a new link</a><a href="/login">Sign in</a></div>`);
}

export const message = (title, detail, href = '/login', label = 'Sign in') =>
  page(title, `<p>${e(detail)}</p><p><a href="${href}">${label}</a></p>`);
export function portal(config, account, access, { installerReady, stripeCustomer, activeStripe, hasSubscribed, cancelableSubscription, desktop } = {}) {
  const csrf = hidden('csrf', account.csrf);
  const logout = form('/logout', csrf, 'Sign out', 'account-signout');
  const canCheckout = config.stripeKey && !account.suspended_at && !activeStripe;
  const eligibleTrial = canCheckout && !hasSubscribed;
  const canManage = config.stripeKey && stripeCustomer;
  const status = eligibleTrial && !access.read ? 'Free trial available' : access.label;
  const date = access.until ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(access.until) : '';
  const trialNote = eligibleTrial ? `<p>Try Ida Lume free for ${trialDays} days. Stripe collects a card and bills monthly after the trial unless you cancel first.</p>` : '';
  const checkout = canCheckout ? form('/billing/checkout', csrf, hasSubscribed ? 'Subscribe monthly' : `Start ${trialDays}-day free trial`) : '';
  const manage = canManage ? form('/billing/portal', csrf, 'Manage billing', 'secondary') : '';
  const cancel = canManage && cancelableSubscription ? form('/billing/cancel', csrf, 'Cancel plan', 'account-cancel') : '';
  const sandbox = /^(sk|rk)_test_/.test(config.stripeKey || '') ? '<span class="account-sandbox">Stripe test mode</span>' : '';
  const manual = !activeStripe && config.manual && account.approved_at && !account.suspended_at
    ? `<details class="account-transfer"><summary>Pay by bank transfer</summary><p>Contact support with workshop reference <code>${e(account.id)}</code>.</p></details>` : '';
  let download = '<p class="account-download-note">Download is available with an active trial or subscription.</p>';
  if (access.download) {
    download = installerReady
      ? '<a href="/download" class="button account-download-button">Download for Windows <span aria-hidden="true">↓</span></a>'
      : '<p class="account-download-note">Windows download coming soon</p>';
  }
  const preview = access.read && !config.production && !desktop ? '<a href="/preview">Open browser preview</a>' : '';
  const desktopEntry = desktop && access.write ? '<a href="/app" class="button account-download-button">Open workspace</a>' : '';
  const exportLink = access.read && !access.write ? '<a href="/app">Open read-only workspace</a>' : '';
  const accept = form('/terms', csrf + `<label class="check"><input type="checkbox" name="terms" required value="yes"> I accept the updated <span>${terms(config)}</span>.</label>`, 'Accept updated terms');
  return document('Your account', `${nav(logout)}<main class="customer-account">
    <div class="account-heading"><h1>Your account</h1><div class="account-identity"><strong>${e(account.name)}</strong><span>${e(account.email)}</span></div></div>
    ${account.current_terms ? `<div class="account-grid">
      <section class="account-download" aria-labelledby="download-title">
        <div class="download-copy">
          <p class="account-platform">Windows 11 · 64-bit</p>
          <h2 id="download-title">Ida Lume for Windows</h2>
          <p>Run quotes, jobs, and invoices from the desktop app.</p>
          <div class="download-action">${desktopEntry || download}</div>
        </div>
      </section>
      <section class="account-subscription" id="subscription" aria-labelledby="subscription-title">
        <div class="subscription-heading"><h2 id="subscription-title">Subscription</h2>${sandbox}</div>
        <div class="subscription-state"><strong>${e(status)}</strong>${date ? `<span>${status === 'Free trial' ? 'Trial ends' : access.write ? 'Access through' : 'Access ended'} <time datetime="${access.until.toISOString()}">${e(date)} UTC</time></span>` : ''}</div>
        ${trialNote || (canManage ? '<p>View invoices and update your payment method in Stripe.</p>' : '')}
        <div class="subscription-actions">${checkout}${manage}${cancel}</div>${manual}
      </section>
    </div>
    ${preview || exportLink ? `<div class="account-preview-links">${preview}${exportLink}</div>` : ''}` :
    `<section class="account-subscription account-terms"><h2>Accept the updated terms</h2>${accept}</section>`}
  </main>`);
}

export function checkoutPending() {
  return page('Confirming checkout', '<p role="status" data-checkout-wait>We’ll take you back to your account once Stripe confirms access.</p>' +
    `<div class="actions"><a class="button" href="${checkoutReturnPath}">Check again</a><a href="${subscriptionPath}">Back to your account</a></div>`, { script: true });
}
