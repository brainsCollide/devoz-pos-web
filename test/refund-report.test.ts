import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('refund: omzet tanggal penjualan tetap, refund dikurangkan pada tanggal refund, refund tunai wajib shift', async () => {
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
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const post = async (p: string, b: unknown) => (await call('POST', p, owner, b)).body;

  const kasir = await post('employees', { name: 'Sari', role: 'kasir', pin: '1234' });
  const boss = await post('employees', { name: 'Bos', role: 'owner', pin: '9999' });
  const kopi = await post('products', { name: 'Kopi', price: 20000 });
  const roti = await post('products', { name: 'Roti', price: 15000 });
  const device = (await post('devices', { outlet_id: outlet.id, name: 'K1' })).token;
  const op = (type: string, data: object) => ({ id: id(), type, data });
  const pushOp = async (type: string, data: object) =>
    (await call('POST', 'sync/push', device, { ops: [op(type, data)] })).body.results[0];
  const send = async (...ops: object[]) => {
    const res = await call('POST', 'sync/push', device, { ops });
    assert.ok(res.body.results.every((r: any) => r.ok), JSON.stringify(res.body));
  };

  // hari 1 (20 Des): shift pagi + penjualan tunai 20.000
  const shift1 = id(), shift2 = id();
  const order1 = id();
  await send(
    op('shift.open', { id: shift1, employeeId: kasir.id, openingCash: 100000, at: '2026-12-20T01:00:00Z' }),
    op('order.create', {
      id: order1, employeeId: kasir.id, receiptNo: 'K1-1', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at: '2026-12-20T05:00:00Z',
      items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }],
    }),
    op('payment.add', { id: id(), orderId: order1, shiftId: shift1, employeeId: kasir.id, method: 'cash', amount: 20000, at: '2026-12-20T05:05:00Z' }),
  );
  // hari 2 (21 Des): shift kemarin ditutup dulu (satu shift terbuka per perangkat), lalu shift baru dibuka
  await send(
    op('shift.close', { id: shift1, employeeId: kasir.id, countedCash: 120000, at: '2026-12-20T10:00:00Z' }),
    op('shift.open', { id: shift2, employeeId: kasir.id, openingCash: 50000, at: '2026-12-21T01:00:00Z' }),
  );
  await send(
    op('order.refund', { id: id(), orderId: order1, employeeId: kasir.id, approvedBy: boss.id, reason: 'salah order', method: 'cash', shiftId: shift2, at: '2026-12-21T05:00:00Z' }),
  );

  // tanggal penjualan: omzet tetap, tanpa refund
  const saleDay = (await call('GET', 'reports/daily?date=2026-12-20', owner)).body;
  assert.deepEqual(saleDay.summary, {
    subtotal: 20000, discount: 0, service: 0, tax: 0, rounding: 0,
    gross_total: 20000, refund_total: 0, total: 20000,
    transactions: 1, items_sold: 1, avg_per_transaction: 20000,
  });
  assert.deepEqual(saleDay.methods, [{ method: 'cash', count: 1, amount: 20000 }]);
  assert.deepEqual(saleDay.top_products.map((p: any) => [p.name, p.qty, p.amount]), [['Kopi', 1, 20000]]);
  assert.deepEqual(saleDay.hours, [{ hour: 12, transactions: 1, amount: 20000 }]);
  assert.deepEqual(saleDay.refunds, []);

  // tanggal refund: tidak ada penjualan, refund dikurangkan dari total
  const refundDay = (await call('GET', 'reports/daily?date=2026-12-21', owner)).body;
  assert.deepEqual(refundDay.summary, {
    subtotal: 0, discount: 0, service: 0, tax: 0, rounding: 0,
    gross_total: 0, refund_total: 20000, total: -20000,
    transactions: 0, items_sold: 0, avg_per_transaction: 0,
  });
  assert.deepEqual(refundDay.methods, []);
  assert.deepEqual(refundDay.top_products, []);
  assert.deepEqual(refundDay.hours, []);
  assert.deepEqual(refundDay.refunds.map((r: any) => [r.receipt_no, r.amount, r.method, r.reason, r.employee_name, r.approved_by_name]),
    [['K1-1', 20000, 'cash', 'salah order', 'Sari', 'Bos']]);

  // rekap shift: shift penjualan tidak terpotong, shift refund tunai yang menanggung pengurangan kas
  const shifts = (await call('GET', 'reports/shifts?from=2026-12-20&to=2026-12-21', owner)).body;
  assert.deepEqual(shifts.shifts.map((s: any) => s.id), [shift2, shift1]);
  const [refundShift, saleShift] = shifts.shifts;
  assert.equal(saleShift.total_sales, 20000);
  assert.equal(saleShift.cash_sales, 20000);
  assert.equal(saleShift.refund_total, 0);
  assert.equal(saleShift.cash_refund, 0);
  assert.equal(saleShift.expected_cash, 120000);
  assert.equal(refundShift.total_sales, 0);
  assert.equal(refundShift.cash_sales, 0);
  assert.equal(refundShift.refund_total, 20000);
  assert.equal(refundShift.cash_refund, 20000);
  assert.equal(refundShift.expected_cash, 30000);
  assert.deepEqual(shifts.totals, {
    shifts: 2, open: 1, total_sales: 20000, cash_sales: 20000, cash_in: 0, cash_out: 0,
    non_cash_sales: 0, refund_total: 20000, cash_refund: 20000, difference: 0,
  });

  // refund tunai tanpa shiftId ditolak; refund non-tunai boleh tanpa shiftId
  const order2 = id();
  await send(
    op('order.create', {
      id: order2, employeeId: kasir.id, receiptNo: 'K1-2', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at: '2026-12-22T03:00:00Z',
      items: [{ id: id(), productId: roti.id, name: 'Roti', price: 15000, qty: 1 }],
    }),
    op('payment.add', { id: id(), orderId: order2, employeeId: kasir.id, method: 'qris', amount: 15000, at: '2026-12-22T03:05:00Z' }),
  );
  assert.equal(
    (await pushOp('order.refund', { id: id(), orderId: order2, employeeId: kasir.id, approvedBy: boss.id, reason: 'salah order', method: 'cash', at: '2026-12-22T03:10:00Z' })).error,
    'refund tunai wajib memakai shiftId',
  );
  await send(
    op('order.refund', { id: id(), orderId: order2, employeeId: kasir.id, approvedBy: boss.id, reason: 'salah order', method: 'qris', at: '2026-12-22T03:10:00Z' }),
  );
  const thirdDay = (await call('GET', 'reports/daily?date=2026-12-22', owner)).body;
  assert.equal(thirdDay.summary.gross_total, 15000);
  assert.equal(thirdDay.summary.refund_total, 15000);
  assert.equal(thirdDay.summary.total, 0);
  assert.equal(thirdDay.summary.transactions, 1);
  assert.deepEqual(thirdDay.refunds.map((r: any) => [r.receipt_no, r.amount, r.method]), [['K1-2', 15000, 'qris']]);
});
