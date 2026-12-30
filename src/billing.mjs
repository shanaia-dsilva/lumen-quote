import { randomUUID } from 'node:crypto';
import { Problem } from './workspace.mjs';

const idOf = value => typeof value === 'string' ? value : value?.id;
const subscriptionOf = invoice => idOf(invoice.parent?.subscription_details?.subscription || invoice.subscription);
const priceOf = line => idOf(line.pricing?.price_details?.price || line.price);
export const activeStatuses = ['active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete'];
const cancelableStatuses = new Set(['active', 'trialing', 'past_due', 'unpaid']);
export const trialDays = 7;
export const checkoutReturnPath = '/portal?checkout=complete';
export const subscriptionPath = '/portal#subscription';
const date = unix => new Date(unix * 1000);
const week = 7 * 24 * 60 * 60 * 1000;

export async function accessFor(client, workshop, config) {
  if (workshop.suspended_at) return { read: false, write: false, download: false, label: 'Suspended. Contact support.' };
  if (!workshop.approved_at && !config.stripeKey) {
    return { read: false, write: false, download: false, label: 'Awaiting workshop approval' };
  }
  const result = await client.query(
    `SELECT ends_at FROM billing_periods
     WHERE workshop_id=$1 AND starts_at<=now() AND revoked_at IS NULL ORDER BY ends_at DESC LIMIT 1`, [workshop.id]);
  const end = result.rows[0]?.ends_at;
  if (workshop.approved_at && end && +end > Date.now()) {
    return { read: true, write: true, download: true, label: 'Active', until: end };
  }
  if (config.stripeKey) {
    const trial = (await client.query(`SELECT trial_ends_at FROM subscriptions
      WHERE workshop_id=$1 AND status='trialing' AND trial_ends_at>now()
      ORDER BY trial_ends_at LIMIT 1`, [workshop.id])).rows[0];
    if (trial) return { read: true, write: true, download: true, label: 'Free trial', until: trial.trial_ends_at };
  }
  const renewal = await client.query(
    "SELECT 1 FROM subscriptions WHERE workshop_id=$1 AND status='past_due' LIMIT 1", [workshop.id]);
  if (workshop.approved_at && end && renewal.rowCount && +end + week > Date.now()) {
    return { read: true, write: true, download: true, label: 'Renewal grace period', until: new Date(+end + week) };
  }
  if (workshop.revision !== '0' || end) {
    return { read: true, write: false, download: false, label: 'Read and export only', until: end };
  }
  return { read: false, write: false, download: false, label: 'Awaiting first payment' };
}

export function billing(config, db, stripeTransport = fetch) {
  async function stripe(path, values, idempotency) {
    const headers = { Authorization: 'Bearer ' + config.stripeKey, 'Stripe-Version': '2025-03-31.basil' };
    if (idempotency) headers['Idempotency-Key'] = idempotency;
    const response = await stripeTransport('https://api.stripe.com/v1/' + path, {
      headers, method: values ? 'POST' : 'GET',
      body: values ? new URLSearchParams(values) : undefined, signal: AbortSignal.timeout(6500)
    });
    if (!response.ok) throw new Error('Stripe returned HTTP ' + response.status);
    return response.json();
  }

  async function checkout(workshop, email) {
    if (!config.stripeKey || workshop.suspended_at) throw new Problem(403, 'Checkout is unavailable.');
    await db.pool.query(`INSERT INTO billing_customers(workshop_id,checkout_intent,checkout_started_at) VALUES ($1,$2,now())
      ON CONFLICT(workshop_id) DO UPDATE SET checkout_intent=$2,checkout_started_at=now()
      WHERE billing_customers.checkout_intent IS NULL OR billing_customers.checkout_started_at < now()-interval '23 hours'`,
    [workshop.id, randomUUID()]);
    return db.transaction(async client => {
      const row = (await client.query('SELECT * FROM billing_customers WHERE workshop_id=$1 FOR UPDATE', [workshop.id])).rows[0];
      if (!row.stripe_customer) {
        const customer = await stripe('customers', { email, 'metadata[workshop_id]': workshop.id }, 'customer-' + workshop.id);
        row.stripe_customer = customer.id;
        await client.query('UPDATE billing_customers SET stripe_customer=$2 WHERE workshop_id=$1', [workshop.id, customer.id]);
      }
      if (row.checkout_id) {
        const previous = await stripe('checkout/sessions/' + encodeURIComponent(row.checkout_id));
        if (previous.status === 'open' && previous.url) return previous.url;
      }
      const subscriptions = await stripe('subscriptions?status=all&limit=100&customer=' + encodeURIComponent(row.stripe_customer));
      if (subscriptions.has_more || subscriptions.data.some(item => activeStatuses.includes(item.status))) {
        throw new Problem(409, 'This workshop already has a subscription. Use Manage billing.');
      }
      const firstSubscription = subscriptions.data.length === 0 && !(await client.query(
        'SELECT 1 FROM subscriptions WHERE workshop_id=$1 LIMIT 1', [workshop.id])).rowCount;
      const trial = firstSubscription ? { 'subscription_data[trial_period_days]': String(trialDays) } : {};
      const session = await stripe('checkout/sessions', {
        mode: 'subscription', customer: row.stripe_customer, client_reference_id: workshop.id,
        'payment_method_types[0]': 'card', payment_method_collection: 'always',
        'line_items[0][price]': config.stripePrice, 'line_items[0][quantity]': '1',
        'subscription_data[metadata][workshop_id]': workshop.id,
        success_url: config.origin + checkoutReturnPath, cancel_url: config.origin + subscriptionPath, ...trial
      }, 'checkout-' + workshop.id + '-' + row.checkout_intent);
      await client.query('UPDATE billing_customers SET checkout_id=$2,checkout_intent=NULL,checkout_started_at=NULL WHERE workshop_id=$1', [workshop.id, session.id]);
      return session.url;
    });
  }

  async function portalState(workshop) {
    const { rows } = await db.pool.query(`SELECT b.stripe_customer,s.provider_id,s.status
      FROM workshops w LEFT JOIN billing_customers b ON b.workshop_id=w.id
      LEFT JOIN subscriptions s ON s.workshop_id=w.id WHERE w.id=$1`, [workshop.id]);
    const active = rows.filter(row => activeStatuses.includes(row.status));
    return {
      stripeCustomer: rows[0]?.stripe_customer, activeStripe: active.length > 0,
      hasSubscribed: rows.some(row => row.provider_id),
      cancelableSubscription: active.length === 1 && cancelableStatuses.has(active[0].status) ? active[0].provider_id : null
    };
  }

  async function portal(workshop, cancel = false) {
    if (!config.stripeKey) throw new Problem(404, 'Billing account unavailable.');
    const { stripeCustomer, cancelableSubscription } = await portalState(workshop);
    if (!stripeCustomer) throw new Problem(404, 'Billing account unavailable.');
    const returnURL = config.origin + subscriptionPath;
    const fields = { customer: stripeCustomer, return_url: returnURL };
    if (cancel && cancelableSubscription) {
      Object.assign(fields, {
        'flow_data[type]': 'subscription_cancel',
        'flow_data[subscription_cancel][subscription]': cancelableSubscription,
        'flow_data[after_completion][type]': 'redirect',
        'flow_data[after_completion][redirect][return_url]': returnURL
      });
    }
    return (await stripe('billing_portal/sessions', fields)).url;
  }

  async function trackSubscription(client, subscription) {
    const customer = (await client.query('SELECT workshop_id,checkout_id FROM billing_customers WHERE stripe_customer=$1',
      [idOf(subscription.customer)])).rows[0];
    const workshop = customer?.workshop_id;
    if (!workshop) return null;
    let trialEnd = null;
    if (subscription.status === 'trialing' && subscription.metadata?.workshop_id === workshop &&
      subscription.items?.data?.some(item => priceOf(item) === config.stripePrice) && customer.checkout_id &&
      Number.isInteger(subscription.trial_start) && Number.isInteger(subscription.trial_end) &&
      subscription.trial_end > subscription.trial_start) {
      const checkout = await stripe('checkout/sessions/' + encodeURIComponent(customer.checkout_id));
      if (checkout.status === 'complete' && checkout.mode === 'subscription' && idOf(checkout.subscription) === subscription.id) {
        trialEnd = date(Math.min(subscription.trial_end, subscription.trial_start + trialDays * 86400));
      }
    }
    await client.query(`INSERT INTO subscriptions(provider_id,workshop_id,status,trial_ends_at) VALUES ($1,$2,$3,$4)
      ON CONFLICT(provider_id) DO UPDATE SET status=$3,trial_ends_at=LEAST(subscriptions.trial_ends_at,$4),updated_at=now()
      WHERE subscriptions.workshop_id=$2`, [subscription.id, workshop, subscription.status, trialEnd]);
    return workshop;
  }

  async function trackInvoice(client, invoiceID) {
    const invoice = await stripe('invoices/' + encodeURIComponent(invoiceID));
    const subscriptionID = subscriptionOf(invoice);
    if (!subscriptionID) return;
    const subscription = await stripe('subscriptions/' + encodeURIComponent(subscriptionID));
    const workshop = await trackSubscription(client, subscription);
    if (!workshop || invoice.status !== 'paid' || invoice.amount_paid <= 0) return;
    const page = await stripe('invoices/' + encodeURIComponent(invoice.id) + '/lines?limit=100');
    const line = page.data.find(item => priceOf(item) === config.stripePrice && item.amount > 0 &&
      !item.proration && !item.parent?.subscription_item_details?.proration);
    if (!line || !line.period || page.has_more) return;
    const invoicePayments = await stripe('invoice_payments?limit=100&invoice=' + encodeURIComponent(invoice.id));
    const paid = invoicePayments.data.filter(item => item.status === 'paid');
    const paymentIntent = idOf(paid[0]?.payment?.payment_intent);
    if (!paymentIntent || paid.length !== 1 || invoicePayments.has_more) {
      throw new Error('Paid invoice does not have exactly one eligible payment intent; review with operator');
    }
    const intent = await stripe('payment_intents/' + encodeURIComponent(paymentIntent) + '?expand%5B%5D=latest_charge');
    if (intent.status !== 'succeeded' || !intent.latest_charge || typeof intent.latest_charge !== 'object') {
      throw new Error('Invoice payment is still being confirmed');
    }
    if (intent.latest_charge.amount_refunded > 0 || intent.latest_charge.disputed) {
      await client.query('INSERT INTO stripe_payment_holds(payment_intent,reason) VALUES($1,$2) ON CONFLICT DO NOTHING',
        [paymentIntent, 'charge requires refund or dispute review']);
    }
    const period = await client.query(`INSERT INTO billing_periods(source,reference,workshop_id,subscription_id,
      starts_at,ends_at,amount_minor,currency,payment_intent,revoked_at)
      VALUES ('stripe',$1,$2,$3,$4,$5,$6,$7,$8,
        CASE WHEN EXISTS (SELECT 1 FROM stripe_payment_holds WHERE payment_intent=$8) THEN now() END)
      ON CONFLICT (source,reference) DO NOTHING RETURNING revoked_at`,
    [invoice.id, workshop, subscriptionID, date(line.period.start), date(line.period.end),
      invoice.amount_paid, invoice.currency.toUpperCase(), paymentIntent]);
    if (period.rows[0]?.revoked_at === null) {
      await client.query('UPDATE workshops SET approved_at=now() WHERE id=$1 AND approved_at IS NULL', [workshop]);
    }
  }

  async function applyEvent(client, event) {
    const object = event.data.object;
    if (event.type.startsWith('invoice.')) return trackInvoice(client, object.id);
    if (event.type === 'checkout.session.completed' && object.mode === 'subscription' && idOf(object.subscription)) {
      await trackSubscription(client, await stripe('subscriptions/' + encodeURIComponent(idOf(object.subscription))));
      return;
    }
    if (event.type.startsWith('customer.subscription.')) {
      await trackSubscription(client, await stripe('subscriptions/' + encodeURIComponent(object.id)));
      return;
    }
    if (['charge.refunded', 'charge.dispute.created'].includes(event.type)) {
      let paymentIntent = idOf(object.payment_intent);
      if (!paymentIntent && object.charge) {
        paymentIntent = idOf((await stripe('charges/' + encodeURIComponent(idOf(object.charge)))).payment_intent);
      }
      if (!paymentIntent) return;
      await client.query('INSERT INTO stripe_payment_holds(payment_intent,reason) VALUES ($1,$2) ON CONFLICT DO NOTHING',
        [paymentIntent, event.type]);
      await client.query('UPDATE billing_periods SET revoked_at=now() WHERE payment_intent=$1 AND revoked_at IS NULL', [paymentIntent]);
    }
  }

  async function processEvents() {
    if (!config.stripeKey) return;
    await db.transaction(async client => {
      if (!(await client.query('SELECT pg_try_advisory_xact_lock(5374403) AS locked')).rows[0].locked) return;
      const job = (await client.query(`SELECT event_id,body,attempts FROM billing_events WHERE processed_at IS NULL
        AND next_attempt_at<=now() ORDER BY next_attempt_at LIMIT 1 FOR UPDATE SKIP LOCKED`)).rows[0];
      if (!job) return;
      await client.query('SAVEPOINT billing_apply');
      try {
        await applyEvent(client, job.body);
        await client.query('UPDATE billing_events SET processed_at=now(),last_error=NULL WHERE event_id=$1', [job.event_id]);
      } catch (error) {
        await client.query('ROLLBACK TO billing_apply');
        await client.query(`UPDATE billing_events SET attempts=attempts+1,last_error=$2,
          next_attempt_at=now()+make_interval(secs=>$3) WHERE event_id=$1`,
        [job.event_id, String(error.message).slice(0, 250), Math.min(3600, 15 * 2 ** Math.min(job.attempts, 8))]);
        console.error('Billing event needs retry', job.event_id);
      }
    });
  }
  return { checkout, portal, portalState, processEvents };
}
