import { NextResponse } from 'next/server';
import { handle } from '../../../../lib/api.ts';
import { EMAIL_COOKIE, SESSION_COOKIE, isSameOrigin, sessionCookieOptions } from '../../../../lib/session.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'permintaan tidak valid' }, { status: 403 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'permintaan tidak valid' }, { status: 400 });
  }
  const raw = body as { email?: unknown; password?: unknown; business?: unknown };
  const email = typeof raw?.email === 'string' ? raw.email.trim().toLowerCase().slice(0, 200) : '';
  const password = typeof raw?.password === 'string' ? raw.password : '';
  const business = typeof raw?.business === 'string' ? raw.business.trim().slice(0, 120) : '';
  if (!EMAIL_PATTERN.test(email)) return NextResponse.json({ error: 'format email tidak valid' }, { status: 400 });
  if (password.length < 8 || password.length > 200) {
    return NextResponse.json({ error: 'password minimal 8 karakter' }, { status: 400 });
  }
  if (!business) return NextResponse.json({ error: 'nama usaha wajib diisi' }, { status: 400 });

  const res = await handle(new Request(new URL('/api/v1/auth/register', req.url), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password, business }),
  }));
  const data = await res.json().catch(() => ({})) as { token?: unknown; error?: unknown };
  if (!res.ok || typeof data.token !== 'string') {
    return NextResponse.json(
      { error: typeof data.error === 'string' ? data.error : 'gagal mendaftar' },
      { status: res.ok ? 502 : res.status },
    );
  }

  const out = NextResponse.json({ ok: true, email });
  const opts = sessionCookieOptions();
  out.cookies.set(SESSION_COOKIE, data.token, opts);
  out.cookies.set(EMAIL_COOKIE, email, opts);
  return out;
}
