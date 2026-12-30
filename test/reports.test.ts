import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('laporan harian dan rekap shift: total server, metode, selisih kas, isolasi tenant', async () => {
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
  const roti = await post('products', { name: 'Roti', price: 15000 });
  const device = (await post('devices', { outlet_id: outlet.id, name: 'K1' })).token;
  const op = (type: string, data: object) => ({ id: id(), type, data });
  const send = async (...ops: object[]) => {
    const res = await call('POST', 'sync/push', device, { ops });
    assert.ok(res.body.results.every((r: any) => r.ok), JSON.stringify(res.body));
  };
  const pushOp = async (type: string, data: object) =>
    (await call('POST', 'sync/push', device, { ops: [op(type, data)] })).body.results[0];

  const shift1 = id(), shift2 = id();
  const order1 = id(), order2 = id(), order3 = id(), order4 = id();
  const at = '2026-12-27T05:00:00Z'; // 12:00 WIB
  const itemVoid = id();
  await send(
    op('shift.open', { id: shift1, employeeId: kasir.id, openingCash: 100000, at: '2026-12-27T01:00:00Z' }),
    // order 1: service 5%, pajak 10% di luar harga, pembulatan 100, dibayar split tunai + QRIS
    op('order.create', {
      id: order1, employeeId: kasir.id, receiptNo: 'K1-1', serviceBp: 500, taxBp: 1000, taxInclusive: false, roundTo: 100, at,
      items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 2 }],
    }),
    op('payment.add', { id: id(), orderId: order1, shiftId: shift1, employeeId: kasir.id, method: 'cash', amount: 20000, at }),
    op('payment.add', { id: id(), orderId: order1, shiftId: shift1, employeeId: kasir.id, method: 'qris', amount: 26200, at }),
    // order 2: diskon 5.000, harga termasuk pajak 10%, satu item di-void
    op('order.create', {
      id: order2, employeeId: kasir.id, receiptNo: 'K1-2', serviceBp: 0, taxBp: 1000, taxInclusive: true, roundTo: 1, discount: 5000, discountApprovedBy: boss.id, at,
      items: [
        { id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 },
        { id: id(), productId: roti.id, name: 'Roti', price: 15000, qty: 2 },
        { id: itemVoid, productId: roti.id, name: 'Roti', price: 15000, qty: 1 },
      ],
    }),
    op('item.void', { orderId: order2, itemId: itemVoid, reason: 'salah input', approvedBy: boss.id, stock: 'discard' }),
    op('payment.add', { id: id(), orderId: order2, shiftId: shift1, employeeId: kasir.id, method: 'transfer', amount: 45000, at }),
    op('cash.in', { id: id(), shiftId: shift1, employeeId: kasir.id, amount: 50000, reason: 'tambah modal', at: '2026-12-27T02:00:00Z' }),
    op('cash.out', { id: id(), shiftId: shift1, employeeId: kasir.id, amount: 30000, reason: 'beli es batu', at: '2026-12-27T03:00:00Z' }),
    op('shift.close', { id: shift1, employeeId: kasir.id, countedCash: 139000, at: '2026-12-27T10:00:00Z' }),
    // shift malam masih berjalan, order baru dibayar sebagian
    op('shift.open', { id: shift2, employeeId: kasir.id, openingCash: 50000, at: '2026-12-27T12:00:00Z' }),
    op('order.create', {
      id: order3, employeeId: kasir.id, receiptNo: 'K1-3', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at: '2026-12-27T12:00:00Z',
      items: [{ id: id(), productId: roti.id, name: 'Roti', price: 15000, qty: 1 }],
    }),
    op('payment.add', { id: id(), orderId: order3, shiftId: shift2, employeeId: kasir.id, method: 'cash', amount: 5000, at: '2026-12-27T12:05:00Z' }),
    op('cash.in', { id: id(), shiftId: shift2, employeeId: kasir.id, amount: 10000, reason: '  tambah receh  ', at: '2026-12-27T12:10:00Z' }),
    op('cash.out', { id: id(), shiftId: shift2, employeeId: kasir.id, amount: 15000, reason: 'parkir', at: '2026-12-27T12:15:00Z' }),
    // penjualan tanggal 28 tidak boleh ikut laporan tanggal 27
    op('order.create', {
      id: order4, employeeId: kasir.id, receiptNo: 'K1-4', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at: '2026-12-28T02:55:00Z',
      items: [{ id: id(), productId: roti.id, name: 'Roti', price: 15000, qty: 1 }],
    }),
    op('payment.add', { id: id(), orderId: order4, employeeId: kasir.id, method: 'qris', amount: 15000, at: '2026-12-28T03:00:00Z' }),
  );

  const daily = (await call('GET', 'reports/daily?date=2026-12-27', owner)).body;
  assert.deepEqual(daily.summary, {
    subtotal: 90000, discount: 5000, service: 2000, tax: 8291, rounding: 0,
    gross_total: 91200, refund_total: 0, total: 91200, transactions: 2, items_sold: 5, avg_per_transaction: 45600,
  });
  assert.deepEqual(daily.hours, [{ hour: 12, transactions: 2, amount: 91200 }]);
  assert.deepEqual(daily.methods, [
    { method: 'transfer', count: 1, amount: 45000 },
    { method: 'qris', count: 1, amount: 26200 },
    { method: 'cash', count: 1, amount: 20000 },
  ]);
  assert.deepEqual(daily.top_products.map((p: any) => [p.name, p.qty, p.amount]), [['Kopi', 3, 60000], ['Roti', 2, 30000]]);

  const next = (await call('GET', 'reports/daily?date=2026-12-28', owner)).body;
  assert.equal(next.summary.total, 15000);
  assert.equal(next.summary.transactions, 1);
  assert.deepEqual(next.methods, [{ method: 'qris', count: 1, amount: 15000 }]);
  assert.deepEqual(next.hours, [{ hour: 10, transactions: 1, amount: 15000 }]);

  const report = (await call('GET', 'reports/shifts?from=2026-12-27&to=2026-12-27', owner)).body;
  assert.equal(report.shifts.length, 2);
  const [openShift, closedShift] = report.shifts;
  assert.equal(openShift.id, shift2);
  assert.equal(openShift.cashier_name, 'Sari');
  assert.equal(openShift.total_sales, 5000);
  assert.equal(openShift.cash_in, 10000);
  assert.equal(openShift.cash_out, 15000);
  assert.equal(openShift.expected_cash, 50000);
  assert.equal(openShift.counted_cash, null);
  assert.equal(openShift.difference, null);

  assert.equal(closedShift.id, shift1);
  assert.deepEqual({
    total: closedShift.total_sales, cash: closedShift.cash_sales, non: closedShift.non_cash_sales,
    cashIn: closedShift.cash_in, cashOut: closedShift.cash_out,
    pay: closedShift.payment_count, trx: closedShift.transaction_count,
    expected: closedShift.expected_cash, counted: closedShift.counted_cash, diff: closedShift.difference,
  }, { total: 91200, cash: 20000, non: 71200, cashIn: 50000, cashOut: 30000, pay: 3, trx: 2, expected: 140000, counted: 139000, diff: -1000 });

  assert.deepEqual(
    report.cash_movements.map((m: any) => [m.type, m.amount, m.reason, m.shift_id, m.cashier_name, m.outlet_name]),
    [
      ['out', 15000, 'parkir', shift2, 'Sari', 'Kafe A'],
      ['in', 10000, 'tambah receh', shift2, 'Sari', 'Kafe A'],
      ['out', 30000, 'beli es batu', shift1, 'Sari', 'Kafe A'],
      ['in', 50000, 'tambah modal', shift1, 'Sari', 'Kafe A'],
    ],
  );

  assert.deepEqual(report.totals, {
    shifts: 2, open: 1, total_sales: 96200, cash_sales: 25000, cash_in: 60000, cash_out: 45000,
    non_cash_sales: 71200, refund_total: 0, cash_refund: 0, difference: -1000,
  });

  // transaksi terbaru: hanya order lunas, urut pembayaran terakhir, split bill terbaca
  const recent = (await call('GET', 'orders/recent', owner)).body;
  assert.deepEqual(recent.map((r: any) => r.receipt_no), ['K1-4', 'K1-2', 'K1-1']);
  assert.deepEqual(recent[0], {
    id: order4, receipt_no: 'K1-4', paid_at: '2026-12-28T03:00:00.000Z',
    cashier_name: 'Sari', item_count: 1, total: 15000, methods: ['qris'],
  });
  assert.deepEqual(
    recent.slice(1).map((r: any) => [r.receipt_no, r.item_count, r.total, r.methods]),
    [['K1-2', 3, 45000, ['transfer']], ['K1-1', 2, 46200, ['qris', 'cash']]],
  );
  assert.equal((await call('GET', 'orders/recent?limit=1', owner)).body.length, 1);
  assert.equal((await call('GET', `orders/recent?outlet_id=${outlet.id}`, owner)).body.length, 3);
  assert.deepEqual((await call('GET', `orders/recent?outlet_id=${id()}`, owner)).body, []);
  assert.equal((await call('GET', 'orders/recent?limit=0', owner)).status, 400);
  assert.equal((await call('GET', 'orders/recent?limit=21', owner)).status, 400);
  assert.equal((await call('GET', 'orders/recent?limit=banyak', owner)).status, 400);
  assert.equal((await call('GET', `orders/recent?outlet_id=bukan-uuid`, owner)).status, 400);

  // perangkat dan tenant lain tidak bisa membuka laporan
  assert.equal((await call('GET', 'reports/daily?date=2026-12-27', device)).status, 403);
  assert.equal((await call('GET', 'reports/shifts?from=2026-12-27&to=2026-12-27', device)).status, 403);
  assert.equal((await call('GET', 'orders/recent', device)).status, 403);
  assert.deepEqual((await call('GET', 'orders/recent', other)).body, []);
  const otherDaily = (await call('GET', 'reports/daily?date=2026-12-27', other)).body;
  assert.equal(otherDaily.summary.total, 0);
  assert.deepEqual(otherDaily.methods, []);
  assert.deepEqual(otherDaily.top_products, []);
  const otherShifts = (await call('GET', 'reports/shifts?from=2026-12-27&to=2026-12-27', other)).body;
  assert.deepEqual(otherShifts.shifts, []);
  assert.deepEqual(otherShifts.cash_movements, []);
  assert.equal(otherShifts.totals.total_sales, 0);

  // kas masuk/keluar: hanya untuk shift berjalan milik outlet, nominal dan alasan divalidasi
  assert.equal((await pushOp('cash.in', { id: id(), shiftId: shift1, employeeId: kasir.id, amount: 1000, reason: 'telat', at })).error, 'shift sudah ditutup');
  assert.equal((await pushOp('cash.out', { id: id(), shiftId: shift2, employeeId: kasir.id, amount: 0, reason: 'x', at })).ok, false);
  assert.equal((await pushOp('cash.in', { id: id(), shiftId: shift2, employeeId: kasir.id, amount: 1000.5, reason: 'x', at })).ok, false);
  assert.equal((await pushOp('cash.out', { id: id(), shiftId: shift2, employeeId: kasir.id, amount: 1000, reason: '   ', at })).ok, false);
  assert.equal((await pushOp('cash.in', { id: id(), shiftId: id(), employeeId: kasir.id, amount: 1000, reason: 'x', at })).error, 'shift tidak ditemukan');

  // filter outlet juga membatasi mutasi kas
  const filteredShifts = (await call('GET', `reports/shifts?from=2026-12-27&to=2026-12-27&outlet_id=${outlet.id}`, owner)).body;
  assert.equal(filteredShifts.cash_movements.length, 4);
  assert.equal(filteredShifts.totals.cash_in, 60000);
  assert.equal((await call('GET', `reports/shifts?from=2026-12-27&to=2026-12-27&outlet_id=${id()}`, owner)).body.cash_movements.length, 0);

  // filter outlet
  const filtered = (await call('GET', `reports/daily?date=2026-12-27&outlet_id=${outlet.id}`, owner)).body;
  assert.equal(filtered.summary.total, 91200);
  assert.equal((await call('GET', `reports/daily?date=2026-12-27&outlet_id=${id()}`, owner)).body.summary.transactions, 0);

  // validasi parameter
  assert.equal((await call('GET', 'reports/daily', owner)).status, 400);
  assert.equal((await call('GET', 'reports/daily?date=2026-02-31', owner)).status, 400);
  assert.equal((await call('GET', 'reports/daily?date=2026-12-27&outlet_id=bukan-uuid', owner)).status, 400);
  assert.equal((await call('GET', 'reports/shifts?from=2026-12-27', owner)).status, 400);
  assert.equal((await call('GET', 'reports/shifts?from=2026-12-28&to=2026-12-27', owner)).status, 400);
  assert.equal((await call('GET', 'reports/shifts?from=2026-01-01&to=2026-12-31', owner)).status, 400);
  assert.equal((await call('GET', 'reports/lain', owner)).status, 404);
});
