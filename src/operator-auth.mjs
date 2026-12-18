import { randomUUID } from 'node:crypto';
import { digest, hashPassword, token, verifyPassword } from './security.mjs';
import { normalizeEmail } from './accounts.mjs';
import { Problem } from './workspace.mjs';

const dummy = await hashPassword(token());
const emailPattern = /^[^\s@]{1,64}@[^\s@]{1,180}\.[^\s@]{2,20}$/;
const validToken = value => typeof value === 'string' && /^[\w-]{43}$/.test(value);

export async function issueOperatorSetup(db, address, reset = false) {
  const email = normalizeEmail(address);
  if (!emailPattern.test(email)) throw new Error('Enter a valid operator email.');
  const value = token();
  await db.transaction(async client => {
    if (!reset) await client.query('INSERT INTO operators(id,email) VALUES($1,$2) ON CONFLICT(email) DO NOTHING', [randomUUID(), email]);
    const { rows: [operator] } = await client.query('SELECT * FROM operators WHERE email=$1 FOR UPDATE', [email]);
    if (!operator) throw new Error('Operator not found.');
    if (operator.password_hash && !reset) throw new Error('That operator already has a password.');
    if (reset) {
      await client.query('UPDATE operators SET password_hash=NULL WHERE id=$1', [operator.id]);
      await client.query('DELETE FROM operator_sessions WHERE operator_id=$1', [operator.id]);
    }
    await client.query(`INSERT INTO operator_setup_tokens VALUES($1,$2,now()+interval '30 minutes')
      ON CONFLICT (operator_id) DO UPDATE SET digest=$2,expires_at=excluded.expires_at`, [operator.id, digest(value)]);
  });
  return value;
}

export function operatorAuth(config, db) {
  const name = config.secure ? '__Secure-lumen_operator' : 'lumen_operator';
  const cookie = (value, age) => `${name}=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${config.secure ? '; Secure' : ''}`;
  async function start(client, id) {
    const value = token();
    await client.query("INSERT INTO operator_sessions VALUES($1,$2,$3,now()+interval '4 hours')", [digest(value), id, token()]);
    return cookie(value, 14400);
  }
  function setupRecord(client, value, lock = false) {
    return client.query(`SELECT o.id,o.email FROM operators o JOIN operator_setup_tokens t ON t.operator_id=o.id
      WHERE t.digest=$1 AND t.expires_at>now()${lock ? ' FOR UPDATE OF o' : ''}`, [digest(value)]);
  }
  async function setupEmail(value) {
    if (!validToken(value)) return null;
    return (await setupRecord(db.pool, value)).rows[0]?.email || null;
  }
  async function activate(value, password) {
    if (!validToken(value)) throw new Problem(410, 'This setup link has expired or was used.');
    if (typeof password !== 'string' || password.length < 14 || password.length > 128) {
      throw new Problem(422, 'Choose a password with 14 to 128 characters.');
    }
    const hash = await hashPassword(password);
    return db.transaction(async client => {
      const { rows: [operator] } = await setupRecord(client, value, true);
      if (!operator) throw new Problem(410, 'This setup link has expired or was used.');
      const used = await client.query(`DELETE FROM operator_setup_tokens WHERE operator_id=$1 AND digest=$2
        AND expires_at>now()`, [operator.id, digest(value)]);
      if (!used.rowCount) throw new Problem(410, 'This setup link has expired or was used.');
      await client.query('UPDATE operators SET password_hash=$2 WHERE id=$1', [operator.id, hash]);
      await client.query('DELETE FROM operator_sessions WHERE operator_id=$1', [operator.id]);
      return start(client, operator.id);
    });
  }
  async function login(form) {
    const email = normalizeEmail(form.email);
    const { password } = form;
    if (!emailPattern.test(email) || typeof password !== 'string' || password.length < 14 || password.length > 128) {
      throw new Problem(401, 'Check your operator email and password.');
    }
    const { rows: [operator] } = await db.pool.query('SELECT id,password_hash FROM operators WHERE email=$1', [email]);
    if (!(await verifyPassword(password, operator?.password_hash || dummy)) || !operator?.password_hash) {
      throw new Problem(401, 'Check your operator email and password.');
    }
    return db.transaction(async client => {
      const { rows: [current] } = await client.query('SELECT password_hash FROM operators WHERE id=$1 FOR SHARE', [operator.id]);
      if (current?.password_hash !== operator.password_hash) throw new Problem(401, 'Check your operator email and password.');
      return start(client, operator.id);
    });
  }
  async function session(request) {
    const value = String(request.headers.cookie || '').split(';').map(part => part.trim())
      .find(part => part.startsWith(name + '='))?.slice(name.length + 1);
    if (!validToken(value)) return null;
    return (await db.pool.query(`SELECT o.id,o.email,s.csrf,s.digest FROM operator_sessions s
      JOIN operators o ON o.id=s.operator_id WHERE s.digest=$1 AND s.expires_at>now()`, [digest(value)])).rows[0] || null;
  }
  return { activate, login, session, setupEmail, clear: () => cookie('', 0) };
}
