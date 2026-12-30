import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('perlu ditinjau dan pengaman transaksi: bayar tertahan, pelaku item, satu shift, harga/varian, meja outlet', async () => {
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
  const reg = async (email: string) => (await call('POST', 'auth/register', undefined, { email, password: 'rahasia123', business: 'Kafe ' + email })).body.token;
  const owner = await reg('a@x.id'), other = await reg('b@x.id');
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const post = async (p: string, b: unknown) => (await call('POST', p, owner, b)).body;

  await db.exec('reset role');
  const tenantId = (await db.query<any>("select tenant_id from users where email='a@x.id'")).rows[0].tenant_id;
  const outlet2 = id();
  await db.query('insert into outlets(tenant_id,id,name) values($1,$2,$3)', [tenantId, outlet2, 'Outlet Dua']);
  await db.exec('set role pos_app');

  const kasir = await post('employees', { name: 'Sari', role: 'kasir', pin: '1234' });
  const pelayan = await post('employees', { name: 'Budi', role: 'pelayan', pin: '2345' });
  const boss = await post('employees', { name: 'Bos', role: 'owner', pin: '9999' });
  const kopi = await post('products', { name: 'Kopi', price: 20000 });
  const table1 = await post('tables', { outlet_id: outlet.id, name: 'Meja 1' });
  const table2 = await post('tables', { outlet_id: outlet2, name: 'Meja Luar' });
  const dev1 = await post('devices', { outlet_id: outlet.id, name: 'Kasir 1' });
  const dev2 = await post('devices', { outlet_id: outlet.id, name: 'Kasir 2' });
  const device = dev1.token;
  const pushOn = async (token: string, type: string, data: object) =>
    (await call('POST', 'sync/push', token, { ops: [{ id: id(), type, data }] })).body.results[0];
  const push = (type: string, data: object) => pushOn(device, type, data);
  const at = '2026-12-29T03:00:00Z';
  const orderData = (extra: object = {}) => ({
    id: id(), employeeId: kasir.id, receiptNo: 'K1-' + id().slice(0, 8), serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }],
    ...extra,
  });

  // 6. meja harus milik outlet perangkat
  const wrongTable = await push('order.create', orderData({ tableId: table2.id }));
  assert.equal(wrongTable.ok, false);
  assert.equal(wrongTable.error, 'meja tidak ditemukan di outlet perangkat');

  // 3. order.create dan order.add_items mencatat pelaku; add_items wajib karyawan aktif
  const orderActor = id(), itemCreate = id(), itemAdd = id();
  assert.equal((await push('order.create', orderData({
    id: orderActor, tableId: table1.id,
    items: [{ id: itemCreate, productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }],
  }))).ok, true);
  const addItem = { id: itemAdd, productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 };
  assert.equal((await push('order.add_items', { orderId: orderActor, items: [addItem] })).ok, false);
  assert.equal((await push('order.add_items', { orderId: orderActor, employeeId: id(), items: [addItem] })).ok, false);
  assert.equal((await push('order.add_items', { orderId: orderActor, employeeId: pelayan.id, items: [addItem] })).ok, true);

  // 4. satu shift terbuka per perangkat
  const shift1 = id(), shift2 = id(), shiftOther = id();
  assert.equal((await push('shift.open', { id: shift1, employeeId: kasir.id, openingCash: 100000, at })).ok, true);
  const secondOpen = await push('shift.open', { id: shift2, employeeId: kasir.id, openingCash: 50000, at });
  assert.equal(secondOpen.ok, false);
  assert.equal(secondOpen.error, 'masih ada shift terbuka di perangkat ini');
  // perangkat lain di outlet yang sama boleh punya shift terbuka sendiri
  assert.equal((await pushOn(dev2.token, 'shift.open', { id: shiftOther, employeeId: kasir.id, openingCash: 0, at })).ok, true);
  assert.equal((await push('shift.close', { id: shift1, employeeId: kasir.id, countedCash: 100000, at })).ok, true);
  assert.equal((await push('shift.open', { id: shift2, employeeId: kasir.id, openingCash: 50000, at })).ok, true);
  // index unik tetap menolak shift terbuka kedua di level database
  await db.exec('reset role');
  await assert.rejects(
    db.query('insert into shifts(tenant_id,id,outlet_id,device_id,opened_by,opening_cash,opened_at) values($1,$2,$3,$4,$5,0,now())',
      [tenantId, id(), outlet.id, dev1.id, kasir.id]),
    /shifts_open_device_uidx|duplicate key/,
  );
  await db.exec('set role pos_app');

  // 1. pembayaran yang sudah diterima tidak hilang walau order lunas/batal/refund atau shift tutup
  const orderPaid = id(), orderVoid = id(), orderVoidItem = id(), orderClosedShift = id(), orderRefund = id();
  assert.equal((await push('order.create', orderData({ id: orderPaid, receiptNo: 'K1-PAID', tableId: table1.id }))).ok, true);
  assert.equal((await push('payment.add', { id: id(), orderId: orderPaid, shiftId: shift2, employeeId: kasir.id, method: 'cash', amount: 20000, at: '2026-12-29T03:05:00Z' })).ok, true);
  // order sudah lunas
  assert.equal((await push('payment.add', { id: id(), orderId: orderPaid, shiftId: shift2, employeeId: kasir.id, method: 'cash', amount: 1000, at: '2026-12-29T03:06:00Z' })).ok, true);
  // order sudah dibatalkan
  assert.equal((await push('order.create', orderData({ id: orderVoid, receiptNo: 'K1-VOID', items: [{ id: orderVoidItem, productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }] }))).ok, true);
  assert.equal((await push('item.void', { orderId: orderVoid, itemId: orderVoidItem, reason: 'salah input', approvedBy: boss.id, stock: 'discard', at })).ok, true);
  assert.equal((await push('payment.add', { id: id(), orderId: orderVoid, shiftId: shift2, employeeId: kasir.id, method: 'cash', amount: 20000, at })).ok, true);
  // shift sudah ditutup
  assert.equal((await push('order.create', orderData({ id: orderClosedShift, receiptNo: 'K1-CLOSED' }))).ok, true);
  assert.equal((await push('payment.add', { id: id(), orderId: orderClosedShift, shiftId: shift1, employeeId: kasir.id, method: 'cash', amount: 20000, at })).ok, true);
  // order sudah direfund
  assert.equal((await push('order.create', orderData({ id: orderRefund, receiptNo: 'K1-REFUND' }))).ok, true);
  assert.equal((await push('payment.add', { id: id(), orderId: orderRefund, shiftId: shift2, employeeId: kasir.id, method: 'qris', amount: 20000, at: '2026-12-29T03:20:00Z' })).ok, true);
  assert.equal((await push('order.refund', { id: id(), orderId: orderRefund, employeeId: kasir.id, approvedBy: boss.id, reason: 'salah order', method: 'qris', at: '2026-12-29T03:30:00Z' })).ok, true);
  assert.equal((await push('payment.add', { id: id(), orderId: orderRefund, shiftId: shift2, employeeId: kasir.id, method: 'cash', amount: 5000, at: '2026-12-29T03:31:00Z' })).ok, true);

  // 5. varian/modifier tidak valid ditolak; harga dasar beda dari menu tetap diterima dengan tanda untuk ditinjau
  const group = await post('modifier-groups', { name: 'Ukuran', min_select: 1, max_select: 1 });
  const large = await post('modifiers', { group_id: group.id, name: 'Large', price: 5000 });
  const small = await post('modifiers', { group_id: group.id, name: 'Small', price: 0 });
  await call('PUT', `products/${kopi.id}/groups`, owner, { group_ids: [group.id] });
  const teh = await post('products', { name: 'Teh', price: 10000 });
  const baseOrder = { employeeId: kasir.id, serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at };

  const orderBadPrice = id();
  assert.equal((await push('order.create', { ...baseOrder, id: orderBadPrice, receiptNo: 'K1-BADPRICE',
    items: [{ id: id(), productId: teh.id, name: 'Teh', price: 8000, qty: 1 }] })).ok, true);
  const orderBadVariant = id();
  assert.equal((await push('order.create', { ...baseOrder, id: orderBadVariant, receiptNo: 'K1-BADVAR',
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1,
      modifiers: [{ modifierId: large.id, name: 'Large', price: 5000 }, { modifierId: small.id, name: 'Small', price: 0 }] }] })).ok, false);
  const orderBadModPrice = id();
  assert.equal((await push('order.create', { ...baseOrder, id: orderBadModPrice, receiptNo: 'K1-BADMOD',
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1,
      modifiers: [{ modifierId: large.id, name: 'Large', price: 6000 }] }] })).ok, false);
  const orderValidVariant = id();
  assert.equal((await push('order.create', { ...baseOrder, id: orderValidVariant, receiptNo: 'K1-OKVAR',
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1,
      modifiers: [{ modifierId: large.id, name: 'Large', price: 5000 }] }] })).ok, true);

  await db.exec('reset role');
  const actors = (await db.query<any>('select id, added_by from order_items where id = any($1::uuid[])', [[itemCreate, itemAdd]])).rows;
  assert.deepEqual(
    Object.fromEntries(actors.map((r) => [r.id, r.added_by])),
    { [itemCreate]: kasir.id, [itemAdd]: pelayan.id },
  );
  const orderRows = (await db.query<any>('select id, status, review_flags from orders where id = any($1::uuid[]) order by id', [[orderPaid, orderVoid, orderClosedShift, orderRefund]])).rows;
  const statusById = Object.fromEntries(orderRows.map((r) => [r.id, r.status]));
  assert.deepEqual(statusById, { [orderPaid]: 'paid', [orderVoid]: 'void', [orderClosedShift]: 'open', [orderRefund]: 'refunded' });
  const flagRows = (await db.query<any>('select id, review_flags from orders where id = any($1::uuid[])', [[orderBadPrice, orderValidVariant]])).rows;
  const flagsById = Object.fromEntries(flagRows.map((r) => [r.id, r.review_flags.map((f: any) => f.code).sort()]));
  assert.deepEqual(flagsById[orderBadPrice], ['harga_beda']);
  assert.deepEqual(flagsById[orderValidVariant], []);
  const rejectedOrders = (await db.query<any>('select count(*)::int as n from orders where id = any($1::uuid[])', [[orderBadVariant, orderBadModPrice]])).rows[0].n;
  assert.equal(rejectedOrders, 0);
  const paymentReasons = (await db.query<any>('select review_reason, count(*)::int as n from payments where review_reason is not null group by review_reason order by review_reason')).rows;
  assert.deepEqual(paymentReasons, [
    { review_reason: 'order sudah dibatalkan', n: 1 },
    { review_reason: 'order sudah dibayar lunas', n: 1 },
    { review_reason: 'order sudah direfund', n: 1 },
    { review_reason: 'shift sudah ditutup', n: 1 },
  ]);
  await db.exec('set role pos_app');

  // 2. endpoint daftar "Perlu ditinjau" hanya untuk owner dan memuat kedua jenis catatan
  const reviews = (await call('GET', 'reviews?limit=50', owner)).body;
  assert.equal(reviews.payments.length, 4);
  assert.deepEqual(reviews.payments.map((p: any) => [p.receipt_no, p.method, p.amount, p.review_reason]).sort(), [
    ['K1-CLOSED', 'cash', 20000, 'shift sudah ditutup'],
    ['K1-PAID', 'cash', 1000, 'order sudah dibayar lunas'],
    ['K1-REFUND', 'cash', 5000, 'order sudah direfund'],
    ['K1-VOID', 'cash', 20000, 'order sudah dibatalkan'],
  ]);
  assert.equal(new Set(reviews.orders.map((o: any) => o.id)).size, 1);
  assert.ok(reviews.orders.some((o: any) => o.id === orderBadPrice));
  assert.ok(!reviews.orders.some((o: any) => o.id === orderValidVariant));
  const bad = reviews.orders.find((o: any) => o.id === orderBadPrice);
  assert.deepEqual(bad.review_flags.map((f: any) => f.code).sort(), ['harga_beda']);
  assert.equal(bad.cashier_name, 'Sari');
  assert.equal(reviews.payments.find((p: any) => p.review_reason === 'order sudah dibayar lunas').amount, 1000);
  assert.equal((await call('GET', 'reviews', device)).status, 403);
  assert.equal((await call('GET', 'reviews?limit=0', owner)).status, 400);
  assert.deepEqual((await call('GET', 'reviews', other)).body, { payments: [], orders: [] });

  // pembayaran tertahan tidak mengubah status order maupun laporan
  const daily = (await call('GET', 'reports/daily?date=2026-12-29', owner)).body;
  assert.equal(daily.summary.gross_total, 40000);
  assert.equal(daily.summary.refund_total, 20000);
  assert.equal(daily.summary.total, 20000);
  assert.equal(daily.summary.transactions, 2);
  assert.deepEqual(daily.methods, [
    { method: 'cash', count: 1, amount: 20000 },
    { method: 'qris', count: 1, amount: 20000 },
  ]);
  const shifts = (await call('GET', 'reports/shifts?from=2026-12-29&to=2026-12-29', owner)).body;
  const openShift = shifts.shifts.find((s: any) => s.id === shift2);
  const closedShift = shifts.shifts.find((s: any) => s.id === shift1);
  assert.equal(openShift.total_sales, 40000);
  assert.equal(openShift.cash_sales, 20000);
  assert.equal(openShift.expected_cash, 70000);
  assert.equal(closedShift.total_sales, 0);
  assert.equal(closedShift.expected_cash, 100000);
  assert.equal(closedShift.difference, 0);
  assert.deepEqual((await call('GET', 'orders/recent', owner)).body.map((r: any) => r.receipt_no), ['K1-PAID']);
});
