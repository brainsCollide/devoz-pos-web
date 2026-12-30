import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('jejak audit mencatat pelaku penyesuaian stok, perubahan harga, dan perubahan pajak', async () => {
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
    const r = await handle(new Request('http://x/api/v1/' + path, {
      method,
      headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }));
    return { status: r.status, body: await r.json() as any };
  };

  const owner = (await call('POST', 'auth/register', undefined, { email: 'a@x.id', password: 'rahasia123', business: 'Kafe A' })).body.token;
  const other = (await call('POST', 'auth/register', undefined, { email: 'b@x.id', password: 'rahasia123', business: 'Kafe B' })).body.token;
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const ingredient = (await call('POST', 'ingredients', owner, { name: 'Kopi Bubuk', unit: 'g', min_qty: 10 })).body;
  const product = (await call('POST', 'products', owner, { name: 'Kopi', price: 20000 })).body;
  const group = (await call('POST', 'modifier-groups', owner, { name: 'Ukuran', min_select: 1, max_select: 1 })).body;
  const modifier = (await call('POST', 'modifiers', owner, { group_id: group.id, name: 'Large', price: 5000 })).body;

  assert.equal((await call('POST', `ingredients/${ingredient.id}/adjust`, owner, { qty: 25, reason: 'Restock supplier' })).status, 200);
  assert.equal((await call('PUT', `products/${product.id}`, owner, { price: 22000 })).status, 200);
  assert.equal((await call('PUT', `modifiers/${modifier.id}`, owner, { price: 6000 })).status, 200);
  assert.equal((await call('PUT', `outlets/${outlet.id}`, owner, { tax_bp: 1000, tax_inclusive: true })).status, 200);

  // perubahan yang tidak menyentuh harga/pajak tidak menambah jejak
  assert.equal((await call('PUT', `products/${product.id}`, owner, { name: 'Kopi Susu' })).status, 200);
  assert.equal((await call('PUT', `products/${product.id}`, owner, { price: 22000 })).status, 200);
  assert.equal((await call('PUT', `outlets/${outlet.id}`, owner, { name: 'Outlet Baru' })).status, 200);

  // perangkat kasir tidak boleh mengubah stok langsung
  const device = (await call('POST', 'devices', owner, { outlet_id: outlet.id, name: 'Kasir 1' })).body.token;
  assert.equal((await call('POST', `ingredients/${ingredient.id}/adjust`, device, { qty: 1, reason: 'uji' })).status, 403);
  assert.ok(other);

  await db.exec('reset role');
  const [user] = (await db.query<any>("select id, tenant_id from users where email='a@x.id'")).rows;
  const [otherUser] = (await db.query<any>("select tenant_id from users where email='b@x.id'")).rows;
  const rows = (await db.query<any>(
    'select actor_user_id, actor_email, action, entity, entity_id, details from audit_logs where tenant_id=$1 order by id',
    [user.tenant_id],
  )).rows;
  const expectedDetails = [
    { qty: 25, reason: 'Restock supplier' },
    { name: 'Kopi', from: 20000, to: 22000 },
    { name: 'Large', from: 5000, to: 6000 },
    { tax_bp: { from: 0, to: 1000 }, tax_inclusive: { from: false, to: true } },
  ];
  assert.deepEqual(rows, [
    { actor_user_id: user.id, actor_email: 'a@x.id', action: 'stock.adjust', entity: 'ingredient', entity_id: ingredient.id, details: expectedDetails[0] },
    { actor_user_id: user.id, actor_email: 'a@x.id', action: 'product.price', entity: 'product', entity_id: product.id, details: expectedDetails[1] },
    { actor_user_id: user.id, actor_email: 'a@x.id', action: 'modifier.price', entity: 'modifier', entity_id: modifier.id, details: expectedDetails[2] },
    { actor_user_id: user.id, actor_email: 'a@x.id', action: 'outlet.tax', entity: 'outlet', entity_id: outlet.id, details: expectedDetails[3] },
  ]);

  // RLS: tenant lain tidak bisa melihat jejak audit tenant ini
  await db.exec('set role pos_app');
  await db.query("select set_config('app.tenant',$1,false)", [otherUser.tenant_id]);
  assert.equal((await db.query<any>('select count(*)::int as n from audit_logs')).rows[0].n, 0);
});
