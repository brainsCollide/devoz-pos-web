import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';
import { check } from '../lib/auth.ts';

test('karyawan: PIN wajib saat buat, hash tidak dibocorkan, peran divalidasi, isolasi tenant', async () => {
  process.env.AUTH_SECRET = 'x'.repeat(40);
  const db = new PGlite();
  const sql = (f: string) => readFile('db/' + f, 'utf8');
  await db.exec(await sql('schema.sql'));
  await db.exec('create role pos_app;' + await sql('grants.sql') + await sql('002_security.sql') + 'set role pos_app;');
  setRunner((tenant, fn) => db.transaction(async (c) => {
    await c.query("select set_config('app.tenant',$1,true)", [tenant ?? '']);
    return fn(async (s, p) => (await c.query(s, p as any[])).rows as any[]);
  }) as any);

  const call = async (method: string, path: string, token?: string, body?: unknown) => {
    const r = await handle(new Request('http://x/api/v1/' + path, { method, headers: token ? { authorization: 'Bearer ' + token } : {}, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, body: await r.json() as any };
  };
  const reg = async (email: string, business: string) => (await call('POST', 'auth/register', undefined, { email, password: 'rahasia123', business })).body.token;
  const owner = await reg('k@x.id', 'Kafe K');
  const other = await reg('l@x.id', 'Kafe L');

  // validasi buat karyawan: PIN wajib dan harus string 4-6 angka, peran harus allowlist
  for (const body of [
    { name: 'Siti', role: 'kasir' },
    { name: 'Siti', role: 'kasir', pin: '' },
    { name: 'Siti', role: 'kasir', pin: '123' },
    { name: 'Siti', role: 'kasir', pin: '1234567' },
    { name: 'Siti', role: 'kasir', pin: 'abcd' },
    { name: 'Siti', role: 'kasir', pin: 1234 },
    { name: 'Siti', role: 'manajer', pin: '1234' },
    { name: '', role: 'kasir', pin: '1234' },
  ]) {
    assert.equal((await call('POST', 'employees', owner, body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await call('GET', 'employees', owner)).body.length, 0);

  const created = await call('POST', 'employees', owner, { name: 'Siti Rahmawati', role: 'kasir', pin: '1234' });
  assert.equal(created.status, 200);
  assert.equal(created.body.name, 'Siti Rahmawati');
  assert.equal(created.body.role, 'kasir');
  assert.equal(created.body.active, true);
  assert.equal('pin_hash' in created.body, false);
  const siti = created.body;

  // daftar karyawan tidak pernah mengembalikan hash PIN
  const list = async (token = owner) => (await call('GET', 'employees', token)).body as any[];
  assert.equal((await list()).length, 1);
  assert.equal('pin_hash' in (await list())[0], false);

  // PIN tersimpan sebagai hash yang bisa diverifikasi perangkat lewat sync/pull, bukan teks biasa
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const device = (await call('POST', 'devices', owner, { outlet_id: outlet.id, name: 'K1' })).body.token;
  const pulled = async () => (await call('GET', 'sync/pull', device)).body.employees.find((e: any) => e.id === siti.id);
  const hashAwal = (await pulled()).pin_hash;
  assert.notEqual(hashAwal, '1234');
  assert.equal(check('1234', hashAwal), true);
  assert.equal(check('9999', hashAwal), false);

  // ubah nama tanpa PIN: PIN lama tetap berlaku
  const renamed = await call('PUT', `employees/${siti.id}`, owner, { name: 'Siti R.', role: 'kasir' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, 'Siti R.');
  assert.equal((await pulled()).pin_hash, hashAwal);

  // ganti PIN dan peran
  const updated = await call('PUT', `employees/${siti.id}`, owner, { role: 'pelayan', pin: '654321' });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.role, 'pelayan');
  assert.equal(check('654321', (await pulled()).pin_hash), true);
  assert.equal((await call('PUT', `employees/${siti.id}`, owner, { pin: '12' })).status, 400);
  assert.equal(check('654321', (await pulled()).pin_hash), true);

  // nonaktifkan lewat DELETE
  assert.equal((await call('DELETE', `employees/${siti.id}`, owner)).status, 200);
  assert.equal((await list())[0].active, false);

  // isolasi tenant
  assert.equal((await list(other)).length, 0);
  assert.equal((await call('PUT', `employees/${siti.id}`, other, { name: 'Diretas' })).status, 404);
  assert.equal((await call('DELETE', `employees/${siti.id}`, other)).status, 404);

  // token perangkat tidak boleh mengelola karyawan
  assert.equal((await call('GET', 'employees', device)).status, 403);
  assert.equal((await call('POST', 'employees', device, { name: 'Bot', role: 'kasir', pin: '1234' })).status, 403);
});
