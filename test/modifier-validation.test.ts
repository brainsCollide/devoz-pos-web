import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';

test('validasi modifier: tautan produk/grup, min/maks, harga master, snapshot historis', async () => {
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
  const other = (await call('POST', 'auth/register', undefined, { email: 'b@x.id', password: 'rahasia123', business: 'Kafe B' })).body.token;
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const post = async (p: string, b: unknown) => (await call('POST', p, owner, b)).body;
  const kasir = await post('employees', { name: 'Sari', role: 'kasir', pin: '1234' });
  const kopi = await post('products', { name: 'Kopi', price: 20000 });
  const teh = await post('products', { name: 'Teh', price: 10000 });
  const device = (await post('devices', { outlet_id: outlet.id, name: 'Kasir 1' })).token;

  const ukuran = await post('modifier-groups', { name: 'Ukuran', min_select: 1, max_select: 1 });
  const large = await post('modifiers', { group_id: ukuran.id, name: 'Large', price: 5000 });
  const small = await post('modifiers', { group_id: ukuran.id, name: 'Small', price: 0 });
  const topping = await post('modifier-groups', { name: 'Topping', min_select: 0, max_select: 2 });
  const keju = await post('modifiers', { group_id: topping.id, name: 'Keju', price: 4000 });
  const telur = await post('modifiers', { group_id: topping.id, name: 'Telur', price: 3000 });
  const susu = await post('modifiers', { group_id: topping.id, name: 'Susu', price: 2000 });
  const ekstra = await post('modifier-groups', { name: 'Ekstra', min_select: 0, max_select: 1 });
  const shot = await post('modifiers', { group_id: ekstra.id, name: 'Extra Shot', price: 2000 });
  const suhu = await post('modifier-groups', { name: 'Suhu', min_select: 1, max_select: 1 });
  const hot = await post('modifiers', { group_id: suhu.id, name: 'Hot', price: 1000 });
  assert.equal((await call('PUT', `products/${kopi.id}/groups`, owner, { group_ids: [ukuran.id, topping.id] })).status, 200);
  assert.equal((await call('PUT', `products/${teh.id}/groups`, owner, { group_ids: [suhu.id] })).status, 200);

  // modifier milik tenant lain
  const otherGroup = (await call('POST', 'modifier-groups', other, { name: 'Lain', min_select: 0, max_select: 1 })).body;
  const otherMod = (await call('POST', 'modifiers', other, { group_id: otherGroup.id, name: 'Asing', price: 100 })).body;

  const at = '2026-12-29T03:00:00Z';
  const push = async (type: string, data: object) => (await call('POST', 'sync/push', device, { ops: [{ id: id(), type, data }] })).body.results[0];
  const order = (extra: object = {}) => ({
    id: id(), employeeId: kasir.id, receiptNo: 'K1-' + id().slice(0, 8), serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1 }],
    ...extra,
  });
  const withMods = (mods: object[], extra: object = {}) => ({
    id: id(), employeeId: kasir.id, receiptNo: 'K1-' + id().slice(0, 8), serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1, modifiers: mods }],
    ...extra,
  });

  // modifier valid: nama & harga snapshot diambil dari master, bukan dari klien
  const orderOk = id(), itemOk = id();
  const ok = await push('order.create', {
    id: orderOk, employeeId: kasir.id, receiptNo: 'K1-OK', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: itemOk, productId: kopi.id, name: 'Kopi', price: 20000, qty: 1,
      modifiers: [{ modifierId: large.id, name: 'Nama Palsu', price: 5000 }, { modifierId: keju.id, name: 'Keju', price: 4000 }] }],
  });
  assert.equal(ok.ok, true, JSON.stringify(ok));

  // harga klien dihilangkan: server tetap memakai harga master
  const orderOmit = id(), itemOmit = id();
  const omit = await push('order.create', {
    id: orderOmit, employeeId: kasir.id, receiptNo: 'K1-OMIT', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: itemOmit, productId: kopi.id, name: 'Kopi', price: 20000, qty: 1, modifiers: [{ modifierId: large.id }] }],
  });
  assert.equal(omit.ok, true, JSON.stringify(omit));

  await db.exec('reset role');
  assert.deepEqual((await db.query<any>('select price from order_items where id=$1', [itemOk])).rows, [{ price: 29000 }]);
  assert.deepEqual(
    (await db.query<any>('select modifier_id, name, price from order_item_modifiers where order_item_id=$1 order by name', [itemOk])).rows,
    [{ modifier_id: keju.id, name: 'Keju', price: 4000 }, { modifier_id: large.id, name: 'Large', price: 5000 }],
  );
  assert.deepEqual((await db.query<any>('select total, status, review_flags from orders where id=$1', [orderOk])).rows,
    [{ total: 29000, status: 'open', review_flags: [] }]);
  assert.deepEqual((await db.query<any>('select price from order_items where id=$1', [itemOmit])).rows, [{ price: 25000 }]);
  assert.deepEqual((await db.query<any>('select name, price from order_item_modifiers where order_item_id=$1', [itemOmit])).rows,
    [{ name: 'Large', price: 5000 }]);
  await db.exec('set role pos_app');

  const rejectedIds: string[] = [];
  const reject = async (name: string, payload: object, pattern: RegExp) => {
    const orderId = (payload as any).id;
    rejectedIds.push(orderId);
    const res = await push('order.create', payload);
    assert.equal(res.ok, false, name + ' harus ditolak: ' + JSON.stringify(res));
    assert.match(res.error, pattern, name);
  };

  // modifier dari produk lain (grup terhubung ke Teh, bukan Kopi)
  await reject('modifier produk lain', withMods([{ modifierId: hot.id, name: 'Hot', price: 1000 }]), /tidak terhubung ke produk/);
  // modifier dari grup yang tidak terhubung ke produk
  await reject('grup tidak terhubung', withMods([{ modifierId: shot.id, name: 'Extra Shot', price: 2000 }]), /tidak terhubung ke produk/);
  // jumlah pilihan di bawah minimum (varian wajib tepat 1)
  await reject('di bawah minimum', order(), /wajib/);
  // jumlah pilihan di atas maksimum varian
  await reject('di atas maksimum varian', withMods([
    { modifierId: large.id, name: 'Large', price: 5000 }, { modifierId: small.id, name: 'Small', price: 0 },
  ]), /wajib/);
  // jumlah pilihan di atas maksimum tambahan (maks. 2)
  await reject('di atas maksimum tambahan', withMods([
    { modifierId: large.id, name: 'Large', price: 5000 },
    { modifierId: keju.id, name: 'Keju', price: 4000 },
    { modifierId: telur.id, name: 'Telur', price: 3000 },
    { modifierId: susu.id, name: 'Susu', price: 2000 },
  ]), /wajib/);
  // harga modifier dimanipulasi dari klien
  await reject('harga lebih murah', withMods([{ modifierId: large.id, name: 'Large', price: 1000 }]), /harga modifier/);
  await reject('harga lebih mahal', withMods([{ modifierId: large.id, name: 'Large', price: 999999 }]), /harga modifier/);
  // modifier duplikat dan modifier tidak ditemukan (termasuk tenant lain)
  await reject('modifier duplikat', withMods([
    { modifierId: large.id, name: 'Large', price: 5000 }, { modifierId: large.id, name: 'Large', price: 5000 },
  ]), /duplikat/);
  await reject('modifier tidak ada', withMods([{ modifierId: id(), name: 'Hantu', price: 0 }]), /modifier tidak ditemukan/);
  await reject('modifier tenant lain', withMods([{ modifierId: otherMod.id, name: 'Asing', price: 100 }]), /modifier tidak ditemukan/);

  await db.exec('reset role');
  assert.equal((await db.query<any>('select count(*)::int as n from orders where id = any($1::uuid[])', [rejectedIds])).rows[0].n, 0);
  await db.exec('set role pos_app');

  // Perubahan master setelah order dibuat tidak mengubah transaksi historis
  const updated = await call('PUT', `modifiers/${large.id}`, owner, { name: 'Jumbo', price: 9000 });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.price, 9000);
  await db.exec('reset role');
  assert.deepEqual(
    (await db.query<any>('select name, price from order_item_modifiers where order_item_id=$1 and modifier_id=$2', [itemOk, large.id])).rows,
    [{ name: 'Large', price: 5000 }],
  );
  assert.deepEqual((await db.query<any>('select price from order_items where id=$1', [itemOk])).rows, [{ price: 29000 }]);
  assert.deepEqual((await db.query<any>('select total from orders where id=$1', [orderOk])).rows, [{ total: 29000 }]);
  await db.exec('set role pos_app');

  // order baru memakai harga & nama master terbaru, dan klien tetap tidak bisa memaksa harga lama
  const stale = await push('order.create', withMods([{ modifierId: large.id, name: 'Large', price: 5000 }], { receiptNo: 'K1-STALE' }));
  assert.equal(stale.ok, false);
  assert.match(stale.error, /harga modifier/);
  const orderNew = id(), itemNew = id();
  const fresh = await push('order.create', {
    id: orderNew, employeeId: kasir.id, receiptNo: 'K1-NEW', serviceBp: 0, taxBp: 0, taxInclusive: false, roundTo: 1, at,
    items: [{ id: itemNew, productId: kopi.id, name: 'Kopi', price: 20000, qty: 1, modifiers: [{ modifierId: large.id, name: 'Jumbo', price: 9000 }] }],
  });
  assert.equal(fresh.ok, true, JSON.stringify(fresh));
  await db.exec('reset role');
  assert.deepEqual((await db.query<any>('select name, price from order_item_modifiers where order_item_id=$1', [itemNew])).rows,
    [{ name: 'Jumbo', price: 9000 }]);
  assert.deepEqual((await db.query<any>('select price from order_items where id=$1', [itemNew])).rows, [{ price: 29000 }]);
  await db.exec('set role pos_app');

  // order.add_items memakai validasi modifier yang sama
  const addBad = await push('order.add_items', {
    orderId: orderNew, employeeId: kasir.id,
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1, modifiers: [{ modifierId: shot.id, name: 'Extra Shot', price: 2000 }] }],
  });
  assert.equal(addBad.ok, false);
  assert.match(addBad.error, /tidak terhubung ke produk/);
  const addOk = await push('order.add_items', {
    orderId: orderNew, employeeId: kasir.id,
    items: [{ id: id(), productId: kopi.id, name: 'Kopi', price: 20000, qty: 1,
      modifiers: [{ modifierId: large.id, name: 'Jumbo', price: 9000 }, { modifierId: keju.id, name: 'Keju', price: 4000 }] }],
  });
  assert.equal(addOk.ok, true, JSON.stringify(addOk));
  await db.exec('reset role');
  assert.deepEqual((await db.query<any>('select total from orders where id=$1', [orderNew])).rows, [{ total: 29000 + 33000 }]);
  await db.exec('set role pos_app');
});
