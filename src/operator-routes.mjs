import { accessFor } from './billing.mjs';
import { operatorAuth } from './operator-auth.mjs';
import * as views from './operator-pages.mjs';
import { page } from './pages.mjs';
import { Problem } from './workspace.mjs';
import { amountInMinorUnits, manageWorkshop } from './workshop-admin.mjs';

const pageSize = 40;
const actionNotices = new Map([
  ['approve', 'Workshop approved. The owner can now use available payment options.'],
  ['suspend', 'Workshop access suspended. Billing continues according to the provider settings.'],
  ['unsuspend', 'Suspension lifted. Access follows the workshop’s current billing status.'],
  ['record-transfer', 'Transfer recorded.'],
  ['revoke-transfer', 'Transfer reversed.']
]);

export function operatorRoutes(config, db, { send, redirect, fields, csrf, checkAccountRate }) {
  const auth = operatorAuth(config, db);
  const approval = `FROM workshops w JOIN accounts a ON a.id=w.owner_id AND a.verified_at IS NOT NULL`;

  async function detail(response, operator, id, notice = '', error = '', status = 200) {
    const { rows: [workshop] } = await db.pool.query(`SELECT w.*,a.email,b.stripe_customer ${approval}
      LEFT JOIN billing_customers b ON b.workshop_id=w.id WHERE w.id=$1`, [id]);
    if (!workshop) throw new Problem(404, 'Verified workshop not found.');
    const [access, subscriptions, periods, audit] = await Promise.all([
      accessFor(db.pool, workshop, config),
      db.pool.query('SELECT provider_id,status FROM subscriptions WHERE workshop_id=$1 ORDER BY updated_at DESC LIMIT 50', [id]),
      db.pool.query('SELECT * FROM billing_periods WHERE workshop_id=$1 ORDER BY ends_at DESC LIMIT 50', [id]),
      db.pool.query('SELECT action,details,created_at FROM audit_log WHERE workshop_id=$1 ORDER BY id DESC LIMIT 20', [id])
    ]);
    return send(response, status, views.workshopPage(config, operator, workshop, access,
      subscriptions.rows, periods.rows, audit.rows, notice, error));
  }

  async function loadSetup(response, token, status = 200, error = '') {
    const email = await auth.setupEmail(token);
    return email ? send(response, status, views.setupPage(email, token, error)) :
      send(response, 410, page('Setup link expired', '<p>Get a fresh link from an authorized operator.</p><a href="/admin/login">Admin sign-in</a>'));
  }

  return async function route(request, response, url) {
    const path = url.pathname, method = request.method;
    if (path === '/admin/setup') {
      if (method === 'GET') return loadSetup(response, url.searchParams.get('token'));
      if (method === 'POST') {
        const form = await fields(request);
        try {
          checkAccountRate(request, {}, 'operator');
          response.setHeader('Set-Cookie', await auth.activate(form.token, form.password));
          return redirect(response, '/admin');
        } catch (error) {
          if (!(error instanceof Problem)) throw error;
          return loadSetup(response, form.token, error.status, error.message);
        }
      }
    }
    if (path === '/admin/login') {
      if (method === 'GET') return (await auth.session(request)) ? redirect(response, '/admin') : send(response, 200, views.loginPage());
      if (method === 'POST') {
        const form = await fields(request);
        try {
          checkAccountRate(request, form, 'operator');
          response.setHeader('Set-Cookie', await auth.login(form));
          return redirect(response, '/admin');
        } catch (error) {
          if (!(error instanceof Problem)) throw error;
          return send(response, error.status, views.loginPage(error.message, form.email));
        }
      }
    }
    const operator = await auth.session(request);
    if (!operator) return redirect(response, '/admin/login');
    if (method === 'POST' && path === '/admin/logout') {
      csrf(operator, (await fields(request)).csrf);
      await db.pool.query('DELETE FROM operator_sessions WHERE digest=$1', [operator.digest]);
      response.setHeader('Set-Cookie', auth.clear());
      return redirect(response, '/admin/login');
    }
    if (method === 'GET' && path === '/admin') {
      const search = (url.searchParams.get('q') || '').trim().slice(0, 120);
      const current = Math.min(500, Math.max(1, parseInt(url.searchParams.get('page'), 10) || 1));
      const { rows } = await db.pool.query(`SELECT w.id,w.name,w.approved_at,w.suspended_at,a.email,
        (SELECT max(ends_at) FROM billing_periods p WHERE p.workshop_id=w.id AND p.revoked_at IS NULL AND p.starts_at<=now()) AS paid_until
        ${approval} WHERE (w.name ILIKE '%' || $1 || '%' OR a.email ILIKE '%' || $1 || '%')
        ORDER BY (w.approved_at IS NOT NULL),w.created_at DESC,w.id LIMIT $2 OFFSET $3`, [search, pageSize+1, (current-1)*pageSize]);
      return send(response, 200, views.dashboard(config, operator, rows.slice(0,pageSize), search, current, rows.length > pageSize));
    }
    const match = /^\/admin\/workshops\/([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/.exec(path);
    if (match && method === 'GET') return detail(response, operator, match[1], actionNotices.get(url.searchParams.get('updated')));
    if (match && method === 'POST') {
      const form = await fields(request);
      csrf(operator, form.csrf);
      try {
        if (form.action === 'record-transfer' && config.manual) {
          form.currency = String(form.currency || '').trim().toUpperCase();
          form.amount = amountInMinorUnits(String(form.amount || '').trim(), form.currency);
        }
        await db.transaction(client => manageWorkshop(client, { id: match[1] }, form.action, form, operator, config));
        return redirect(response, path + '?updated=' + encodeURIComponent(form.action));
      } catch (error) {
        if (!(error instanceof Problem) || error.status === 404) throw error;
        return detail(response, operator, match[1], '', error.message, error.status);
      }
    }
    throw new Problem(404, 'This admin page does not exist.');
  };
}
