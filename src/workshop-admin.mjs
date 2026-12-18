import { Problem } from './workspace.mjs';

const workflow = {
  approve: 'approved_at=COALESCE(approved_at,now())',
  suspend: 'suspended_at=now()',
  unsuspend: 'suspended_at=NULL'
};
const validDate = value => /^\d{4}-\d\d-\d\d$/.test(value || '') &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export async function manageWorkshop(client, { id, email }, action, form, actor, { manual }) {
  const workshop = (await client.query(`SELECT w.* FROM workshops w JOIN accounts a ON a.id=w.owner_id
    WHERE a.verified_at IS NOT NULL AND ${id ? 'w.id' : 'a.email'}=$1 FOR UPDATE OF w`, [id || email])).rows[0];
  if (!workshop) throw new Problem(404, 'Verified workshop not found.');

  const details = { operator: actor.email };
  const reason = String(form.reason || '').trim();
  if (Object.hasOwn(workflow, action)) {
    if (!reason || reason.length > 250) throw new Problem(422, 'Enter a reason of up to 250 characters.');
    await client.query('UPDATE workshops SET ' + workflow[action] + ' WHERE id=$1', [workshop.id]);
    details.reason = reason;
  } else {
    if (!['record-transfer', 'revoke-transfer'].includes(action)) throw new Problem(404, 'This action does not exist.');
    if (!manual) throw new Problem(403, 'Manual payments are disabled.');
    const { reference, amount, currency, from, to } = form;
    if (!/^[\w.-]{3,120}$/.test(reference || '')) throw new Problem(422, 'Enter a valid bank settlement reference.');
    details.reference = reference;
    if (action === 'record-transfer') {
      if (!workshop.approved_at || workshop.suspended_at) throw new Problem(422, 'The workshop must be approved and active.');
      if (!/^[1-9]\d{0,11}$/.test(amount || '') || !/^[A-Z]{3}$/.test(currency || '') ||
          !validDate(from) || !validDate(to) || from >= to) throw new Problem(422, 'Enter the amount, currency and a valid access period.');
      const payment = await client.query(`INSERT INTO billing_periods(source,reference,workshop_id,starts_at,ends_at,amount_minor,currency)
        VALUES ('manual',$1,$2,$3,$4,$5,$6) ON CONFLICT (source,reference) DO NOTHING`,
      [reference, workshop.id, from + 'T00:00:00Z', to + 'T00:00:00Z', amount, currency]);
      if (!payment.rowCount) throw new Problem(409, 'That settlement reference is already recorded.');
      Object.assign(details, { amount, currency, from, to });
    } else {
      if (!reason || reason.length > 250) throw new Problem(422, 'Enter a reversal reason of up to 250 characters.');
      const reversed = await client.query(`UPDATE billing_periods SET revoked_at=now() WHERE source='manual'
        AND reference=$1 AND workshop_id=$2 AND revoked_at IS NULL`, [reference, workshop.id]);
      if (!reversed.rowCount) throw new Problem(404, 'Active transfer not found for this workshop.');
      details.reason = reason;
    }
  }
  await client.query('INSERT INTO audit_log(workshop_id,operator_id,action,details) VALUES($1,$2,$3,$4)',
    [workshop.id, actor.id || null, action, details]);
  return workshop.id;
}

export function amountInMinorUnits(value, currency) {
  const match = /^(\d{1,12})(?:\.(\d{1,4}))?$/.exec(value || '');
  if (!match || !Intl.supportedValuesOf('currency').includes(currency)) throw new Problem(422, 'Enter a valid amount and currency code.');
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
  if ((match[2] || '').length > digits) throw new Problem(422, 'Use the correct number of decimal places for that currency.');
  return (BigInt(match[1]) * (10n ** BigInt(digits)) + BigInt((match[2] || '').padEnd(digits, '0') || '0')).toString();
}
