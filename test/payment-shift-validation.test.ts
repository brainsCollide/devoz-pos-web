import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('payment shift: tunai wajib shift perangkat sendiri, tertutup/perlu ditinjau, retry aman, non-tunai tetap', async () => {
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
  const boss = await post('employees', { name: 'Bos', role: 'owner', pin: '9999' });
  const kopi = await post('products', { name: 'Kopi', price: 20000 });
  const dev1 = await post('devices', { outlet_id: outlet.id, name: 'Kasir 1' });
  const dev2 = await post('devices', { outlet_id: outlet.id, name: 'Kasir 2' });

  await db.exec('reset role');
  const tenantId = (await db.query<any>("select tenant_id from users where email='a@x.id'")).rows[0].tenant_id;
  const outlet2 = id();
  await db.query('insert into outlets(tenant_id,id,name) values($1,$2,$3)', [tenantId, outlet2, 'Outlet Dua']);
  await db.exec('set role pos_app');
  const devOut = await post('devices', { outlet_id: outlet2, name: 'Kasir Luar' });

  const device = dev1.token;
  const at = '2026-12-29T03:00:00Z';
  const pushOn = async (token: string, op: object) =>
    (await call('POST', 'sync/push', token, { ops: [op] })).body.results[0];
  const push = (type: string, data: object) => pushOn(device, { id: id(), type, data });
  const orderData = (extra: object = {}) => ({
    id: id(), employeeId: kasir.id, receiptNo: 'K1-' + id().slice(0, 8), serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }],
    ...extra,
  });
  const pay = (extra: object = {}) => ({
    id: id(), orderId: id(), shiftId: undefined as string | undefined, employeeId: kasir.id, method: 'cash', amount: 20000, at, ...extra,
  });

  // shift perangkat sendiri, perangkat lain, dan outlet lain
  const shiftA = id(), shiftB = id(), shiftOut = id();
  assert.equal((await push('shift.open', { id: shiftA, employeeId: kasir.id, openingCash: 100000, at })).ok, true);
  assert.equal((await pushOn(dev2.token, { id: id(), type: 'shift.open', data: { id: shiftB, employeeId: kasir.id, openingCash: 50000, at } })).ok, true);
  assert.equal((await pushOn(devOut.token, { id: id(), type: 'shift.open', data: { id: shiftOut, employeeId: kasir.id, openingCash: 0, at } })).ok, true);

  const o1 = id();
  assert.equal((await push('order.create', orderData({ id: o1, receiptNo: 'K1-1' }))).ok, true);

  // 1. tunai tanpa shiftId ditolak
  const noShift = await push('payment.add', pay({ orderId: o1 }));
  assert.equal(noShift.ok, false);
  assert.match(noShift.error, /shiftId/);
  // 2. shift tidak ditemukan
  const missing = await push('payment.add', pay({ orderId: o1, shiftId: id() }));
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'shift tidak ditemukan');
  // 3. shift milik perangkat lain ditolak untuk tunai
  const wrongDevice = await push('payment.add', pay({ orderId: o1, shiftId: shiftB }));
  assert.equal(wrongDevice.ok, false);
  assert.match(wrongDevice.error, /perangkat/);
  // 3. shift milik outlet lain ditolak
  const wrongOutlet = await push('payment.add', pay({ orderId: o1, shiftId: shiftOut }));
  assert.equal(wrongOutlet.ok, false);
  assert.equal(wrongOutlet.error, 'shift tidak ditemukan');
  await db.exec('reset role');
  assert.equal((await db.query<any>('select count(*)::int as n from payments where order_id=$1', [o1])).rows[0].n, 0);
  assert.equal((await db.query<any>('select status from orders where id=$1', [o1])).rows[0].status, 'open');
  await db.exec('set role pos_app');

  // tunai dengan shift perangkat yang benar dan terbuka diterapkan
  assert.equal((await push('payment.add', pay({ orderId: o1, shiftId: shiftA }))).ok, true);

  // 5. retry op yang sama tidak menggandakan pembayaran
  const oRetry = id();
  assert.equal((await push('order.create', orderData({ id: oRetry, receiptNo: 'K1-RETRY' }))).ok, true);
  const retryOp = { id: id(), type: 'payment.add', data: pay({ orderId: oRetry, shiftId: shiftA }) };
  assert.equal((await pushOn(device, retryOp)).status, 'applied');
  const retryAgain = await pushOn(device, retryOp);
  assert.equal(retryAgain.ok, true);
  assert.equal(retryAgain.status, 'duplicate');
  await db.exec('reset role');
  const retryRows = (await db.query<any>('select amount, review_reason from payments where order_id=$1', [oRetry])).rows;
  assert.deepEqual(retryRows, [{ amount: 20000, review_reason: null }]);
  assert.equal((await db.query<any>('select status, total from orders where id=$1', [oRetry])).rows[0].status, 'paid');
  await db.exec('set role pos_app');

  // 6. order sudah lunas: pembayaran tetap disimpan ke Perlu Ditinjau
  assert.equal((await push('payment.add', pay({ orderId: oRetry, shiftId: shiftA, amount: 1000 }))).ok, true);

  // 4+6+7. shift sudah ditutup: pembayaran tunai masuk daftar Perlu Ditinjau dan order tidak berubah
  assert.equal((await push('shift.close', { id: shiftA, employeeId: kasir.id, countedCash: 121000, at })).ok, true);
  const oClosed = id();
  assert.equal((await push('order.create', orderData({ id: oClosed, receiptNo: 'K1-CLOSED' }))).ok, true);
  assert.equal((await push('payment.add', pay({ orderId: oClosed, shiftId: shiftA }))).ok, true);

  // order dibatalkan dengan shift terbuka baru tetap masuk Perlu Ditinjau
  const shiftC = id();
  assert.equal((await push('shift.open', { id: shiftC, employeeId: kasir.id, openingCash: 0, at })).ok, true);
  const oVoid = id(), itemVoid = id();
  assert.equal((await push('order.create', orderData({ id: oVoid, receiptNo: 'K1-VOID', items: [{ id: itemVoid, productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }] }))).ok, true);
  assert.equal((await push('item.void', { orderId: oVoid, itemId: itemVoid, reason: 'salah input', approvedBy: boss.id, stock: 'discard', at })).ok, true);
  assert.equal((await push('payment.add', pay({ orderId: oVoid, shiftId: shiftC }))).ok, true);

  // 8. pembayaran non-tunai tetap boleh tanpa shiftId
  const oQris = id();
  assert.equal((await push('order.create', orderData({ id: oQris, receiptNo: 'K1-QRIS' }))).ok, true);
  assert.equal((await push('payment.add', pay({ orderId: oQris, method: 'qris' }))).ok, true);

  await db.exec('reset role');
  const reasons = (await db.query<any>(
    'select order_id, review_reason, shift_id from payments where review_reason is not null order by review_reason',
  )).rows;
  assert.deepEqual(
    reasons.map((r) => [r.review_reason, r.order_id, r.shift_id]),
    [
      ['order sudah dibatalkan', oVoid, shiftC],
      ['order sudah dibayar lunas', oRetry, shiftA],
      ['shift sudah ditutup', oClosed, shiftA],
    ],
  );
  assert.equal((await db.query<any>('select status from orders where id=$1', [oClosed])).rows[0].status, 'open');
  assert.equal((await db.query<any>('select status, total from orders where id=$1', [oQris])).rows[0].status, 'paid');
  const paidRows = (await db.query<any>('select amount from payments where order_id=$1 and review_reason is null', [oQris])).rows;
  assert.deepEqual(paidRows, [{ amount: 20000 }]);
  await db.exec('set role pos_app');

  const reviews = (await call('GET', 'reviews?limit=50', owner)).body;
  assert.deepEqual(reviews.payments.map((p: any) => p.review_reason).sort(), [
    'order sudah dibatalkan', 'order sudah dibayar lunas', 'shift sudah ditutup',
  ]);
});
