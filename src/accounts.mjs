import { randomUUID } from 'node:crypto';
import { digest, hashPassword, token, verifyPassword } from './security.mjs';
import { Problem } from './workspace.mjs';
const dummyHash = await hashPassword(token());
const emailPattern = /^[^\s@]{1,64}@[^\s@]{1,180}\.[^\s@]{2,20}$/;
const validPassword = value => typeof value === 'string' && value.length >= 12 && value.length <= 128;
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
    if (!config.resendKey && !config.production) {
      console.log('Development email', subject, link);
      return;
    }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: 'Bearer ' + config.resendKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: config.emailFrom, to, subject, text: subject + '\n\n' + link }),
      signal: AbortSignal.timeout(7000)
    });
    if (!response.ok) throw new Problem(503, 'Email could not be sent. Try again shortly.');
  }

  async function issue(email, purpose) {
    const value = token();
    const result = await db.pool.query(`INSERT INTO account_tokens(digest,account_id,purpose,expires_at)
      SELECT $1,id,$2,now()+interval '30 minutes' FROM accounts WHERE email=$3
      AND (($2='verify' AND verified_at IS NULL) OR ($2='reset' AND verified_at IS NOT NULL))`,
    [digest(value), purpose, email]);
    if (!result.rowCount) return;
    await mail(email, purpose === 'verify' ? 'Verify your Lumen Quote email' : 'Reset your Lumen Quote password',
      config.origin + '/' + purpose + '?token=' + value);
  }

  async function register(form) {
    const email = normalizeEmail(form.email);
    const name = String(form.workshop || '').trim();
    if (!emailPattern.test(email) || !validPassword(form.password) || !name || name.length > 120 || form.terms !== 'yes') {
      throw new Problem(422, 'Enter a valid email, workshop name, password of 12–128 characters, and accept the terms.');
    }
    await db.transaction(async client => {
      const id = randomUUID();
      const result = await client.query('INSERT INTO accounts(id,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING',
        [id, email, await hashPassword(form.password)]);
      if (!result.rowCount) return;
      const workshop = randomUUID();
      await client.query('INSERT INTO workshops(id,owner_id,name,approved_at) VALUES($1,$2,$3,CASE WHEN $4 THEN NULL ELSE now() END)',
        [workshop, id, name, config.requireApproval]);
      await client.query('INSERT INTO terms_acceptances(account_id,version) VALUES($1,$2)', [id, config.tosVersion]);
    });
    await issue(email, 'verify');
  }

  async function consume(form, purpose) {
    if (!/^[\w-]{43}$/.test(form.token || '') || !validPassword(form.password)) {
      throw new Problem(422, 'The link or password is invalid.');
    }
    return db.transaction(async client => {
      const deleted = await client.query(`DELETE FROM account_tokens WHERE digest=$1 AND purpose=$2
        AND expires_at>now() RETURNING account_id`, [digest(form.token), purpose]);
      const id = deleted.rows[0]?.account_id;
      if (!id) throw new Problem(422, 'This link expired or was used. Request a fresh link.');
      if (purpose === 'verify') {
        const row = (await client.query('SELECT password_hash FROM accounts WHERE id=$1', [id])).rows[0];
        if (!await verifyPassword(form.password, row.password_hash)) throw new Problem(422, 'Enter the password you set when you signed up.');
        await client.query('UPDATE accounts SET verified_at=COALESCE(verified_at,now()) WHERE id=$1', [id]);
      } else {
        await client.query('UPDATE accounts SET password_hash=$2 WHERE id=$1', [id, await hashPassword(form.password)]);
        await client.query('DELETE FROM sessions WHERE account_id=$1', [id]);
      }
      await client.query('DELETE FROM account_tokens WHERE account_id=$1 AND purpose=$2', [id, purpose]);
      if (purpose === 'verify') return startSession(client, id);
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
  return { register, issue, consume, login, session, clear: () => cookie('', 0) };
}
