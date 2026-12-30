import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('sinkron: kirim ulang aman, total server, stok, isolasi tenant', async () => {
  process.env.AUTH_SECRET = 'x'.repeat(40);
  const db = new PGlite();
  await db.exec(await readFile('db/schema.sql', 'utf8'));
  await db.exec('create role pos_app;' + await readFile('db/grants.sql', 'utf8') + 'set role pos_app;');
    await db.exec('reset role;' + await readFile('db/002_security.sql', 'utf8') + 'set role pos_app;');
  setRunner((tenant, fn) => db.transaction(async (c) => {
    await c.query("select set_config('app.tenant',$1,true)", [tenant ?? '']);
    return fn(async (s, p) => (await c.query(s, p as any[])).rows as any[]);
  }) as any);
  const call = async (method: string, path: string, token?: string, body?: unknown) => {
    const r = await handle(new Request('http://x/api/v1/' + path, { method, headers: token ? { authorization: 'Bearer ' + token } : {}, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, body: await r.json() as any };
  };
  const reg = async (email: string) => (await call('POST', 'auth/register', undefined, { email, password: 'rahasia123', business: email })).body.token;
  const owner = await reg('a@x.id'), other = await reg('b@x.id');
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const post = async (p: string, b: unknown) => (await call('POST', p, owner, b)).body;
  const emp = await post('employees', { name: 'Sari', role: 'kasir', pin: '1234' });
  assert.equal(emp.pin_hash, undefined);
  const prod = await post('products', { name: 'Kopi', price: 20000 });
  const bean = await post('ingredients', { name: 'Biji kopi', unit: 'gram' });
  await call('PUT', `products/${prod.id}/recipe`, owner, { items: [{ ingredient_id: bean.id, qty: 18 }] });
  const device = (await post('devices', { outlet_id: outlet.id, name: 'Kasir 1' })).token;
  const at = new Date().toISOString(), orderId = id();
  const create = { id: id(), type: 'order.create', data: { id: orderId, employeeId: emp.id, receiptNo: 'K1-1', serviceBp: 500, taxBp: 1000, taxInclusive: false, roundTo: 100, at,
    items: [{ id: id(), productId: prod.id, name: 'Kopi', price: 20000, qty: 2 }] } };
  const send = async () => (await call('POST', 'sync/push', device, { ops: [create] })).body.results[0];
  assert.equal((await send()).status, 'applied');
  assert.equal((await send()).status, 'duplicate');
  const shiftId = id();
  assert.equal((await call('POST', 'sync/push', device, { ops: [{ id: id(), type: 'shift.open', data: { id: shiftId, employeeId: emp.id, openingCash: 0, at } }] })).body.results[0].ok, true);
  const pay = { id: id(), type: 'payment.add', data: { id: id(), orderId, shiftId, employeeId: emp.id, method: 'cash', amount: 46200, at } };
  assert.equal((await call('POST', 'sync/push', device, { ops: [pay] })).body.results[0].ok, true);
  await db.exec('reset role');
  const o = (await db.query<any>('select total,status from orders')).rows;
  assert.deepEqual(o, [{ total: 46200, status: 'paid' }]);
  await db.exec('set role pos_app');
  assert.equal((await call('GET', 'ingredients', owner)).body[0].stock, -36);
  // varian: harga, stok resep tambahan, dan void mengembalikan stok
  const group = await post('modifier-groups', { name: 'Ukuran', min_select: 1, max_select: 1 });
  const large = await post('modifiers', { group_id: group.id, name: 'Large', price: 5000 });
  await call('PUT', `products/${prod.id}/groups`, owner, { group_ids: [group.id] });
  await call('PUT', `modifiers/${large.id}/recipe`, owner, { items: [{ ingredient_id: bean.id, qty: 10 }] });
  const boss = await post('employees', { name: 'Bos', role: 'owner', pin: '9999' });
  const o2 = id(), item = id();
  const sync = async (type: string, data: object) => (await call('POST', 'sync/push', device, { ops: [{ id: id(), type, data }] })).body.results[0];
  assert.equal((await sync('order.create', { id: o2, employeeId: emp.id, receiptNo: 'K1-2', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: item, productId: prod.id, name: 'Kopi', price: 20000, qty: 1, modifiers: [{ modifierId: large.id, name: 'Large', price: 5000 }] }] })).ok, true);
  await db.exec('reset role');
  assert.equal((await db.query<any>('select total from orders where id=$1', [o2])).rows[0].total, 25000);
  await db.exec('set role pos_app');
  assert.equal((await call('GET', 'ingredients', owner)).body[0].stock, -64);
  assert.equal((await sync('item.void', { orderId: o2, itemId: item, reason: 'salah', approvedBy: boss.id, stock: 'return' })).ok, true);
  assert.equal((await call('GET', 'ingredients', owner)).body[0].stock, -36);
  assert.equal((await call('GET', 'products', other)).body.length, 0);
  assert.equal((await call('PUT', `products/${prod.id}`, other, { price: 1 })).status, 404);
  assert.equal((await call('GET', 'reports/shifts', device)).status, 403);
});
