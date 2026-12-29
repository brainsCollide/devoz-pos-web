import { cookies } from 'next/headers';
import { verify } from './auth.ts';

export const SESSION_COOKIE = 'devoz_session';
export const EMAIL_COOKIE = 'devoz_email';
export const SESSION_MAX_AGE = 7 * 24 * 60 * 60;

export type OwnerSession = { token: string; email: string };

export async function getOwnerSession(): Promise<OwnerSession | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const s = verify(token);
    if (!s || s.role !== 'owner') return null;
    return { token, email: store.get(EMAIL_COOKIE)?.value ?? '' };
  } catch {
    // AUTH_SECRET belum diatur atau token rusak: anggap belum login.
    return null;
  }
}

export function sessionCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  // preview v0 berjalan di iframe lintas situs, cookie SameSite=Lax tidak akan terkirim
  return {
    httpOnly: true,
    sameSite: isProd ? ('lax' as const) : ('none' as const),
    secure: true,
    path: '/',
    maxAge: SESSION_MAX_AGE,
  };
}

export function isSameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get('host');
  } catch {
    return false;
  }
}
