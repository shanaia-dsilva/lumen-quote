import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
export const token = () => randomBytes(32).toString('base64url');
export const digest = value => createHash('sha256').update(value).digest('hex');
export function constantEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await derive(password, salt, 64)).toString('hex');
}
export async function verifyPassword(password, stored) {
  const [salt, expected] = stored.split(':');
  return constantEqual((await derive(password, salt, 64)).toString('hex'), expected);
}
export function stripeSignature(raw, header, secret, now = Math.floor(Date.now() / 1000)) {
  if (typeof header !== 'string' || !secret) return false;
  const parts = header.split(',');
  const stamp = parts.find(item => /^t=\d+$/.test(item))?.slice(2);
  if (!stamp || Math.abs(now - Number(stamp)) > 300) return false;
  const expected = createHmac('sha256', secret).update(stamp + '.').update(raw).digest('hex');
  return parts.some(item => item.startsWith('v1=') && constantEqual(item.slice(3), expected));
}
export const escape = value => String(value ?? '').replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

export function limiter(limit, duration) {
  const hits = new Map();
  let nextSweep = 0;
  return key => {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [id, entry] of hits) if (entry.expires <= now) hits.delete(id);
      nextSweep = now + duration;
    }
    let entry = hits.get(key);
    if (!entry || entry.expires <= now) {
      if (hits.size >= 10000 && !entry) return false;
      entry = { attempts: 0, expires: now + duration };
      hits.set(key, entry);
    }
    return ++entry.attempts <= limit;
  };
}
