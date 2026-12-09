import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { config } from './config.ts';

/*
 * The admin login. One account, checked here on the server; the password is kept only as a salted scrypt hash.
 * A good login gets a signed token (a JWT, HS256) that the page keeps and sends back with admin requests.
 * The signing secret is made at random each time the server starts, so a restart signs every admin out.
 */

const secret = randomBytes(32);
const b64 = (data: Buffer | string) => Buffer.from(data).toString('base64url');
const sign = (body: string) => createHmac('sha256', secret).update(body).digest('base64url');
const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

/** Checks an account and password. The hash is computed even for a wrong account, so timing says nothing. */
export function passwordMatches(account: string, password: string): boolean {
  if (!config.adminAccount || !config.adminPasswordHash) return false;
  const [salt = '', hash = ''] = config.adminPasswordHash.split('.');
  const given = scryptSync(password, salt, 32);
  return same(given, Buffer.from(hash, 'base64url')) && same(Buffer.from(account), Buffer.from(config.adminAccount));
}

/** A token saying "admin", good until it expires. */
export function issueToken(now = Date.now()): string {
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify({ sub: 'admin', iat: Math.floor(now / 1000), exp: Math.floor((now + config.adminTokenMs) / 1000) }));
  return `${head}.${body}.${sign(`${head}.${body}`)}`;
}

/** Whether a token was signed by this server, is for the admin, and has not expired. */
export function isAdmin(token: unknown, now = Date.now()): boolean {
  if (typeof token !== 'string' || token.length > 1000) return false;
  const [head, body, mac, ...rest] = token.split('.');
  if (!head || !body || !mac || rest.length) return false;
  if (!same(Buffer.from(mac), Buffer.from(sign(`${head}.${body}`)))) return false;
  try {
    const { alg } = JSON.parse(Buffer.from(head, 'base64url').toString());
    const { sub, exp } = JSON.parse(Buffer.from(body, 'base64url').toString());
    return alg === 'HS256' && sub === 'admin' && typeof exp === 'number' && exp * 1000 > now;
  } catch {
    return false;
  }
}
