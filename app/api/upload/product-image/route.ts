import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { put } from '@vercel/blob';
import { verify } from '../../../../lib/auth.ts';
import { tx } from '../../../../lib/db.ts';
import { getOwnerSession, isSameOrigin } from '../../../../lib/session.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'permintaan tidak valid' }, { status: 403 });

  const session = await getOwnerSession();
  const s = session ? verify(session.token) : null;
  if (!s || s.role !== 'owner' || !s.u) {
    return NextResponse.json({ error: 'belum login' }, { status: 401 });
  }
  const [user] = await tx(null, (q) => q('select token_version from users where id=$1 and tenant_id=$2', [s.u, s.t]));
  if (!user || user.token_version !== s.v) {
    return NextResponse.json({ error: 'sesi berakhir, silakan login lagi' }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'unggahan tidak valid' }, { status: 400 });
  }
  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'berkas gambar wajib dipilih' }, { status: 400 });
  }
  const ext = IMAGE_TYPES[file.type];
  if (!ext) {
    return NextResponse.json({ error: 'format gambar harus JPG, PNG, atau WEBP' }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: 'berkas gambar kosong' }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'ukuran gambar maksimal 4 MB' }, { status: 400 });
  }

  try {
    const blob = await put(`products/${s.t}/${randomUUID()}.${ext}`, file, {
      access: 'public',
      contentType: file.type,
      addRandomSuffix: true,
    });
    return NextResponse.json({ url: blob.url });
  } catch (e) {
    console.error('[v0] upload gambar produk gagal:', e);
    return NextResponse.json({ error: 'gagal mengunggah gambar, coba lagi' }, { status: 502 });
  }
}
