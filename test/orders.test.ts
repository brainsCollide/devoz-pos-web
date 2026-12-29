import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('order: tipe layanan, persetujuan diskon owner, perangkat pembuat tercatat', async () => {
  process.env.AUTH_SECRET = 'x'.repeat(40);
  const db = new PGlite();
  const sql = (f: string) => readFile('db/' + f, 'utf8');
  await db.exec(await sql('schema.sql'));
  await db.exec('create role pos_app;' + await sql('grants.sql') + await sql('002_security.sql') + await sql('004_order_attribution.sql') + await sql('006_roles_payments.sql') + 'set role pos_app;');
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
  const boss = await post('employees', { name: 'Bos', role: 'owner', pin: '9999' });
  const table = await post('tables', { outlet_id: outlet.id, name: 'Meja 1' });
  const prod = await post('products', { name: 'Kopi', price: 20000 });
  const device = await post('devices', { outlet_id: outlet.id, name: 'Kasir 1' });
  const push = async (type: string, data: object) =>
    (await call('POST', 'sync/push', device.token, { ops: [{ id: id(), type, data }] })).body.results[0];
  const at = new Date().toISOString();
  const order = (extra: object = {}) => ({
    id: id(), employeeId: kasir.id, receiptNo: 'K1-1', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: id(), productId: prod.id, name: 'Kopi', price: 20000, qty: 1 }],
    ...extra,
  });

  // takeaway tidak boleh memakai meja
  assert.equal((await push('order.create', order({ orderType: 'takeaway', tableId: table.id }))).ok, false);
  assert.equal((await push('order.create', order({ orderType: 'bawa_pulang' }))).ok, false);

  // diskon wajib disetujui owner aktif
  assert.equal((await push('order.create', order({ discount: 5000 }))).ok, false);
  assert.equal((await push('order.create', order({ discount: 5000, discountApprovedBy: kasir.id }))).ok, false);
  assert.equal((await push('order.create', order({ discount: -1 }))).ok, false);

  // dine-in dengan meja dan diskon owner: total server, jejak, dan perangkat tersimpan
  const oId = id();
  const dineIn = await push('order.create', order({ id: oId, orderType: 'dine_in', tableId: table.id, discount: 5000, discountApprovedBy: boss.id }));
  assert.equal(dineIn.ok, true, JSON.stringify(dineIn));

  // takeaway tanpa meja diterima
  const oTake = id();
  assert.equal((await push('order.create', order({ id: oTake, receiptNo: 'K1-2', orderType: 'takeaway' }))).ok, true);

  // shift, kas masuk, dan pembayaran mencatat perangkat
  const shiftId = id();
  assert.equal((await push('shift.open', { id: shiftId, employeeId: kasir.id, openingCash: 100000, at })).ok, true);
  const cashId = id();
  assert.equal((await push('cash.in', { id: cashId, shiftId, employeeId: kasir.id, amount: 20000, reason: 'modal tambahan', at })).ok, true);
  const payId = id();
  assert.equal((await push('payment.add', { id: payId, orderId: oId, shiftId, employeeId: kasir.id, method: 'cash', amount: 15000, at })).ok, true);

  await db.exec('reset role');
  const rows = (await db.query<any>(`select 'order' as src, id, device_id from orders
    union all select 'shift', id, device_id from shifts
    union all select 'payment', id, device_id from payments
    union all select 'cash', id, device_id from cash_movements`)).rows;
  assert.equal(rows.length, 5);
  assert.ok(rows.every((r) => r.device_id === device.id));
  const [o] = (await db.query<any>('select order_type, discount, discount_approved_by, total from orders where id=$1', [oId])).rows;
  assert.deepEqual(o, { order_type: 'dine_in', discount: 5000, discount_approved_by: boss.id, total: 15000 });
  const [t] = (await db.query<any>('select order_type, discount_approved_by, table_id from orders where id=$1', [oTake])).rows;
  assert.deepEqual(t, { order_type: 'takeaway', discount_approved_by: null, table_id: null });
});
