import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

async function setup() {
  process.env.AUTH_SECRET = 'x'.repeat(40);
  const db = new PGlite();
  const sql = (f: string) => readFile('db/' + f, 'utf8');
  await db.exec(await sql('schema.sql'));
  await db.exec('create role pos_app;' + await sql('grants.sql') + await sql('002_security.sql') + 'set role pos_app;');
  setRunner((tenant, fn) => db.transaction(async (c) => {
    await c.query("select set_config('app.tenant',$1,true)", [tenant ?? '']);
    return fn(async (s, p) => (await c.query(s, p as any[])).rows as any[]);
  }) as any);
  const call = async (method: string, path: string, token?: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await handle(new Request('http://x/api/v1/' + path, {
      method,
      headers: {
        ...(token ? { authorization: 'Bearer ' + token } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }));
    return { status: r.status, body: await r.json() as any };
  };
  return { db, call };
}

test('ganti password: verifikasi password lama, cabut sesi lain, login pakai password baru', async () => {
  const { db, call } = await setup();
  const cred = { email: 'owner@x.id', password: 'passwordlama' };
  const first = (await call('POST', 'auth/register', undefined, { ...cred, business: 'Kafe' })).body.token;
  const second = (await call('POST', 'auth/login', undefined, cred)).body.token;
  assert.ok(first && second);

  // validasi: password lama salah, password baru pendek/sama, tanpa sesi
  assert.equal((await call('POST', 'auth/change-password', first, { currentPassword: 'salah', newPassword: 'passwordbaru' })).status, 400);
  assert.equal((await call('POST', 'auth/change-password', first, { currentPassword: cred.password, newPassword: 'pendek' })).status, 400);
  assert.equal((await call('POST', 'auth/change-password', first, { currentPassword: cred.password, newPassword: cred.password })).status, 400);
  assert.equal((await call('POST', 'auth/change-password', undefined, { currentPassword: cred.password, newPassword: 'passwordbaru' })).status, 401);

  const changed = await call('POST', 'auth/change-password', first, { currentPassword: cred.password, newPassword: 'passwordbaru' });
  assert.equal(changed.status, 200);
  assert.equal(typeof changed.body.token, 'string');
  assert.notEqual(changed.body.token, first);

  // semua token lama dicabut, token baru dari ganti password tetap berlaku
  assert.equal((await call('GET', 'outlets', first)).status, 401);
  assert.equal((await call('GET', 'outlets', second)).status, 401);
  assert.equal((await call('GET', 'outlets', changed.body.token)).status, 200);

  // password lama ditolak, password baru bisa dipakai masuk
  assert.equal((await call('POST', 'auth/login', undefined, cred)).status, 401);
  const relog = await call('POST', 'auth/login', undefined, { ...cred, password: 'passwordbaru' });
  assert.equal(relog.status, 200);
  assert.ok(relog.body.token);

  await db.exec('reset role');
  const [row] = (await db.query<any>('select password_hash, token_version from users where email=$1', [cred.email])).rows;
  assert.ok(!row.password_hash.includes('passwordbaru'), 'password harus disimpan sebagai hash');
  assert.equal(row.token_version, 2);
});

test('keluar dari semua sesi mencabut seluruh token owner yang beredar', async () => {
  const { call } = await setup();
  const cred = { email: 'owner@x.id', password: 'rahasia123' };
  const first = (await call('POST', 'auth/register', undefined, { ...cred, business: 'Kafe' })).body.token;
  const second = (await call('POST', 'auth/login', undefined, cred)).body.token;
  assert.equal((await call('POST', 'auth/logout-all', first)).status, 200);
  assert.equal((await call('GET', 'outlets', first)).status, 401);
  assert.equal((await call('GET', 'outlets', second)).status, 401);
  const relog = await call('POST', 'auth/login', undefined, cred);
  assert.equal(relog.status, 200);
  assert.equal((await call('GET', 'outlets', relog.body.token)).status, 200);
});

test('register dibatasi per IP: percobaan gagal terhitung, IP lain tetap bisa daftar', async () => {
  const { db, call } = await setup();
  const ip = { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' };
  // 5 percobaan tidak valid dari IP yang sama tetap dihitung
  for (let i = 0; i < 5; i++) {
    const res = await call('POST', 'auth/register', undefined, { email: `x${i}@x.id`, password: 'rahasia123' }, ip);
    assert.equal(res.status, 400);
  }
  const blocked = await call('POST', 'auth/register', undefined, { email: 'baru@x.id', password: 'rahasia123', business: 'Kafe' }, ip);
  assert.equal(blocked.status, 429);
  assert.match(blocked.body.error, /pendaftaran/);

  // IP lain tidak ikut terblokir
  const otherIp = await call('POST', 'auth/register', undefined, { email: 'baru@x.id', password: 'rahasia123', business: 'Kafe' }, { 'x-forwarded-for': '198.51.100.9' });
  assert.equal(otherIp.status, 200);

  // setelah jendela 15 menit lewat, IP pertama boleh mendaftar lagi
  await db.exec('reset role');
  await db.query("update register_attempts set window_start = now() - interval '16 minutes' where ip=$1", ['203.0.113.7']);
  await db.exec('set role pos_app');
  const retry = await call('POST', 'auth/register', undefined, { email: 'kedua@x.id', password: 'rahasia123', business: 'Kafe Dua' }, ip);
  assert.equal(retry.status, 200);
});
