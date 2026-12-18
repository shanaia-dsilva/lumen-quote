import { configuration } from '../src/config.mjs';
import { database } from '../src/db.mjs';
import { normalizeEmail } from '../src/accounts.mjs';
import { issueOperatorSetup } from '../src/operator-auth.mjs';
import { manageWorkshop } from '../src/workshop-admin.mjs';

const config = configuration();
const [command, email, ...args] = process.argv.slice(2);
const provision = command === 'invite-operator' || command === 'reset-operator';
const db = database(provision
  ? process.env.MIGRATION_DATABASE_URL || config.database
  : config.operatorDatabase || config.database);
const commands = ['invite-operator', 'reset-operator', 'list', 'approve', 'suspend', 'unsuspend',
  'record-transfer', 'revoke-transfer', 'billing-queue'];

try {
  if (!commands.includes(command)) throw new Error('Commands: ' + commands.join(', '));
  if (provision) {
    if (!config.operatorPortal) throw new Error('Enable the admin portal with OPERATOR_DATABASE_URL before provisioning an operator.');
    const token = await issueOperatorSetup(db, email, command === 'reset-operator');
    console.log('Open this one-time admin setup link within 30 minutes:');
    console.log(config.origin + '/admin/setup?token=' + token);
  } else if (command === 'list') {
    console.table((await db.pool.query(`SELECT email,verified_at,w.id,w.name,w.approved_at,w.suspended_at
      FROM workshops w JOIN accounts a ON a.id=w.owner_id ORDER BY w.created_at DESC LIMIT 100`)).rows);
  } else if (command === 'billing-queue') {
    console.table((await db.pool.query(`SELECT event_id,event_type,received_at,attempts,next_attempt_at,last_error
      FROM billing_events WHERE processed_at IS NULL ORDER BY received_at LIMIT 100`)).rows);
  } else {
    const actor = process.env.OPERATOR_NAME?.trim();
    if (!actor || actor.length > 120) throw new Error('Set OPERATOR_NAME to your individual operator identity.');
    const [reference, amount, currency, from, to] = args;
    const reason = (command === 'revoke-transfer' ? args.slice(1) : args).join(' ');
    const id = await db.transaction(client => manageWorkshop(client, { email: normalizeEmail(email) },
      command, { reference, amount, currency, from, to, reason }, { email: actor }, config));
    console.log(command, id);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally { await db.pool.end(); }
