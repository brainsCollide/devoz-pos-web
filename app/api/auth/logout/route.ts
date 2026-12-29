import { NextResponse } from 'next/server';
import { EMAIL_COOKIE, SESSION_COOKIE, isSameOrigin, sessionCookieOptions } from '../../../../lib/session.ts';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'permintaan tidak valid' }, { status: 403 });
  const out = NextResponse.json({ ok: true });
  const opts = { ...sessionCookieOptions(), maxAge: 0 };
  out.cookies.set(SESSION_COOKIE, '', opts);
  out.cookies.set(EMAIL_COOKIE, '', opts);
  return out;
}
