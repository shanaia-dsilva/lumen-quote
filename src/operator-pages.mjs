import { page } from './pages.mjs';
import { escape as e } from './security.mjs';

const hidden = (key, value) => `<input type="hidden" name="${key}" value="${e(value)}">`;
const field = (name, label, attributes) => `<label class="field">${label}<input name="${name}" ${attributes}></label>`;
const errorMessage = message => message ? `<p class="form-error" role="alert">${e(message)}</p>` : '';
const date = value => value ? new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'
}).format(new Date(value)) + ' UTC' : '—';
function money(value, currency) {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'code' });
  return format.format(Number(value) / 10 ** format.resolvedOptions().maximumFractionDigits);
}
const actions = {
  approve: 'Approve workshop', suspend: 'Suspend access', unsuspend: 'Restore access',
  'record-transfer': 'Record bank transfer', 'revoke-transfer': 'Reverse bank transfer'
};

export function loginPage(error = '', email = '') {
  return page('Ida Lume admin', `<p class="intro">Sign in to review workshop applications and manage customer access.</p>${errorMessage(error)}
  <form method="post" action="/admin/login">
    ${field('email', 'Operator email', `type="email" autocomplete="username" maxlength="254" required value="${e(email)}"`)}
    ${field('password', 'Password', 'type="password" autocomplete="current-password" maxlength="128" required')}
    <button>Sign in to admin</button>
  </form><p class="auth-note">First time signing in as an operator? Open your admin setup link to choose your admin password.</p>
  <p><a href="/login">Workshop sign-in</a></p>`);
}

export function setupPage(email, token, error = '') {
  return page('Set up your admin account', `<p>Choose an operator password for <strong>${e(email)}</strong>.</p>${errorMessage(error)}
    <form method="post" action="/admin/setup">${hidden('token', token)}
    ${field('email', 'Operator email', `type="email" readonly autocomplete="username" value="${e(email)}"`)}
    ${field('password', 'New password', 'type="password" autocomplete="new-password" minlength="14" maxlength="128" required aria-describedby="operator-password-hint"')}
    <small id="operator-password-hint">Use at least 14 characters.</small>
    <button>Set password and sign in</button></form>`);
}

function operatorNav(operator) {
  return `<div class="operator-nav"><a href="/admin">All workshops</a><span>${e(operator.email)}</span>
    <form action="/admin/logout" method="post">${hidden('csrf', operator.csrf)}<button class="secondary">Sign out</button></form></div>`;
}

export function dashboard(config, operator, workshops, search, current, hasNext) {
  const pending = config.stripeKey ? 'Awaiting first payment' : 'Awaiting approval';
  const rows = workshops.map(w => `<tr><td><a href="/admin/workshops/${e(w.id)}">${e(w.name)}</a></td>
    <td>${e(w.email)}</td><td>${w.suspended_at ? 'Suspended' : w.approved_at ? 'Approved' : pending}</td>
    <td>${w.paid_until ? date(w.paid_until) : '—'}</td></tr>`).join('');
  const nav = [current > 1 ? `<a href="/admin?q=${encodeURIComponent(search)}&amp;page=${current - 1}">Previous page</a>` : '',
    hasNext ? `<a href="/admin?q=${encodeURIComponent(search)}&amp;page=${current + 1}">Next page</a>` : ''].join('');
  return page('Workshop administration', `${operatorNav(operator)}
    <form method="get" action="/admin" class="operator-search">
      ${field('q', 'Find a workshop', `type="search" maxlength="120" placeholder="Workshop name or owner email" value="${e(search)}"`)}
      <button>Search</button>
    </form>
    <div class="operator-table"><table><thead><tr><th>Workshop</th><th>Owner</th><th>Approval</th><th>Latest paid period ends</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4">No verified workshops match this search.</td></tr>'}</tbody></table></div>
    ${nav ? '<div class="actions">' + nav + '</div>' : ''}`, { wide: true });
}

export function workshopPage(config, operator, workshop, access, subscriptions, periods, audit, notice = '', error = '') {
  const path = '/admin/workshops/' + e(workshop.id);
  const base = action => hidden('csrf', operator.csrf) + hidden('action', action);
  const reason = field('reason', 'Reason', 'required maxlength="250"');
  const actionForm = (action, extra = '') => `<form method="post" action="${path}">${base(action)}${extra}<button>${actions[action]}</button></form>`;
  const approval = workshop.approved_at ? '' : actionForm('approve', reason);
  const suspension = workshop.approved_at || config.stripeKey || workshop.suspended_at
    ? actionForm(workshop.suspended_at ? 'unsuspend' : 'suspend', reason) : '';
  const manual = config.manual && workshop.approved_at && !workshop.suspended_at ? `<details><summary>Record a bank transfer</summary>
    <p>Record payment after it clears. Access starts and ends at midnight UTC on the dates entered.</p>
    ${actionForm('record-transfer', `<div class="operator-fields">
      ${field('reference', 'Settlement reference', 'required minlength="3" maxlength="120"')}
      ${field('amount', 'Amount received', 'required inputmode="decimal" placeholder="29.00" maxlength="17"')}
      ${field('currency', 'Currency code', 'required minlength="3" maxlength="3" placeholder="AUD"')}
      ${field('from', 'Access starts', 'required type="date"')}
      ${field('to', 'Access ends (exclusive)', 'required type="date"')}
    </div>`)}</details>` : '';
  const stripeId = workshop.stripe_customer;
  const stripeURL = /^cus_[a-zA-Z0-9]+$/.test(stripeId || '') && config.stripeKey
    ? `https://dashboard.stripe.com/${/^(sk|rk)_test_/.test(config.stripeKey) ? 'test/' : ''}customers/${stripeId}` : '';
  return page(workshop.name, `${operatorNav(operator)}<p class="account">${e(workshop.email)}</p>
    <p class="state">${e(access.label)}${access.until ? ' · Ends ' + date(access.until) : ''}</p>
    ${notice ? '<p class="state" role="status">' + e(notice) + '</p>' : ''}${errorMessage(error)}
    ${approval || suspension ? '<section class="operator-section"><h2>Workshop access</h2>' + approval + suspension + '</section>' : ''}
    <section class="operator-section"><h2>Subscriptions and payments</h2>
    ${stripeURL ? `<p><a href="${stripeURL}" target="_blank" rel="noopener noreferrer">Manage payments and cancellations in Stripe</a></p>` : ''}
    ${subscriptions.length ? '<ul>' + subscriptions.map(s => `<li><code>${e(s.provider_id)}</code> · ${e(s.status.replaceAll('_', ' '))}</li>`).join('') + '</ul>' : '<p>No Stripe subscriptions recorded.</p>'}
    ${manual}${periods.length ? `<div class="operator-table"><table><thead><tr><th>Payment</th><th>Amount</th><th>Access starts</th><th>Access ends</th><th>Status</th></tr></thead>
      <tbody>${periods.map(p => `<tr><td>${p.source === 'stripe' ? 'Stripe' : 'Bank transfer'}<br><code>${e(p.reference)}</code></td>
        <td>${e(money(p.amount_minor, p.currency))}</td><td>${date(p.starts_at)}</td><td>${date(p.ends_at)}</td>
        <td>${p.revoked_at ? 'Reversed' : p.source === 'manual' && config.manual ? `<details><summary>Reverse transfer</summary>
          ${actionForm('revoke-transfer', hidden('reference', p.reference) + reason)}</details>` : 'Recorded'}</td></tr>`).join('')}</tbody></table></div>` : '<p>No payments recorded.</p>'}
    </section>
    <section class="operator-section"><h2>Recent activity</h2>
      ${audit.length ? `<ul class="operator-audit">${audit.map(a => `<li><strong>${e(actions[a.action] || a.action)}</strong> · ${e(a.details.operator || '')} · ${date(a.created_at)}
        ${a.details.reason ? '<br>' + e(a.details.reason) : ''}</li>`).join('')}</ul>` : '<p>No operator actions recorded.</p>'}
    </section>`, { wide: true });
}
