import { randomUUID } from 'node:crypto';
import { digest, escape, hashPassword, token, verifyPassword } from './security.mjs';
import { Problem } from './workspace.mjs';
const dummyHash = await hashPassword(token());
const emailPattern = /^[^\s@]{1,64}@[^\s@]{1,180}\.[^\s@]{2,20}$/;
const validPassword = value => typeof value === 'string' && value.length >= 12 && value.length <= 128;
const validToken = value => typeof value === 'string' && /^[\w-]{43}$/.test(value);
export const normalizeEmail = value => String(value || '').trim().toLowerCase();

export function accounts(config, db) {
  const cookieName = config.secure ? '__Host-lumen_session' : 'lumen_session';
  const cookie = (value, age) => `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${config.secure ? '; Secure' : ''}`;
  async function startSession(client, accountID) {
    const session = token();
    await client.query("INSERT INTO sessions VALUES($1,$2,$3,now()+interval '7 days')", [digest(session), accountID, token()]);
    return cookie(session, 604800);
  }

  async function mail(to, subject, link) {
    const text = `${subject}\n\n${link}\n\nThis link can be used once and expires in 30 minutes.`;
    const html = `<p>${subject}</p><p><a href="${escape(link)}">${subject}</a></p><p>This link can be used once and expires in 30 minutes.</p>`;
    let url, headers = { 'Content-Type': 'application/json' }, payload;
    if (config.resendKey) {
      url = 'https://api.resend.com/emails';
      headers.Authorization = 'Bearer ' + config.resendKey;
      payload = { from: config.emailFrom, to: [to], subject, text, html };
    } else if (config.localInbox) {
      url = config.localInbox + '/api/v1/send';
      payload = { From: { Name: 'Ida Lume', Email: 'accounts@lumen.test' }, To: [{ Email: to }],
        Subject: subject, Text: text, HTML: html };
    } else {
      throw new Problem(503, 'Email is unavailable right now. Please try again later.');
    }
    try {
      const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload),
        signal: AbortSignal.timeout(7000), redirect: 'error' });
      if (!response.ok) throw new Error('Mail provider returned HTTP ' + response.status);
    } catch (error) {
      console.error('Account email delivery failed:', error.message);
      throw new Problem(503, config.localInbox ? 'Start the local email inbox, then request a fresh link.' : 'Email could not be sent. Try again shortly.');
    }
  }

  async function issue(email, purpose) {
    if (!emailPattern.test(email)) throw new Problem(422, 'Enter a valid email address.');
    const value = token();
    const result = await db.pool.query(`INSERT INTO account_tokens(digest,account_id,purpose,expires_at)
      SELECT $1,id,$2,now()+interval '30 minutes' FROM accounts WHERE email=$3
      AND (($2='verify' AND verified_at IS NULL) OR ($2='reset' AND verified_at IS NOT NULL))`,
    [digest(value), purpose, email]);
    if (!result.rowCount) return;
    try {
      await mail(email, purpose === 'verify' ? 'Finish setting up your Ida Lume workshop' : 'Reset your Ida Lume password',
        config.origin + '/' + purpose + '?token=' + value);
    } catch (error) {
      await db.pool.query('DELETE FROM account_tokens WHERE digest=$1', [digest(value)]);
      throw error;
    }
  }

  async function register(form) {
    const email = normalizeEmail(form.email);
    if (!emailPattern.test(email)) throw new Problem(422, 'Enter a valid email address.');
    // Pending accounts cannot log in. The address owner chooses a password
    // only after presenting a valid, single-use email token.
    await db.pool.query('INSERT INTO accounts(id,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING',
      [randomUUID(), email, dummyHash]);
    await issue(email, 'verify');
    return email;
  }

  function findLink(client, value, purpose, lock = false) {
    return client.query(`SELECT a.id,a.email FROM account_tokens t JOIN accounts a ON a.id=t.account_id
      WHERE t.digest=$1 AND t.purpose=$2 AND t.expires_at>now()
      AND (($2='verify' AND a.verified_at IS NULL) OR ($2='reset' AND a.verified_at IS NOT NULL))${lock ? ' FOR UPDATE OF a' : ''}`,
    [digest(value), purpose]);
  }

  async function linkRecipient(value, purpose) {
    if (!validToken(value)) return null;
    return (await findLink(db.pool, value, purpose)).rows[0]?.email || null;
  }

  async function consume(form, purpose) {
    const verifying = purpose === 'verify';
    const workshop = String(form.workshop || '').trim();
    if (!validToken(form.token)) throw new Problem(410, 'This link expired or was used. Request a fresh link.');
    if (!validPassword(form.password)) throw new Problem(422, 'Choose a password between 12 and 128 characters.');
    if (verifying && (!workshop || workshop.length > 120 || form.terms !== 'yes')) {
      throw new Problem(422, 'Enter your workshop name and accept the terms to continue.');
    }
    return db.transaction(async client => {
      const { rows: [account] } = await findLink(client, form.token, purpose, true);
      if (!account) throw new Problem(410, 'This link expired or was used. Request a fresh link.');
      const id = account.id;
      const consumed = await client.query('DELETE FROM account_tokens WHERE digest=$1 AND expires_at>now()', [digest(form.token)]);
      if (!consumed.rowCount) throw new Problem(410, 'This link expired or was used. Request a fresh link.');
      const passwordHash = await hashPassword(form.password);
      if (verifying) {
        await client.query('UPDATE accounts SET password_hash=$2,verified_at=now() WHERE id=$1', [id, passwordHash]);
        await client.query(`INSERT INTO workshops(id,owner_id,name,approved_at)
          VALUES($1,$2,$3,CASE WHEN $4 THEN NULL ELSE now() END)
          ON CONFLICT(owner_id) DO UPDATE SET name=excluded.name`, [randomUUID(), id, workshop, Boolean(config.stripeKey) || config.requireApproval]);
        await client.query('INSERT INTO terms_acceptances(account_id,version) VALUES($1,$2) ON CONFLICT DO NOTHING',
          [id, config.tosVersion]);
      } else {
        await client.query('UPDATE accounts SET password_hash=$2 WHERE id=$1', [id, passwordHash]);
        await client.query('DELETE FROM sessions WHERE account_id=$1', [id]);
      }
      await client.query('DELETE FROM account_tokens WHERE account_id=$1 AND purpose=$2', [id, purpose]);
      if (verifying) return startSession(client, id);
    });
  }

  async function login(form) {
    const email = normalizeEmail(form.email);
    if (!emailPattern.test(email) || !validPassword(form.password)) throw new Problem(401, 'Check your email and password.');
    const row = (await db.pool.query('SELECT id,password_hash,verified_at FROM accounts WHERE email=$1', [email])).rows[0];
    if (!await verifyPassword(form.password, row?.password_hash || dummyHash) || !row) {
      throw new Problem(401, 'Check your email and password.');
    }
    if (!row.verified_at) throw new Problem(401, 'This email still needs verification. Use the verification link for this email address.');
    return startSession(db.pool, row.id);
  }

  async function session(request) {
    const value = String(request.headers.cookie || '').split(';').map(part => part.trim())
      .find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    if (!/^[\w-]{43}$/.test(value || '')) return null;
    return (await db.pool.query(`SELECT s.digest,s.csrf,a.id AS account_id,a.email,w.*,
      EXISTS(SELECT 1 FROM terms_acceptances WHERE account_id=a.id AND version=$2) AS current_terms
      FROM sessions s JOIN accounts a ON a.id=s.account_id JOIN workshops w ON w.owner_id=a.id
      WHERE s.digest=$1 AND s.expires_at>now()`, [digest(value), config.tosVersion])).rows[0] || null;
  }
  return { register, issue, linkRecipient, consume, login, session, clear: () => cookie('', 0) };
}
