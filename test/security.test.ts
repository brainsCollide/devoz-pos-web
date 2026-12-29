import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('login dibatasi, sesi bisa dicabut, shift dan laporan benar', async () => {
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
  const cred = { email: 'a@x.id', password: 'rahasia123' };
  const owner = (await call('POST', 'auth/register', undefined, { ...cred, business: 'Kafe' })).body.token;

  // shift dan laporan
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const post = async (p: string, b: unknown) => (await call('POST', p, owner, b)).body;
  const emp = await post('employees', { name: 'Sari', role: 'kasir', pin: '1234' });
  const prod = await post('products', { name: 'Teh', price: 20000 });
  const device = (await post('devices', { outlet_id: outlet.id, name: 'K1' })).token;
  const at = '2026-01-01T03:00:00Z', shiftId = id(), orderId = id();
  const op = (type: string, data: object) => ({ id: id(), type, data });
  const sync = await call('POST', 'sync/push', device, { ops: [
    op('shift.open', { id: shiftId, employeeId: emp.id, openingCash: 100000, at }),
    op('order.create', { id: orderId, employeeId: emp.id, receiptNo: 'K1-1', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at, items: [{ id: id(), productId: prod.id, name: 'Teh', price: 20000, qty: 1 }] }),
    op('payment.add', { id: id(), orderId, shiftId, employeeId: emp.id, method: 'cash', amount: 20000, at }),
    op('shift.close', { id: shiftId, employeeId: emp.id, countedCash: 119000, at }),
  ] });
  assert.ok(sync.body.results.every((r: any) => r.ok));
  const [shift] = (await call('GET', 'reports/shifts?from=2026-01-01&to=2026-01-01', owner)).body.shifts;
  assert.equal(shift.expected_cash, 120000);
  assert.equal(shift.counted_cash, 119000);
  assert.equal(shift.difference, -1000);
  const daily = (await call('GET', 'reports/daily?date=2026-01-01', owner)).body;
  assert.equal(daily.summary.total, 20000);
  assert.deepEqual(daily.methods, [{ method: 'cash', count: 1, amount: 20000 }]);

  // cabut sesi
  assert.equal((await call('POST', 'auth/logout-all', owner)).status, 200);
  assert.equal((await call('GET', 'outlets', owner)).status, 401);

  // batas login: 5 kali salah, ke-6 ditolak walau password benar
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', 'auth/login', undefined, { ...cred, password: 'salah' })).status, 401);
  assert.equal((await call('POST', 'auth/login', undefined, cred)).status, 429);
});
