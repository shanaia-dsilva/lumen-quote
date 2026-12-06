import { configuration } from '../src/config.mjs';
import { database } from '../src/db.mjs';
import { normalizeEmail } from '../src/accounts.mjs';

const config = configuration();
const db = database(process.env.OPERATOR_DATABASE_URL || config.database);
const [command, email, ...args] = process.argv.slice(2);
const commands = ['list', 'approve', 'suspend', 'unsuspend', 'record-transfer', 'revoke-transfer', 'billing-queue'];
const validDate = value => /^\d{4}-\d\d-\d\d$/.test(value || '') &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
try {
  if (!commands.includes(command)) throw new Error('Commands: ' + commands.join(', '));
  if (command === 'list') {
    console.table((await db.pool.query(`SELECT email,verified_at,w.id,w.name,w.approved_at,w.suspended_at
      FROM workshops w JOIN accounts a ON a.id=w.owner_id ORDER BY w.created_at DESC LIMIT 100`)).rows);
  } else if (command === 'billing-queue') {
    console.table((await db.pool.query(`SELECT event_id,event_type,received_at,attempts,next_attempt_at,last_error
      FROM billing_events WHERE processed_at IS NULL ORDER BY received_at LIMIT 100`)).rows);
  } else {
    const actor = process.env.OPERATOR_NAME?.trim();
    if (!actor || actor.length > 120) throw new Error('Set OPERATOR_NAME to your individual operator identity.');
    await db.transaction(async client => {
      const workshop = (await client.query(`SELECT w.* FROM workshops w JOIN accounts a ON a.id=w.owner_id
        WHERE a.email=$1 AND a.verified_at IS NOT NULL FOR UPDATE OF w`, [normalizeEmail(email)])).rows[0];
      if (!workshop) throw new Error('Verified workshop not found.');
      let details = { operator: actor };
      if (['approve', 'suspend', 'unsuspend'].includes(command)) {
        const reason = args.join(' ').trim();
        if (!reason || reason.length > 250) throw new Error('Add an operator reason, up to 250 characters.');
        const action = { approve: 'approved_at=COALESCE(approved_at,now())', suspend: 'suspended_at=now()', unsuspend: 'suspended_at=NULL' }[command];
        await client.query('UPDATE workshops SET ' + action + ' WHERE id=$1', [workshop.id]);
        details.reason = reason;
      } else {
        if (!config.manual) throw new Error('Enable MANUAL_PAYMENTS before recording or reversing a transfer.');
        const [reference, amount, currency, from, to] = args;
        if (!/^[\w.-]{3,120}$/.test(reference || '')) throw new Error('Give a unique bank settlement reference.');
        details.reference = reference;
        if (command === 'record-transfer') {
          if (!workshop.approved_at || workshop.suspended_at) throw new Error('Approve the workshop first.');
          if (!/^[1-9]\d{0,11}$/.test(amount || '') || !/^[A-Z]{3}$/.test(currency || '') ||
              !validDate(from) || !validDate(to) || from >= to) throw new Error('Use REFERENCE AMOUNT_MINOR CURRENCY START_DATE END_DATE.');
          await client.query(`INSERT INTO billing_periods(source,reference,workshop_id,starts_at,ends_at,amount_minor,currency)
            VALUES ('manual',$1,$2,$3,$4,$5,$6)`, [reference, workshop.id, from + 'T00:00:00Z', to + 'T00:00:00Z', amount, currency]);
          Object.assign(details, { amount, currency, from, to });
        } else {
          const reason = args.slice(1).join(' ').trim();
          if (!reason || reason.length > 250) throw new Error('Add the reversal reason after the transfer reference.');
          const result = await client.query(`UPDATE billing_periods SET revoked_at=now() WHERE source='manual'
            AND reference=$1 AND workshop_id=$2 AND revoked_at IS NULL`, [reference, workshop.id]);
          if (!result.rowCount) throw new Error('Active transfer not found for this workshop.');
          details.reason = reason;
        }
      }
      await client.query('INSERT INTO audit_log(workshop_id,action,details) VALUES($1,$2,$3)', [workshop.id, command, details]);
      console.log(command, workshop.id);
    });
  }
} catch (error) {
  console.error(error.code === '23505' ? 'That settlement reference is already recorded.' : error.message);
  process.exitCode = 1;
} finally { await db.pool.end(); }
