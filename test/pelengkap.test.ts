import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('refund, void terbuang, jejak penyesuaian, bahan di sync/pull, dan masa langganan', async () => {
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
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const post = async (p: string, b: unknown) => (await call('POST', p, owner, b)).body;
  const kasir = await post('employees', { name: 'Sari', role: 'kasir', pin: '1234' });
  const boss = await post('employees', { name: 'Bos', role: 'owner', pin: '9999' });
  const kopi = await post('products', { name: 'Kopi', price: 20000 });
  const bean = await post('ingredients', { name: 'Biji kopi', unit: 'gram' });
  await call('PUT', `products/${kopi.id}/recipe`, owner, { items: [{ ingredient_id: bean.id, qty: 18 }] });
  const device = await post('devices', { outlet_id: outlet.id, name: 'K1' });
  const op = (type: string, data: object) => ({ id: id(), type, data });
  const push = async (...ops: object[]) => (await call('POST', 'sync/push', device.token, { ops })).body;
  const send = async (...ops: object[]) => {
    const res = await push(...ops);
    assert.ok(res.results.every((r: any) => r.ok), JSON.stringify(res));
  };
  const pushOp = async (type: string, data: object) => (await push(op(type, data))).results[0];
  const stock = async () => (await call('GET', 'ingredients', owner)).body[0].stock;

  // sync/pull untuk aplikasi kasir: bahan + stok, resep, dan info langganan
  const pull = (await call('GET', 'sync/pull', device.token)).body;
  assert.deepEqual(pull.ingredients, [{ id: bean.id, name: 'Biji kopi', unit: 'gram', min_qty: 0, active: true, stock: 0 }]);
  assert.deepEqual(pull.recipes, [{ product_id: kopi.id, ingredient_id: bean.id, qty: 18 }]);
  assert.equal(pull.modifierRecipes.length, 0);
  assert.equal(pull.subscription.state, 'active');
  assert.equal(pull.subscription.plan, 'kasir');
  assert.equal(pull.subscription.grace_days, 7);

  const at = '2026-12-20T05:00:00Z'; // 12:00 WIB
  const shift = id();
  await send(op('shift.open', { id: shift, employeeId: kasir.id, openingCash: 100000, at: '2026-12-20T01:00:00Z' }));

  // void terbuang: stok tetap terpotong, tetapi ada jejak void_return + void_discard (net nol)
  const oVoid = id(), itemVoid = id();
  await send(
    op('order.create', { id: oVoid, employeeId: kasir.id, receiptNo: 'K1-1', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
      items: [{ id: itemVoid, productId: kopi.id, name: 'Kopi', price: 20000, qty: 2 }] }),
  );
  assert.equal(await stock(), -36);
  await send(op('item.void', { orderId: oVoid, itemId: itemVoid, reason: 'salah input', approvedBy: boss.id, stock: 'discard', at: '2026-12-20T05:10:00Z' }));
  assert.equal(await stock(), -36);
  await db.exec('reset role');
  const moves = (await db.query<any>('select reason, qty from stock_movements where order_item_id=$1 order by id', [itemVoid])).rows;
  assert.deepEqual(moves, [{ reason: 'sale', qty: -36 }, { reason: 'void_return', qty: 36 }, { reason: 'void_discard', qty: -36 }]);
  const [voidedItem] = (await db.query<any>('select voided_by, void_reason, voided_at from order_items where id=$1', [itemVoid])).rows;
  assert.deepEqual(voidedItem, { voided_by: boss.id, void_reason: 'salah input', voided_at: new Date('2026-12-20T05:10:00Z') });
  await db.exec('set role pos_app');

  // order lunas untuk direfund
  const oRef = id(), oRefItem = id(), payShift = shift;
  await send(
    op('order.create', { id: oRef, employeeId: kasir.id, receiptNo: 'K1-2', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at: '2026-12-20T05:20:00Z',
      items: [{ id: oRefItem, productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }] }),
    op('payment.add', { id: id(), orderId: oRef, shiftId: payShift, employeeId: kasir.id, method: 'cash', amount: 20000, at: '2026-12-20T05:25:00Z' }),
  );
  assert.equal(await stock(), -54);

  // refund butuh owner aktif, hanya untuk order lunas, alasan wajib, dan sekali saja
  assert.equal((await pushOp('order.refund', { id: id(), orderId: oRef, employeeId: kasir.id, approvedBy: kasir.id, reason: 'salah order', method: 'cash', shiftId: shift, at: '2026-12-20T05:30:00Z' })).error, 'butuh persetujuan owner');
  assert.equal((await pushOp('order.refund', { id: id(), orderId: oRef, employeeId: kasir.id, approvedBy: boss.id, reason: '   ', method: 'cash', at })).ok, false);
  assert.equal((await pushOp('order.refund', { id: id(), orderId: oRef, employeeId: kasir.id, approvedBy: boss.id, reason: 'x', method: 'cash', shiftId: id(), at })).error, 'shift tidak ditemukan');
  assert.equal((await pushOp('order.refund', { id: id(), orderId: oRef, employeeId: kasir.id, approvedBy: boss.id, reason: 'x', method: 'cash', at })).error, 'refund tunai wajib memakai shiftId');
  assert.equal((await pushOp('order.refund', { id: id(), orderId: oVoid, employeeId: kasir.id, approvedBy: boss.id, reason: 'x', method: 'cash', at })).error, 'hanya order lunas yang bisa direfund');
  const refundId = id();
  await send(op('order.refund', { id: refundId, orderId: oRef, employeeId: kasir.id, approvedBy: boss.id, reason: 'salah order', method: 'cash', shiftId: shift, stock: 'return', at: '2026-12-20T05:30:00Z' }));
  assert.equal(await stock(), -36); // stok dikembalikan
  assert.equal((await pushOp('order.refund', { id: id(), orderId: oRef, employeeId: kasir.id, approvedBy: boss.id, reason: 'lagi', method: 'cash', at })).error, 'hanya order lunas yang bisa direfund');
  assert.equal((await pushOp('payment.add', { id: id(), orderId: oRef, shiftId: shift, employeeId: kasir.id, method: 'cash', amount: 1000, at })).error, 'order sudah direfund');

  // order lainnya tetap lunas
  const oPaid = id();
  await send(op('order.create', { id: oPaid, employeeId: kasir.id, receiptNo: 'K1-3', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at: '2026-12-20T06:00:00Z',
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }] }),
  );
  await send(op('payment.add', { id: id(), orderId: oPaid, shiftId: shift, employeeId: kasir.id, method: 'qris', amount: 20000, at: '2026-12-20T06:05:00Z' }));

  // laporan harian: order refund tetap dihitung pada tanggal penjualan, refund dikurangkan pada tanggal refund
  const daily = (await call('GET', 'reports/daily?date=2026-12-20', owner)).body;
  assert.equal(daily.summary.gross_total, 40000);
  assert.equal(daily.summary.refund_total, 20000);
  assert.equal(daily.summary.total, 20000);
  assert.equal(daily.summary.transactions, 2);
  assert.equal(daily.summary.items_sold, 2);
  assert.deepEqual(daily.methods, [
    { method: 'cash', count: 1, amount: 20000 },
    { method: 'qris', count: 1, amount: 20000 },
  ]);
  assert.deepEqual(daily.refunds.map((r: any) => [r.receipt_no, r.amount, r.method, r.reason, r.employee_name, r.approved_by_name]),
    [['K1-2', 20000, 'cash', 'salah order', 'Sari', 'Bos']]);
  assert.deepEqual((await call('GET', 'orders/recent', owner)).body.map((r: any) => r.receipt_no), ['K1-3']);

  // rekap shift: kas seharusnya dikurangi refund tunai (bukan non-tunai)
  const shifts = (await call('GET', 'reports/shifts?from=2026-12-20&to=2026-12-20', owner)).body;
  const s = shifts.shifts[0];
  assert.equal(s.id, shift);
  assert.equal(s.total_sales, 40000);
  assert.equal(s.refund_total, 20000);
  assert.equal(s.cash_refund, 20000);
  assert.equal(s.expected_cash, 100000 + 20000 + 0 - 0 - 20000);
  assert.equal(shifts.totals.refund_total, 20000);
  assert.equal(shifts.totals.cash_refund, 20000);

  // jejak void, diskon & refund
  const adj = (await call('GET', 'reports/adjustments?from=2026-12-20&to=2026-12-20', owner)).body;
  assert.deepEqual(adj.totals, { void_count: 1, void_amount: 40000, discount_count: 0, discount_amount: 0, refund_count: 1, refund_amount: 20000 });
  assert.deepEqual(adj.voids.map((v: any) => [v.receipt_no, v.name, v.qty, v.price, v.amount, v.reason, v.cashier_name, v.voided_by_name, v.outlet_name]),
    [['K1-1', 'Kopi', 2, 20000, 40000, 'salah input', 'Sari', 'Bos', 'Kafe A']]);
  assert.equal(adj.voids[0].voided_at, '2026-12-20T05:10:00.000Z');
  assert.deepEqual(adj.refunds.map((r: any) => [r.id, r.order_id, r.receipt_no, r.amount, r.method, r.stock, r.reason, r.employee_name, r.approved_by_name]),
    [[refundId, oRef, 'K1-2', 20000, 'cash', 'return', 'salah order', 'Sari', 'Bos']]);
  assert.equal((await call('GET', 'reports/adjustments?from=2026-12-20&to=2026-12-20', device.token)).status, 403);
  assert.equal((await call('GET', 'reports/adjustments?from=2026-12-20', owner)).status, 400);
  assert.equal((await call('GET', 'reports/adjustments?from=2026-12-20&to=2026-12-20&outlet_id=bukan-uuid', owner)).status, 400);
  const otherAdj = (await call('GET', 'reports/adjustments?from=2026-12-20&to=2026-12-20', other)).body;
  assert.deepEqual(otherAdj.voids, []);
  assert.deepEqual(otherAdj.refunds, []);
  assert.equal(otherAdj.totals.void_count, 0);

  // langganan: status owner, dan masa tenggang 7 hari sebelum sinkron ditolak
  const sub = (await call('GET', 'subscription', owner)).body;
  assert.equal(sub.plan, 'kasir');
  assert.equal(sub.state, 'active');
  assert.equal(sub.grace_days, 7);
  assert.equal((await call('GET', 'subscription', device.token)).status, 403);
  assert.equal((await call('GET', 'subscription')).status, 401);

  const setUntil = async (expr: string) => {
    await db.exec('reset role');
    await db.exec(`update tenants set subscription_until = ${expr} where name = 'Kafe A'`);
    await db.exec('set role pos_app');
  };
  await setUntil("now() - interval '2 days'");
  assert.equal((await call('GET', 'subscription', owner)).body.state, 'grace');
  assert.equal((await call('GET', 'sync/pull', device.token)).body.subscription.state, 'grace');
  assert.equal((await pushOp('order.create', { id: id(), employeeId: kasir.id, receiptNo: 'K1-9', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }] })).ok, true);

  await setUntil("now() - interval '8 days'");
  assert.equal((await call('GET', 'subscription', owner)).body.state, 'expired');
  const blocked = await push(op('order.create', { id: id(), employeeId: kasir.id, receiptNo: 'K1-10', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }] }));
  assert.equal(blocked.error, 'masa langganan sudah berakhir; hubungi pemilik untuk memperpanjang');
});
