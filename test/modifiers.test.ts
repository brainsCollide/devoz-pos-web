import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { setRunner } from '../lib/db.ts'; import { handle } from '../lib/api.ts';
import { groupKind, groupRuleText, summarizeGroups } from '../lib/modifiers.ts';

test('varian & tambahan: CRUD grup dan pilihan, tautan produk, nonaktif, isolasi tenant', async () => {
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
  const owner = await reg('v@x.id', 'Kafe V');
  const other = await reg('w@x.id', 'Kafe W');

  // varian: wajib tepat 1 pilihan; tambahan: opsional dengan batas maksimal
  const variant = await call('POST', 'modifier-groups', owner, { name: 'Ukuran', min_select: 1, max_select: 1 });
  assert.equal(variant.status, 200);
  assert.equal(variant.body.name, 'Ukuran');
  assert.equal(variant.body.active, true);
  const addon = await call('POST', 'modifier-groups', owner, { name: 'Topping', min_select: 0, max_select: 3 });
  assert.equal(addon.status, 200);

  // batasan basis data: min > max, max < 1, atau min negatif ditolak
  for (const body of [
    { name: 'Rusak', min_select: 2, max_select: 1 },
    { name: 'Rusak', min_select: 0, max_select: 0 },
    { name: 'Rusak', min_select: -1, max_select: 1 },
  ]) {
    assert.equal((await call('POST', 'modifier-groups', owner, body)).status, 400, JSON.stringify(body));
  }

  // pilihan: harga bulat >= 0, grup harus milik tenant sendiri
  const large = await call('POST', 'modifiers', owner, { group_id: variant.body.id, name: 'Large', price: 5000 });
  assert.equal(large.status, 200);
  assert.equal(large.body.price, 5000);
  assert.equal(large.body.group_id, variant.body.id);
  const cheese = await call('POST', 'modifiers', owner, { group_id: addon.body.id, name: 'Keju', price: 4000 });
  assert.equal(cheese.status, 200);
  for (const body of [
    { group_id: variant.body.id, name: 'Minus', price: -1 },
    { group_id: variant.body.id, name: 'Pecahan', price: 1500.5 },
  ]) {
    assert.equal((await call('POST', 'modifiers', owner, body)).status, 400, JSON.stringify(body));
  }
  const otherGroup = await call('POST', 'modifier-groups', other, { name: 'Lain', min_select: 1, max_select: 1 });
  assert.equal((await call('POST', 'modifiers', owner, { group_id: otherGroup.body.id, name: 'Nyusup', price: 0 })).status, 400);

  // daftar per tenant
  assert.deepEqual((await call('GET', 'modifiers', owner)).body.map((m: any) => m.name), ['Keju', 'Large']);
  assert.equal((await call('GET', 'modifiers', other)).body.length, 0);
  assert.deepEqual((await call('GET', 'modifier-groups', other)).body.map((g: any) => g.name), ['Lain']);

  // ubah nama/harga, lalu nonaktifkan pilihan dan grup
  const renamed = await call('PUT', `modifiers/${large.body.id}`, owner, { name: 'Jumbo', price: 7000 });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, 'Jumbo');
  assert.equal(renamed.body.price, 7000);
  assert.equal((await call('PUT', `modifiers/${cheese.body.id}`, owner, { active: false })).body.active, false);
  assert.equal((await call('PUT', `modifier-groups/${addon.body.id}`, owner, { active: false })).body.active, false);
  assert.equal((await call('PUT', `modifier-groups/${variant.body.id}`, other, { name: 'Diretas' })).status, 404);
  assert.equal((await call('PUT', `modifiers/${large.body.id}`, other, { name: 'Diretas' })).status, 404);

  // tautan produk ke grup: PUT mengganti seluruh daftar produk tersebut
  const product = (await call('POST', 'products', owner, { name: 'Kopi', price: 20000 })).body;
  const second = (await call('POST', 'products', owner, { name: 'Roti', price: 15000 })).body;
  assert.equal((await call('PUT', `products/${product.id}/groups`, owner, { group_ids: [variant.body.id, addon.body.id] })).status, 200);
  assert.equal((await call('PUT', `products/${second.id}/groups`, owner, { group_ids: [addon.body.id] })).status, 200);
  assert.equal((await call('GET', `products/${product.id}/groups`, owner)).body.length, 2);
  assert.equal((await call('GET', 'product-groups', owner)).body.length, 3);
  await call('PUT', `products/${product.id}/groups`, owner, { group_ids: [variant.body.id] });
  assert.deepEqual((await call('GET', `products/${product.id}/groups`, owner)).body.map((r: any) => r.group_id), [variant.body.id]);
  assert.equal((await call('GET', 'product-groups', owner)).body.length, 2);

  // isolasi tenant: tautan tidak terlihat, dan produk tenant sendiri tidak bisa ditautkan ke grup tenant lain
  assert.equal((await call('GET', 'product-groups', other)).body.length, 0);
  assert.equal((await call('PUT', `products/${product.id}/groups`, other, { group_ids: [variant.body.id] })).status, 400);
  const otherProduct = (await call('POST', 'products', other, { name: 'Teh', price: 8000 })).body;
  assert.equal((await call('PUT', `products/${otherProduct.id}/groups`, other, { group_ids: [variant.body.id] })).status, 400);
  assert.equal((await call('GET', 'product-groups', other)).body.length, 0);

  // token perangkat tidak boleh mengelola grup maupun tautan produk
  const [outlet] = (await call('GET', 'outlets', owner)).body;
  const device = (await call('POST', 'devices', owner, { outlet_id: outlet.id, name: 'K1' })).body.token;
  assert.equal((await call('GET', 'modifier-groups', device)).status, 403);
  assert.equal((await call('POST', 'modifiers', device, { group_id: variant.body.id, name: 'Bot', price: 0 })).status, 403);
  assert.equal((await call('GET', 'product-groups', device)).status, 403);

  // ringkasan untuk halaman dashboard
  const groups = (await call('GET', 'modifier-groups', owner)).body;
  const modifiers = (await call('GET', 'modifiers', owner)).body;
  const summary = summarizeGroups(groups, modifiers, (await call('GET', 'product-groups', owner)).body);
  const byId = new Map(summary.map((s) => [s.id, s]));
  const variantSummary = byId.get(variant.body.id)!;
  const addonSummary = byId.get(addon.body.id)!;
  assert.deepEqual(
    { kind: variantSummary.kind, rule: variantSummary.rule, options: variantSummary.options, activeOptions: variantSummary.activeOptions, usedBy: variantSummary.usedBy },
    { kind: 'variant', rule: 'Wajib pilih tepat 1', options: 1, activeOptions: 1, usedBy: 1 },
  );
  assert.deepEqual(
    { kind: addonSummary.kind, rule: addonSummary.rule, options: addonSummary.options, activeOptions: addonSummary.activeOptions, usedBy: addonSummary.usedBy },
    { kind: 'addon', rule: 'Opsional, maks. 3 pilihan', options: 1, activeOptions: 0, usedBy: 1 },
  );
  assert.equal(groupKind({ min_select: 0, max_select: 1 }), 'addon');
  assert.equal(groupRuleText({ min_select: 0, max_select: 1 }), 'Opsional, maks. 1 pilihan');
  assert.equal(groupRuleText({ min_select: 1, max_select: 3 }), 'Wajib pilih 1–3');
  assert.equal(groupRuleText({ min_select: 2, max_select: 2 }), 'Wajib pilih 2');
});
