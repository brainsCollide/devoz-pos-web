import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
export type Session = { t: string; role: 'owner' | 'device'; o?: string; d?: string; u?: string; v?: number; exp: number };
const secret = () => { const s = process.env.AUTH_SECRET; if (!s || s.length < 32) throw new Error('AUTH_SECRET minimal 32 karakter'); return s; };
const mac = (body: string) => createHmac('sha256', secret()).update(body).digest('base64url');
export function sign(s: Omit<Session, 'exp'>, days: number) {
  const body = Buffer.from(JSON.stringify({ ...s, exp: Date.now() + days * 864e5 })).toString('base64url');
  return `${body}.${mac(body)}`;
}
export function verify(token: string): Session | null {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(mac(body));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const s = JSON.parse(Buffer.from(body, 'base64url').toString()) as Session;
  return s.exp > Date.now() ? s : null;
}
export function hash(secretText: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(secretText, salt, 32).toString('hex')}`;
}
export function check(secretText: string, stored: string) {
  const [salt, h] = stored.split(':');
  return timingSafeEqual(scryptSync(secretText, salt, 32), Buffer.from(h, 'hex'));
}
