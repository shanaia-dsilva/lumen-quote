import { resolve } from 'node:path';

const loopback = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function configuration(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const origin = new URL(env.APP_ORIGIN || 'http://localhost:3000');
  const checkout = Boolean(env.STRIPE_SECRET_KEY);
  const bind = env.BIND || '127.0.0.1';
  const operatorDatabase = env.OPERATOR_DATABASE_URL;
  const local = !production && loopback.has(origin.hostname) && loopback.has(bind);
  if (origin.origin !== origin.href.slice(0, -1)) throw new Error('APP_ORIGIN must be an origin without a path');
  if (production && (origin.protocol !== 'https:' || !env.DATABASE_URL || !env.RESEND_API_KEY || !env.EMAIL_FROM ||
      !env.TOS_VERSION || !env.TOS_URL || !env.PRIVACY_URL)) throw new Error('Production requires HTTPS, database, email and versioned policy configuration');
  for (const url of [env.TOS_URL, env.PRIVACY_URL].filter(Boolean)) {
    if (new URL(url).protocol !== 'https:') throw new Error('Policy URLs require HTTPS');
  }
  if (checkout && (!env.STRIPE_PRICE_ID || !env.STRIPE_WEBHOOK_SECRET)) throw new Error('Set Stripe price and webhook secret');
  if (production && checkout && !/^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY)) throw new Error('Production Stripe requires a live key');
  if (env.RESEND_API_KEY && !env.EMAIL_FROM) throw new Error('Set EMAIL_FROM when enabling Resend');
  if (production && operatorDatabase && (operatorDatabase === env.DATABASE_URL || new URL(operatorDatabase).username === new URL(env.DATABASE_URL).username)) {
    throw new Error('The production admin portal requires a separate PostgreSQL login');
  }
  let localInbox;
  if (local && !env.RESEND_API_KEY) {
    const inbox = new URL(env.LOCAL_INBOX_URL || 'http://localhost:8025');
    if (!loopback.has(inbox.hostname) || inbox.origin !== inbox.href.slice(0, -1) || inbox.protocol !== 'http:') {
      throw new Error('LOCAL_INBOX_URL must be a loopback HTTP origin');
    }
    localInbox = inbox.origin;
  }
  return {
    production, origin: origin.origin, secure: origin.protocol === 'https:',
    database: env.DATABASE_URL, operatorDatabase, operatorPortal: local || Boolean(operatorDatabase), port: Number(env.PORT || 3000), bind,
    tosVersion: env.TOS_VERSION || 'preview-1', tosUrl: env.TOS_URL, privacyUrl: env.PRIVACY_URL,
    resendKey: env.RESEND_API_KEY, emailFrom: env.EMAIL_FROM, localInbox,
    stripeKey: env.STRIPE_SECRET_KEY, stripePrice: env.STRIPE_PRICE_ID, webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    manual: env.MANUAL_PAYMENTS === '1',
    requireApproval: env.REQUIRE_APPROVAL !== '0',
    installer: resolve(env.INSTALLER_PATH || 'downloads/Ida Lume Setup.exe'),
    legacyInstaller: env.INSTALLER_PATH ? undefined : resolve('downloads/Lumen Quote Setup.exe')
  };
}
