import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';
import { summarizeAreas } from '../lib/tables.ts';

test('meja: validasi input, outlet milik tenant, area bisa diubah, nonaktif, isolasi tenant', async () => {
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

  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const [otherOutlet] = (await call('GET', 'outlets', other)).body;

  // validasi buat meja: nama wajib & dibatasi, area dibatasi, outlet wajib milik tenant sendiri
  for (const body of [
    { outlet_id: outlet.id },
    { name: '   ', outlet_id: outlet.id },
    { name: 12, outlet_id: outlet.id },
    { name: 'x'.repeat(121), outlet_id: outlet.id },
    { name: 'Meja 01' },
    { name: 'Meja 01', outlet_id: 'bukan-uuid' },
    { name: 'Meja 01', outlet_id: otherOutlet.id },
    { name: 'Meja 01', outlet_id: outlet.id, area: 'x'.repeat(61) },
    { name: 'Meja 01', outlet_id: outlet.id, area: 5 },
  ]) {
    assert.equal((await call('POST', 'tables', owner, body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await call('POST', 'tables', owner, { name: 'Meja 01', outlet_id: otherOutlet.id })).body.error, 'outlet tidak ditemukan');
  assert.equal((await call('GET', 'tables', owner)).body.length, 0);

  // daftar kosong milik tenant lain
  assert.equal((await call('GET', 'tables', other)).body.length, 0);

  const created = await call('POST', 'tables', owner, { name: ' Meja 01 ', area: ' Indoor AC ', outlet_id: outlet.id });
  assert.equal(created.status, 200);
  assert.equal(created.body.name, 'Meja 01');
  assert.equal(created.body.area, 'Indoor AC');
  assert.equal(created.body.outlet_id, outlet.id);
  assert.equal(created.body.active, true);
  assert.equal('tenant_id' in created.body, false);
  const meja1 = created.body;

  const second = await call('POST', 'tables', owner, { name: 'Meja 02', outlet_id: outlet.id });
  assert.equal(second.status, 200);
  assert.equal(second.body.area, '');
  const meja2 = second.body;

  const list = async (token = owner) => (await call('GET', 'tables', token)).body as any[];
  assert.deepEqual((await list()).map((t) => t.name), ['Meja 01', 'Meja 02']);
  assert.equal('tenant_id' in (await list())[0], false);

  // ubah nama & area, validasi tetap berlaku saat PUT
  const moved = await call('PUT', `tables/${meja1.id}`, owner, { name: 'Meja 01A', area: 'VIP Room' });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.name, 'Meja 01A');
  assert.equal(moved.body.area, 'VIP Room');
  assert.equal((await call('PUT', `tables/${meja1.id}`, owner, { area: 'x'.repeat(61) })).status, 400);
  assert.equal((await call('PUT', `tables/${meja1.id}`, owner, { name: ' ' })).status, 400);
  assert.equal((await call('PUT', `tables/${meja1.id}`, owner, { active: 'ya' })).status, 400);
  assert.equal((await list()).find((t) => t.id === meja1.id).area, 'VIP Room');

  // nonaktifkan lewat PUT active=false, lalu DELETE juga menonaktifkan
  assert.equal((await call('PUT', `tables/${meja2.id}`, owner, { active: false })).body.active, false);
  assert.equal((await call('DELETE', `tables/${meja2.id}`, owner)).status, 200);
  assert.equal((await list()).filter((t) => !t.active).length, 1);

  // isolasi tenant: tenant lain tidak bisa membaca, mengubah, atau menghapus meja
  assert.equal((await list(other)).length, 0);
  assert.equal((await call('PUT', `tables/${meja1.id}`, other, { name: 'Diretas' })).status, 404);
  assert.equal((await call('DELETE', `tables/${meja1.id}`, other)).status, 404);
  assert.equal((await call('PUT', `tables/${meja1.id}`, other, { outlet_id: otherOutlet.id })).status, 404);

  // token perangkat memakai sync/pull, bukan endpoint manajemen meja
  const device = (await call('POST', 'devices', owner, { outlet_id: outlet.id, name: 'K1' })).body.token;
  assert.equal((await call('GET', 'tables', device)).status, 403);
  assert.equal((await call('POST', 'tables', device, { name: 'Bot', outlet_id: outlet.id })).status, 403);

  // ringkasan area untuk filter halaman
  const summary = summarizeAreas([
    { area: 'VIP Room', active: true },
    { area: '', active: true },
    { area: 'VIP Room', active: false },
  ]);
  assert.deepEqual(summary.map((a) => [a.label, a.total, a.active]), [['Tanpa Area', 1, 1], ['VIP Room', 2, 1]]);
});
