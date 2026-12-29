import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('inventori bahan: stok dari pergerakan, validasi penyesuaian, isolasi tenant', async () => {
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
  const owner = await reg('a@x.id', 'Kafe A');
  const other = await reg('b@x.id', 'Kafe B');

  const created = await call('POST', 'ingredients', owner, { name: 'Biji kopi', unit: 'gram', min_qty: 100 });
  assert.equal(created.status, 200);
  const bean = created.body;
  assert.equal(bean.name, 'Biji kopi');
  assert.equal(bean.min_qty, 100);

  // stok = jumlah pergerakan
  const list = async (token = owner) => (await call('GET', 'ingredients', token)).body as any[];
  assert.equal((await list())[0].stock, 0);
  assert.equal((await call('POST', `ingredients/${bean.id}/adjust`, owner, { qty: 500, reason: 'Stok awal' })).status, 200);
  assert.equal((await list())[0].stock, 500);
  assert.equal((await call('POST', `ingredients/${bean.id}/adjust`, owner, { qty: -20, reason: 'Pemakaian harian' })).status, 200);
  assert.equal((await list())[0].stock, 480);

  // validasi penyesuaian
  for (const body of [
    { qty: 0, reason: 'nol' },
    { qty: 1.5, reason: 'pecahan' },
    { qty: '5', reason: 'string' },
    { qty: 2_000_000_000, reason: 'terlalu besar' },
    { qty: 10 },
    { qty: 10, reason: '   ' },
    { qty: 10, reason: 'x'.repeat(201) },
  ]) {
    assert.equal((await call('POST', `ingredients/${bean.id}/adjust`, owner, body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await list())[0].stock, 480);

  // validasi bahan
  assert.equal((await call('POST', 'ingredients', owner, { name: 'Gula', unit: 'gram', min_qty: -1 })).status, 400);
  assert.equal((await call('PUT', `ingredients/${bean.id}`, owner, { min_qty: -5 })).status, 400);

  // isolasi tenant: tenant lain tidak bisa membaca, mengubah, menonaktifkan, atau menyesuaikan stok
  assert.equal((await list(other)).length, 0);
  assert.equal((await call('PUT', `ingredients/${bean.id}`, other, { name: 'Diretas' })).status, 404);
  assert.equal((await call('DELETE', `ingredients/${bean.id}`, other)).status, 404);
  assert.equal((await call('POST', `ingredients/${bean.id}/adjust`, other, { qty: 10, reason: 'Palsu' })).status, 400);
  assert.equal((await list())[0].stock, 480);

  // ubah nama & nonaktifkan; bahan nonaktif tetap terdaftar dengan active=false
  const updated = await call('PUT', `ingredients/${bean.id}`, owner, { name: 'Biji kopi arabika', unit: 'kg', min_qty: 5 });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.name, 'Biji kopi arabika');
  assert.equal(updated.body.min_qty, 5);
  assert.equal((await call('DELETE', `ingredients/${bean.id}`, owner)).status, 200);
  const afterDelete = (await list())[0];
  assert.equal(afterDelete.active, false);
  assert.equal(afterDelete.stock, 480);

  // token perangkat tidak boleh mengakses inventori owner
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const device = (await call('POST', 'devices', owner, { outlet_id: outlet.id, name: 'K1' })).body.token;
  assert.equal((await call('GET', 'ingredients', device)).status, 403);
  assert.equal((await call('POST', `ingredients/${bean.id}/adjust`, device, { qty: 1, reason: 'x' })).status, 403);
});
