import { NextResponse } from 'next/server';
import { handle } from '../../../../lib/api.ts';
import { EMAIL_COOKIE, SESSION_COOKIE, isSameOrigin, sessionCookieOptions } from '../../../../lib/session.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'permintaan tidak valid' }, { status: 403 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'permintaan tidak valid' }, { status: 400 });
  }
  const raw = body as { email?: unknown; password?: unknown };
  const email = typeof raw?.email === 'string' ? raw.email.trim().toLowerCase().slice(0, 200) : '';
  const password = typeof raw?.password === 'string' ? raw.password : '';
  if (!email || !password || password.length > 200) {
    return NextResponse.json({ error: 'email dan password wajib diisi' }, { status: 400 });
  }

  const res = await handle(new Request(new URL('/api/v1/auth/login', req.url), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  }));
  const data = await res.json().catch(() => ({})) as { token?: unknown; error?: unknown };
  if (!res.ok || typeof data.token !== 'string') {
    return NextResponse.json(
      { error: typeof data.error === 'string' ? data.error : 'gagal masuk' },
      { status: res.ok ? 502 : res.status },
    );
  }

  const out = NextResponse.json({ ok: true, email });
  const opts = sessionCookieOptions();
  out.cookies.set(SESSION_COOKIE, data.token, opts);
  out.cookies.set(EMAIL_COOKIE, email, opts);
  return out;
}
