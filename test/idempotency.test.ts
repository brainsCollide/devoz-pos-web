import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('idempotensi: hash payload kanonis, konflik payload, bersamaan, retry, dan gagal lalu ulang', async () => {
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
  const owner = (await call('POST', 'auth/register', undefined, { email: 'a@x.id', password: 'rahasia123', business: 'Kafe A' })).body.token;
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const post = async (p: string, b: unknown) => (await call('POST', p, owner, b)).body;
  const kasir = await post('employees', { name: 'Sari', role: 'kasir', pin: '1234' });
  const kopi = await post('products', { name: 'Kopi', price: 20000 });
  const device = (await post('devices', { outlet_id: outlet.id, name: 'Kasir 1' })).token;
  const at = '2026-12-29T03:00:00Z';
  const push = async (op: object) => (await call('POST', 'sync/push', device, { ops: [op] })).body.results[0];

  const orderData = (orderId: string, itemId: string, extra: object = {}) => ({
    id: orderId, employeeId: kasir.id, receiptNo: 'K1-' + orderId.slice(0, 8),
    serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: itemId, productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }],
    ...extra,
  });

  // Payload identik dengan UUID sama: duplicate aman
  const op1Id = id(), order1 = id();
  const op1 = { id: op1Id, type: 'order.create', data: orderData(order1, id()) };
  assert.equal((await push(op1)).status, 'applied');
  assert.equal((await push(op1)).status, 'duplicate');
  await db.exec('reset role');
  assert.equal((await db.query<any>('select count(*)::int as n from orders where id=$1', [order1])).rows[0].n, 1);
  const storedHash = (await db.query<any>('select payload_hash from sync_ops where op_id=$1', [op1Id])).rows[0].payload_hash;
  assert.equal(typeof storedHash, 'string');
  assert.equal(storedHash.length, 64);
  await db.exec('set role pos_app');

  // Urutan properti JSON berbeda tetapi konten identik: tetap duplicate
  const op2Id = id(), order2 = id(), item2 = id();
  const data2 = orderData(order2, item2, { receiptNo: 'K1-ORD2' });
  const op2 = { id: op2Id, type: 'order.create', data: data2 };
  assert.equal((await push(op2)).status, 'applied');
  const reordered = {
    data: {
      items: [{ qty: 1, price: 20000, name: 'Kopi', productId: kopi.id, id: item2 }],
      at, roundTo: 1, taxInclusive: false, taxBp: 0, serviceBp: 0,
      receiptNo: 'K1-ORD2', employeeId: kasir.id, id: order2,
    },
    type: 'order.create',
    id: op2Id,
  };
  assert.equal((await push(reordered)).status, 'duplicate');
  await db.exec('reset role');
  assert.equal((await db.query<any>('select count(*)::int as n from orders where id=$1', [order2])).rows[0].n, 1);
  await db.exec('set role pos_app');

  // Payload berbeda dengan UUID sama: konflik jelas dan operasi pertama tetap utuh
  const op3Id = id(), order3 = id();
  const base3 = orderData(order3, id(), { receiptNo: 'K1-ORD3' });
  assert.equal((await push({ id: op3Id, type: 'order.create', data: base3 })).status, 'applied');
  const conflict = await push({ id: op3Id, type: 'order.create', data: { ...base3, receiptNo: 'K1-LAIN' } });
  assert.equal(conflict.ok, false);
  assert.match(conflict.error, /konflik|payload/);
  assert.equal(conflict.retry, false);
  // UUID sama untuk jenis operasi berbeda juga konflik
  const typeConflict = await push({ id: op3Id, type: 'shift.open', data: { id: id(), employeeId: kasir.id, openingCash: 0, at } });
  assert.equal(typeConflict.ok, false);
  assert.match(typeConflict.error, /konflik|payload/);
  await db.exec('reset role');
  assert.deepEqual((await db.query<any>('select receipt_no from orders where id=$1', [order3])).rows, [{ receipt_no: 'K1-ORD3' }]);
  assert.equal((await db.query<any>('select count(*)::int as n from shifts')).rows[0].n, 0);
  await db.exec('set role pos_app');

  // Dua request bersamaan dengan UUID sama: satu diterapkan, satu duplicate
  const op4Id = id(), order4 = id();
  const op4 = { id: op4Id, type: 'order.create', data: orderData(order4, id(), { receiptNo: 'K1-ORD4' }) };
  const [c1, c2] = await Promise.all([
    call('POST', 'sync/push', device, { ops: [op4] }),
    call('POST', 'sync/push', device, { ops: [op4] }),
  ]);
  const both = [c1.body.results[0], c2.body.results[0]];
  assert.ok(both.every((r) => r.ok), JSON.stringify(both));
  assert.deepEqual(both.map((r) => r.status).sort(), ['applied', 'duplicate']);
  await db.exec('reset role');
  assert.equal((await db.query<any>('select count(*)::int as n from orders where id=$1', [order4])).rows[0].n, 1);
  assert.equal((await db.query<any>('select count(*)::int as n from sync_ops where op_id=$1', [op4Id])).rows[0].n, 1);
  await db.exec('set role pos_app');

  // Retry setelah koneksi terputus: ulang op yang sudah sukses tidak mengubah data
  const op5Id = id(), order5 = id();
  const op5 = { id: op5Id, type: 'order.create', data: orderData(order5, id(), { receiptNo: 'K1-ORD5' }) };
  assert.equal((await push(op5)).status, 'applied');
  assert.equal((await push(op5)).status, 'duplicate');
  await db.exec('reset role');
  assert.equal((await db.query<any>('select count(*)::int as n from orders where id=$1', [order5])).rows[0].n, 1);
  await db.exec('set role pos_app');

  // Operasi gagal lalu dicoba kembali dengan UUID sama: gagal tidak tercatat, perbaikan diterapkan
  const opFailId = id(), order6 = id();
  const bad = { id: opFailId, type: 'order.create', data: orderData(order6, id(), { receiptNo: 'K1-ORD6', tableId: id() }) };
  const failed = await push(bad);
  assert.equal(failed.ok, false);
  await db.exec('reset role');
  assert.equal((await db.query<any>('select count(*)::int as n from sync_ops where op_id=$1', [opFailId])).rows[0].n, 0);
  assert.equal((await db.query<any>('select count(*)::int as n from orders where id=$1', [order6])).rows[0].n, 0);
  await db.exec('set role pos_app');
  const fixed = { id: opFailId, type: 'order.create', data: orderData(order6, id(), { receiptNo: 'K1-ORD6' }) };
  assert.equal((await push(fixed)).status, 'applied');
  assert.equal((await push(fixed)).status, 'duplicate');
  // Setelah sukses, UUID tersebut terikat ke payload perbaikan
  const changed = await push({ id: opFailId, type: 'order.create', data: orderData(order6, id(), { receiptNo: 'K1-ORD6-BARU' }) });
  assert.equal(changed.ok, false);
  assert.match(changed.error, /konflik|payload/);

  // Baris lama tanpa hash tetap kompatibel: retry pertama mengikat hash payload
  await db.exec('reset role');
  const tenantId = (await db.query<any>("select tenant_id from users where email='a@x.id'")).rows[0].tenant_id;
  const legacyId = id();
  await db.query('insert into sync_ops(tenant_id,op_id) values($1,$2)', [tenantId, legacyId]);
  await db.exec('set role pos_app');
  const legacyOp = { id: legacyId, type: 'order.create', data: orderData(id(), id(), { receiptNo: 'K1-LEGACY' }) };
  assert.equal((await push(legacyOp)).status, 'duplicate');
  const legacyConflict = await push({ id: legacyId, type: 'order.create', data: orderData(id(), id(), { receiptNo: 'K1-LEGACY-2' }) });
  assert.equal(legacyConflict.ok, false);
  assert.match(legacyConflict.error, /konflik|payload/);
});
