import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('peran dan akses: pelayan ditolak, kasir/owner boleh; pembayaran divalidasi dan tercatat', async () => {
  process.env.AUTH_SECRET = 'x'.repeat(40);
  const db = new PGlite();
  const sql = (f: string) => readFile('db/' + f, 'utf8');
  await db.exec(await sql('schema.sql'));
  // migrasi 004 dan 006 harus aman dijalankan di atas schema.sql terbaru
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
  const pelayan = await post('employees', { name: 'Budi', role: 'pelayan', pin: '2345' });
  const boss = await post('employees', { name: 'Bos', role: 'owner', pin: '9999' });
  const mantan = await post('employees', { name: 'Mantan', role: 'kasir', pin: '3456' });
  await call('DELETE', `employees/${mantan.id}`, owner);
  const prod = await post('products', { name: 'Kopi', price: 20000 });
  const device = (await post('devices', { outlet_id: outlet.id, name: 'K1' })).token;
  const push = async (type: string, data: object) =>
    (await call('POST', 'sync/push', device, { ops: [{ id: id(), type, data }] })).body.results[0];
  const at = '2026-12-29T03:00:00Z';
  const order = (extra: object = {}) => ({
    id: id(), employeeId: kasir.id, receiptNo: 'K1-' + id().slice(0, 6), serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: id(), productId: prod.id, name: 'Kopi', price: 20000, qty: 1 }],
    ...extra,
  });

  // ambil order boleh untuk semua peran, termasuk pelayan
  const orderA = id();
  assert.equal((await push('order.create', order({ id: orderA, employeeId: pelayan.id }))).ok, true);

  // pelayan tidak boleh membuka shift, mencatat kas, menerima pembayaran, menutup shift
  const shiftA = id(), shiftB = id();
  assert.equal((await push('shift.open', { id: shiftA, employeeId: pelayan.id, openingCash: 100000, at })).error,
    'hanya kasir atau owner yang boleh membuka shift');
  assert.equal((await push('shift.open', { id: shiftA, employeeId: kasir.id, openingCash: 100000, at })).ok, true);
  assert.equal((await push('cash.in', { id: id(), shiftId: shiftA, employeeId: pelayan.id, amount: 10000, reason: 'tambah modal', at })).error,
    'hanya kasir atau owner yang boleh mencatat kas');
  assert.equal((await push('cash.in', { id: id(), shiftId: shiftA, employeeId: kasir.id, amount: 10000, reason: 'tambah modal', at })).ok, true);
  assert.equal((await push('cash.out', { id: id(), shiftId: shiftA, employeeId: boss.id, amount: 5000, reason: 'parkir', at })).ok, true);

  // penerimaan pembayaran: pelayan ditolak, karyawan nonaktif dan tanpa employeeId ditolak
  const pay = (extra: object = {}) => ({ id: id(), orderId: orderA, shiftId: shiftA, employeeId: kasir.id, method: 'cash', amount: 5000, at, ...extra });
  assert.equal((await push('payment.add', pay({ employeeId: pelayan.id }))).error,
    'hanya kasir atau owner yang boleh menerima pembayaran');
  assert.equal((await push('payment.add', pay({ employeeId: mantan.id }))).error, 'karyawan tidak ditemukan atau nonaktif');
  assert.equal((await push('payment.add', pay({ employeeId: undefined }))).error, 'employeeId karyawan wajib diisi');
  assert.equal((await push('payment.add', pay({ employeeId: '123' }))).error, 'employeeId karyawan wajib diisi');
  // metode, nominal, sisa tagihan, dan shift divalidasi
  assert.equal((await push('payment.add', pay({ method: 'gopay' }))).error, 'metode pembayaran harus cash, qris, atau transfer');
  assert.equal((await push('payment.add', pay({ amount: 0 }))).ok, false);
  assert.equal((await push('payment.add', pay({ amount: 5000.5 }))).ok, false);
  assert.equal((await push('payment.add', pay({ amount: 25000 }))).error, 'nominal melebihi sisa tagihan');
  assert.equal((await push('payment.add', pay({ shiftId: id() }))).error, 'shift tidak ditemukan');

  // pembayaran gabungan: tunai kasir + QRIS owner melunasi order
  assert.equal((await push('payment.add', pay({ method: 'cash', amount: 5000 }))).ok, true);
  assert.equal((await push('payment.add', pay({ employeeId: boss.id, method: 'qris', amount: 15000 }))).ok, true);
  // pembayaran yang datang setelah order lunas tetap disimpan untuk ditinjau, bukan hilang
  assert.equal((await push('payment.add', pay({ amount: 1 }))).ok, true);

  // shift ditutup kasir: tercatat penutupnya
  assert.equal((await push('shift.close', { id: shiftA, employeeId: pelayan.id, countedCash: 110000, at })).error,
    'hanya kasir atau owner yang boleh menutup shift');
  assert.equal((await push('shift.close', { id: shiftA, employeeId: kasir.id, countedCash: 110000, at })).ok, true);

  // pembayaran pada shift yang sudah ditutup atau order yang dibatalkan disimpan untuk ditinjau
  const orderB = id(), itemB = id();
  assert.equal((await push('order.create', order({ id: orderB, items: [{ id: itemB, productId: prod.id, name: 'Kopi', price: 20000, qty: 1 }] }))).ok, true);
  assert.equal((await push('payment.add', pay({ orderId: orderB, shiftId: shiftA }))).ok, true);
  assert.equal((await push('item.void', { orderId: orderB, itemId: itemB, reason: 'salah input', approvedBy: boss.id, stock: 'discard' })).ok, true);
  assert.equal((await push('payment.add', pay({ orderId: orderB, shiftId: undefined, method: 'qris' }))).ok, true);

  // order dari karyawan nonaktif ditolak
  assert.equal((await push('order.create', order({ employeeId: mantan.id }))).error, 'karyawan tidak ditemukan atau nonaktif');

  // owner juga boleh membuka dan menutup shift
  assert.equal((await push('shift.open', { id: shiftB, employeeId: boss.id, openingCash: 50000, at })).ok, true);
  assert.equal((await push('shift.close', { id: shiftB, employeeId: boss.id, countedCash: 50000, at })).ok, true);

  await db.exec('reset role');
  const payers = (await db.query<any>('select employee_id from payments where review_reason is null order by paid_at, amount')).rows.map((r) => r.employee_id);
  assert.deepEqual(payers, [kasir.id, boss.id]);
  const flagged = (await db.query<any>(
    'select review_reason, count(*)::int as n from payments where review_reason is not null group by review_reason order by review_reason',
  )).rows;
  assert.deepEqual(flagged, [
    { review_reason: 'order sudah dibatalkan', n: 1 },
    { review_reason: 'order sudah dibayar lunas', n: 1 },
    { review_reason: 'shift sudah ditutup', n: 1 },
  ]);
  const movers = (await db.query<any>('select type, employee_id from cash_movements order by type desc')).rows;
  assert.deepEqual(movers, [{ type: 'out', employee_id: boss.id }, { type: 'in', employee_id: kasir.id }]);
  const shifts = (await db.query<any>('select id, opened_by, closed_by from shifts')).rows;
  assert.deepEqual(
    Object.fromEntries(shifts.map((s) => [s.id, [s.opened_by, s.closed_by]])),
    { [shiftA]: [kasir.id, kasir.id], [shiftB]: [boss.id, boss.id] },
  );
  const [o] = (await db.query<any>('select employee_id, status from orders where id=$1', [orderA])).rows;
  assert.deepEqual(o, { employee_id: pelayan.id, status: 'paid' });
});
