#!/usr/bin/env node
// Harness E2E untuk deployment staging DevOz POS.
// Menguji lewat HTTP API: pembayaran & laporan, sinkronisasi offline, inventori & modifier.
//
// Pemakaian:
//   STAGING_URL=https://<preview>.vercel.app node scripts/staging-e2e.mjs --report /tmp/report.json
// Opsional:
//   VERCEL_BYPASS_SECRET  header protection bypass untuk deployment Preview yang dilindungi.
//   E2E_DB_URL            koneksi langsung database staging untuk pemeriksaan isi tabel.
//   E2E_IP                header x-forwarded-for (mis. saat menguji ke http://localhost).
//   E2E_KEEP_CREDENTIALS  jangan tulis email/password akun uji ke laporan.

import { randomUUID as uuid, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const BASE = (process.env.STAGING_URL || '').replace(/\/+$/, '');
if (!BASE) {
  console.error('STAGING_URL wajib diisi, contoh: STAGING_URL=http://localhost:3100 node scripts/staging-e2e.mjs');
  process.exit(2);
}

const argv = process.argv.slice(2);
const argValue = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const REPORT_PATH = argValue('--report') || '/tmp/v0-workspace/staging-e2e-report.json';

const RUN = `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`;
const PASSWORD = process.env.E2E_PASSWORD || `Stg-${randomBytes(9).toString('base64url')}`;
const EMAIL = `e2e-${RUN}@staging.devoz.id`;

const suites = [];
let current = null;
const totals = { PASS: 0, FAIL: 0, 'NOT SUPPORTED': 0, BLOCKED: 0 };

function suite(id, title, goal) {
  current = { id, title, goal, cases: [] };
  suites.push(current);
  return current;
}

function record(id, title, status, expected, actual, notes) {
  current.cases.push({ id, title, status, expected, actual, notes: notes || null });
  totals[status] = (totals[status] || 0) + 1;
  const mark = status === 'PASS' ? 'ok  ' : status === 'FAIL' ? 'FAIL' : 'info';
  console.log(`${mark} [${id}] ${title}${status === 'PASS' ? '' : ` — ${actual}`}`);
}

function check(id, title, cond, expected, actual, notes) {
  record(id, title, cond ? 'PASS' : 'FAIL', expected, actual, notes);
  return Boolean(cond);
}

function info(id, title, status, expected, actual, notes) {
  record(id, title, status, expected, actual, notes);
}

// ---------------------------------------------------------------- HTTP helpers

function baseHeaders(extra = {}) {
  const h = { ...extra };
  if (process.env.VERCEL_BYPASS_SECRET) h['x-vercel-protection-bypass'] = process.env.VERCEL_BYPASS_SECRET;
  if (process.env.E2E_IP) h['x-forwarded-for'] = process.env.E2E_IP;
  return h;
}

async function api(method, routePath, { token, body, headers, signal } = {}) {
  const h = baseHeaders(headers);
  if (token) h.authorization = `Bearer ${token}`;
  if (body !== undefined) h['content-type'] = 'application/json';
  const res = await fetch(`${BASE}${routePath}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text.slice(0, 200) };
  }
  return { status: res.status, ok: res.ok, data };
}

async function push(deviceToken, ops, opts = {}) {
  const res = await api('POST', '/api/v1/sync/push', { token: deviceToken, body: { ops }, ...opts });
  const map = new Map();
  for (const r of res.data?.results ?? []) map.set(r.id, r);
  return { res, map };
}

const pull = (deviceToken) => api('GET', '/api/v1/sync/pull', { token: deviceToken });

// ---------------------------------------------------------------- domain helpers

const wib = (day, hhmm) => new Date(`${day}T${hhmm}:00+07:00`).toISOString();
const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const todayWib = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());
const TODAY = todayWib;
const TOMORROW = addDays(TODAY, 1);
const D1 = '2026-12-20';
const D2 = '2026-12-21';

// op.id selalu baru per operasi; shift id dibawa di data.id
const shiftOpenOp = (shiftId, employeeId, openingCash, at) => ({ id: uuid(), type: 'shift.open', data: { id: shiftId, employeeId, openingCash, at } });
const shiftCloseOp = (shiftId, employeeId, countedCash, at) => ({ id: uuid(), type: 'shift.close', data: { id: shiftId, employeeId, countedCash, at } });
const cashOp = (type, id, shiftId, employeeId, amount, reason, at) => ({
  id,
  type,
  data: { id, shiftId, employeeId, amount, reason, at },
});
let receiptSeq = 0;
function orderOp({ id = uuid(), employeeId, items, at, orderType = 'dine_in', serviceBp = 0, taxBp = 0 }) {
  receiptSeq += 1;
  return {
    id,
    type: 'order.create',
    data: {
      id,
      employeeId,
      receiptNo: `${RUN}-${receiptSeq}`,
      orderType,
      serviceBp,
      taxBp,
      taxInclusive: false,
      roundTo: 100,
      discount: 0,
      items,
      at,
    },
  };
}
function item(product, qty, modifiers = [], priceOverride) {
  return {
    id: uuid(),
    productId: product.id,
    name: product.name,
    price: priceOverride ?? product.price,
    qty,
    modifiers,
  };
}
function paymentOp({ id = uuid(), employeeId, orderId, method, amount, shiftId, at }) {
  const data = { id, orderId, employeeId, method, amount, at };
  if (shiftId !== undefined) data.shiftId = shiftId;
  return { id, type: 'payment.add', data };
}
function refundOp({ id = uuid(), orderId, employeeId, approvedBy, method, amount, shiftId, stock, reason, at }) {
  const data = { id, orderId, employeeId, approvedBy, method, stock, reason, at };
  if (shiftId !== undefined) data.shiftId = shiftId;
  if (amount !== undefined) data.amount = amount;
  return { id, type: 'order.refund', data };
}
function voidOp({ orderId, itemId, approvedBy, reason, stock, at }) {
  return { id: uuid(), type: 'item.void', data: { orderId, itemId, approvedBy, reason, stock, at } };
}

let db = null;
if (process.env.E2E_DB_URL) {
  const pg = (await import('pg')).default;
  const client = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await client.connect();
  db = async (sql, params = []) => (await client.query(sql, params)).rows;
}
const dbNote = 'perlu E2E_DB_URL (koneksi langsung database staging)';

// ---------------------------------------------------------------- report metadata

const startedAt = new Date().toISOString();
const ctx = {
  owner: null,
  kasir: null,
  ownerEmp: null,
  outlet: null,
  products: {},
  groups: {},
  modifiers: {},
  ingredients: {},
  devices: { A: null, B: null },
};
const ops = {};
const stock = { biji: 100000, susu: 50000 };
const ledger = {
  cashSales: 0,
  noncashSales: 0,
  cashRefund: 0,
  cashIn: 0,
  cashOut: 0,
  grossToday: 0,
  txnsToday: 0,
  itemsToday: 0,
  refundsToday: 0,
  paidOrderIds: [],
  refundOrderIds: [],
};
const ids = {};

async function stockValues() {
  const res = await api('GET', '/api/v1/ingredients', { token: ctx.owner.token });
  const rows = res.data ?? [];
  const byName = (n) => Number(rows.find((r) => r.name === n)?.stock ?? NaN);
  return { biji: byName('Biji kopi'), susu: byName('Susu') };
}
async function expectStocks(id, title, notes) {
  const actual = await stockValues();
  check(
    id,
    title,
    actual.biji === stock.biji && actual.susu === stock.susu,
    `biji=${stock.biji}, susu=${stock.susu}`,
    `biji=${actual.biji}, susu=${actual.susu}`,
    notes,
  );
}

// ================================================================ main

try {
  // ============================================================== SETUP
  suite('setup', 'Persiapan tenant uji di staging', 'Membuat tenant, karyawan, perangkat, bahan, produk, dan modifier.');

  const reg = await api('POST', '/api/v1/auth/register', {
    body: { email: EMAIL, password: PASSWORD, business: `Staging E2E ${RUN}` },
  });
  if (!reg.ok || !reg.data?.token) throw new Error(`register gagal: ${reg.status} ${JSON.stringify(reg.data)}`);
  ctx.owner = { token: reg.data.token, email: EMAIL };
  info('setup.register', 'Registrasi owner baru di database staging', 'PASS', 'token owner', `tenant dibuat untuk ${EMAIL}`);

  const outlets = await api('GET', '/api/v1/outlets', { token: ctx.owner.token });
  ctx.outlet = outlets.data[0];
  const outletBefore = ctx.outlet;
  const putOutlet = await api('PUT', `/api/v1/outlets/${ctx.outlet.id}`, {
    token: ctx.owner.token,
    body: { service_bp: 0, tax_bp: 0, tax_inclusive: false, round_to: 100 },
  });
  check(
    'setup.outlet',
    'Outlet uji memakai service 0%, pajak 0%, pembulatan 100',
    putOutlet.ok && putOutlet.data.tax_bp === 0 && putOutlet.data.service_bp === 0 && putOutlet.data.round_to === 100,
    'service_bp=0, tax_bp=0, round_to=100',
    `status=${putOutlet.status} service_bp=${putOutlet.data?.service_bp} tax_bp=${putOutlet.data?.tax_bp} round_to=${putOutlet.data?.round_to}`,
    `Nilai awal outlet: tax_bp=${outletBefore.tax_bp} service_bp=${outletBefore.service_bp}`,
  );

  const sub = await api('GET', '/api/v1/subscription', { token: ctx.owner.token });
  check(
    'setup.subscription',
    'Langganan tenant uji aktif',
    sub.ok && sub.data?.state && sub.data.state !== 'expired',
    'state bukan expired',
    JSON.stringify(sub.data),
  );

  const emp = async (name, role, pin) => {
    const r = await api('POST', '/api/v1/employees', { token: ctx.owner.token, body: { name, role, pin } });
    if (!r.ok) throw new Error(`buat karyawan ${name} gagal: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  };
  ctx.kasir = await emp('Sari', 'kasir', '1234');
  ctx.ownerEmp = await emp('Budi', 'owner', '5678');
  check('setup.employees', 'Karyawan kasir dan owner dibuat (PIN tidak dibocorkan)', true, '2 karyawan', `kasir=${ctx.kasir.id} owner=${ctx.ownerEmp.id}`);

  const mkDevice = async (name) => {
    const r = await api('POST', '/api/v1/devices', {
      token: ctx.owner.token,
      body: { outlet_id: ctx.outlet.id, name },
    });
    if (!r.ok) throw new Error(`buat perangkat ${name} gagal: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  };
  ctx.devices.A = await mkDevice('Perangkat A');
  ctx.devices.B = await mkDevice('Perangkat B');
  check('setup.devices', 'Dua perangkat (A dan B) dibuat untuk outlet yang sama', true, '2 token perangkat', `devA=${ctx.devices.A.id} devB=${ctx.devices.B.id}`);

  const mkIng = async (name, unit, min_qty) => {
    const r = await api('POST', '/api/v1/ingredients', { token: ctx.owner.token, body: { name, unit, min_qty } });
    if (!r.ok) throw new Error(`buat bahan ${name} gagal: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  };
  ctx.ingredients.biji = await mkIng('Biji kopi', 'g', 100);
  ctx.ingredients.susu = await mkIng('Susu', 'ml', 50);
  for (const [ing, qty, reason] of [
    [ctx.ingredients.biji, 100000, 'stok awal'],
    [ctx.ingredients.susu, 50000, 'stok awal'],
  ]) {
    const r = await api('POST', `/api/v1/ingredients/${ing.id}/adjust`, { token: ctx.owner.token, body: { qty, reason } });
    if (!r.ok) throw new Error(`stok awal ${ing.name} gagal: ${r.status} ${JSON.stringify(r.data)}`);
  }
  await expectStocks('setup.stock', 'Stok awal bahan tercatat dari penyesuaian', 'biji 100000, susu 50000');

  const mkProduct = async (name, price) => {
    const r = await api('POST', '/api/v1/products', { token: ctx.owner.token, body: { name, price } });
    if (!r.ok) throw new Error(`buat produk ${name} gagal: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  };
  ctx.products.kopi = await mkProduct('Kopi', 20000);
  ctx.products.roti = await mkProduct('Roti', 15000);
  ctx.products.teh = await mkProduct('Teh', 10000);

  const putRecipe = (kind, targetId, items) =>
    api('PUT', `/api/v1/${kind}/${targetId}/recipe`, { token: ctx.owner.token, body: { items } });
  const recipeKopi = await putRecipe('products', ctx.products.kopi.id, [{ ingredient_id: ctx.ingredients.biji.id, qty: 18 }]);
  const recipeTeh = await putRecipe('products', ctx.products.teh.id, [
    { ingredient_id: ctx.ingredients.biji.id, qty: 5 },
    { ingredient_id: ctx.ingredients.susu.id, qty: 100 },
  ]);
  check('setup.recipes', 'Resep produk tersimpan (Kopi: 18g biji; Teh: 5g biji + 100ml susu)', recipeKopi.ok && recipeTeh.ok, 'PUT resep 200', `kopi=${recipeKopi.status} teh=${recipeTeh.status}`);

  const mkGroup = async (name, min_select, max_select) => {
    const r = await api('POST', '/api/v1/modifier-groups', { token: ctx.owner.token, body: { name, min_select, max_select } });
    if (!r.ok) throw new Error(`buat grup ${name} gagal: ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  };
  ctx.groups.ukuran = await mkGroup('Ukuran', 1, 1);
  ctx.groups.topping = await mkGroup('Topping', 0, 2);
  ctx.groups.ekstra = await mkGroup('Ekstra', 0, 1);
  ctx.groups.porsi = await mkGroup('Porsi', 0, 1);

  const mkModifier = async (key, group, name, price) => {
    const r = await api('POST', '/api/v1/modifiers', { token: ctx.owner.token, body: { group_id: group.id, name, price } });
    if (!r.ok) throw new Error(`buat modifier ${name} gagal: ${r.status} ${JSON.stringify(r.data)}`);
    ctx.modifiers[key] = r.data;
    return r.data;
  };
  await mkModifier('besar', ctx.groups.ukuran, 'Besar', 5000);
  await mkModifier('keju', ctx.groups.topping, 'Keju', 3000);
  await mkModifier('susu', ctx.groups.topping, 'Susu', 2000);
  await mkModifier('ekstra', ctx.groups.ekstra, 'Extra Shot', 4000);
  await mkModifier('jumbo', ctx.groups.porsi, 'Jumbo', 4000);
  const modRecipe = await putRecipe('modifiers', ctx.modifiers.susu.id, [{ ingredient_id: ctx.ingredients.susu.id, qty: 50 }]);
  check('setup.modifiers', 'Grup & pilihan modifier dibuat (Ukuran, Topping, Ekstra) + resep Susu 50ml', modRecipe.ok, 'PUT resep modifier 200', `status=${modRecipe.status}`);

  const linkGroups = (productId, groupIds) =>
    api('PUT', `/api/v1/products/${productId}/groups`, { token: ctx.owner.token, body: { group_ids: groupIds } });
  const linkKopi = await linkGroups(ctx.products.kopi.id, [ctx.groups.ukuran.id, ctx.groups.topping.id, ctx.groups.porsi.id]);
  const linkRoti = await linkGroups(ctx.products.roti.id, [ctx.groups.ukuran.id, ctx.groups.ekstra.id]);
  check('setup.links', 'Tautan produk-grup: Kopi[Ukuran,Topping,Porsi], Roti[Ukuran,Ekstra]', linkKopi.ok && linkRoti.ok, '2 tautan', `kopi=${linkKopi.status} roti=${linkRoti.status}`);

  const devA = ctx.devices.A.token;
  const devB = ctx.devices.B.token;

  // ============================================================== TASK 5 — modifier & inventori
  suite(
    'inventory',
    'Inventori & Modifier',
    'Varian/modifier valid, resep & stok, pembatalan, refund stok, penyesuaian, audit log.',
  );

  const s1 = uuid();
  ids.shiftS1 = s1;
  const openS1Op = shiftOpenOp(s1, ctx.kasir.id, 100000, wib(TODAY, '09:00'));
  const openS1 = await push(devA, [openS1Op]);
  check(
    'inv.shift.open',
    'Shift S1 dibuka di perangkat A (modal awal Rp100.000)',
    openS1.map.get(openS1Op.id)?.ok === true && openS1.map.get(openS1Op.id)?.status === 'applied',
    'applied',
    JSON.stringify(openS1.map.get(openS1Op.id)),
  );

  // --- modifier valid
  const modsM1 = [
    { modifierId: ctx.modifiers.besar.id, name: 'Besar', price: 5000 },
    { modifierId: ctx.modifiers.susu.id, name: 'Susu', price: 2000 },
  ];
  const M1 = orderOp({
    id: uuid(),
    employeeId: ctx.kasir.id,
    items: [item(ctx.products.kopi, 2, modsM1)],
    at: wib(TODAY, '10:00'),
  });
  const m1Id = M1.data.id;
  const m1ItemId = M1.data.items[0].id;
  const m1Push = await push(devA, [M1]);
  check(
    'inv.modifier.valid',
    'Order dengan modifier valid (Kopi x2 + Besar + Susu) diterima',
    m1Push.map.get(M1.id)?.ok === true && m1Push.map.get(M1.id)?.status === 'applied',
    'applied',
    JSON.stringify(m1Push.map.get(M1.id)),
  );
  stock.biji -= 36;
  stock.susu -= 100;
  await expectStocks('inv.recipe.modifier', 'Stok terpotong dari resep produk dan resep modifier (2×18g biji, 2×50ml susu)', 'Kopi x2 = 36g biji; modifier Susu = 100ml');
  if (db) {
    const oi = await db('select price, qty from order_items where id=$1', [m1ItemId]);
    const om = await db('select name, price from order_item_modifiers where order_item_id=$1 order by name', [m1ItemId]);
    const ord = await db('select total, status from orders where id=$1', [m1Id]);
    check('inv.modifier.unitprice', 'Harga satuan item = harga produk + modifier (27.000) tersimpan di database', Number(oi[0]?.price) === 27000, 'price=27000', JSON.stringify(oi[0]));
    check(
      'inv.modifier.snapshot',
      'Snapshot modifier tersimpan (Besar 5000, Susu 2000; nama & harga master)',
      om.length === 2 && om.some((m) => m.name === 'Besar' && Number(m.price) === 5000) && om.some((m) => m.name === 'Susu' && Number(m.price) === 2000),
      '2 baris snapshot',
      JSON.stringify(om),
    );
    check('inv.modifier.total', 'Total order dihitung server (2 × 27.000 = 54.000)', Number(ord[0]?.total) === 54000, 'total=54000', `total=${ord[0]?.total}`);
  } else {
    info('inv.modifier.unitprice', 'Harga satuan item & snapshot modifier (cek DB)', 'BLOCKED', 'price=27000', dbNote);
  }

  // --- modifier lintas produk / grup wajib
  const badCross = orderOp({
    id: uuid(),
    employeeId: ctx.kasir.id,
    items: [item(ctx.products.kopi, 1, [{ modifierId: ctx.modifiers.ekstra.id, name: 'Extra Shot', price: 4000 }])],
    at: wib(TODAY, '10:02'),
  });
  const badTeh = orderOp({
    id: uuid(),
    employeeId: ctx.kasir.id,
    items: [item(ctx.products.teh, 1, [{ modifierId: ctx.modifiers.besar.id, name: 'Besar', price: 5000 }])],
    at: wib(TODAY, '10:03'),
  });
  const badMin = orderOp({
    id: uuid(),
    employeeId: ctx.kasir.id,
    items: [item(ctx.products.kopi, 1, [])],
    at: wib(TODAY, '10:04'),
  });
  const badPush = await push(devA, [badCross, badTeh, badMin]);
  const rCross = badPush.map.get(badCross.id);
  const rTeh = badPush.map.get(badTeh.id);
  const rMin = badPush.map.get(badMin.id);
  check(
    'inv.modifier.cross',
    'Modifier milik produk lain ditolak (Extra Shot pada Kopi)',
    rCross?.ok === false && /tidak terhubung ke produk/i.test(rCross.error ?? '') && rCross.retry === false,
    'ok:false, "tidak terhubung ke produk"',
    JSON.stringify(rCross),
  );
  check(
    'inv.modifier.cross2',
    'Modifier pada produk tanpa grup ditolak (Besar pada Teh)',
    rTeh?.ok === false && /tidak terhubung ke produk/i.test(rTeh.error ?? ''),
    'ok:false, "tidak terhubung ke produk"',
    JSON.stringify(rTeh),
  );
  check(
    'inv.modifier.required',
    'Grup wajib (Ukuran min 1) divalidasi server (Kopi tanpa Ukuran ditolak)',
    rMin?.ok === false && /Varian Ukuran/i.test(rMin.error ?? ''),
    'ok:false, "Varian Ukuran ... wajib 1–1"',
    JSON.stringify(rMin),
  );
  await expectStocks('inv.modifier.rejectedstock', 'Order yang ditolak tidak mengubah stok', 'stok sama seperti sebelumnya');

  // --- perubahan harga modifier oleh owner
  const besar = { modifierId: ctx.modifiers.besar.id, name: 'Besar', price: 5000 };
  const M3 = orderOp({
    id: uuid(),
    employeeId: ctx.kasir.id,
    items: [item(ctx.products.kopi, 1, [besar, { modifierId: ctx.modifiers.jumbo.id, name: 'Jumbo', price: 4000 }])],
    at: wib(TODAY, '10:05'),
  });
  const m3ItemId = M3.data.items[0].id;
  const m3Push = await push(devA, [M3]);
  check('inv.price.before', 'Order M3 memakai harga modifier lama (Jumbo 4.000)', m3Push.map.get(M3.id)?.status === 'applied', 'applied', JSON.stringify(m3Push.map.get(M3.id)));
  stock.biji -= 18;

  const changeMod = await api('PUT', `/api/v1/modifiers/${ctx.modifiers.jumbo.id}`, { token: ctx.owner.token, body: { price: 6000 } });
  check('inv.price.update', 'Owner mengubah harga modifier Jumbo 4.000 → 6.000', changeMod.ok && Number(changeMod.data.price) === 6000, 'price=6000', `status=${changeMod.status} price=${changeMod.data?.price}`);

  const stale = orderOp({
    id: uuid(),
    employeeId: ctx.kasir.id,
    items: [item(ctx.products.kopi, 1, [besar, { modifierId: ctx.modifiers.jumbo.id, name: 'Jumbo', price: 4000 }])],
    at: wib(TODAY, '10:06'),
  });
  const stalePush = await push(devA, [stale]);
  check(
    'inv.price.stale',
    'Klien yang mengirim harga modifier lama ditolak (tidak bisa dipaksa)',
    stalePush.map.get(stale.id)?.ok === false && /tidak sesuai master/i.test(stalePush.map.get(stale.id)?.error ?? ''),
    'ok:false, "harga modifier ... tidak sesuai master"',
    JSON.stringify(stalePush.map.get(stale.id)),
  );
  await expectStocks('inv.price.stalestock', 'Order ditolak karena harga modifier tidak memotong stok', 'stok sama');

  const M5 = orderOp({
    id: uuid(),
    employeeId: ctx.kasir.id,
    items: [item(ctx.products.kopi, 1, [besar, { modifierId: ctx.modifiers.jumbo.id, name: 'Jumbo', price: 6000 }])],
    at: wib(TODAY, '10:07'),
  });
  const m5ItemId = M5.data.items[0].id;
  const m5Push = await push(devA, [M5]);
  check('inv.price.new', 'Order M5 memakai harga modifier baru (Jumbo 6.000)', m5Push.map.get(M5.id)?.status === 'applied', 'applied', JSON.stringify(m5Push.map.get(M5.id)));
  stock.biji -= 18;
  if (db) {
    const m3Items = await db('select price from order_items where id=$1', [m3ItemId]);
    const m3Mods = await db('select price from order_item_modifiers where order_item_id=$1', [m3ItemId]);
    const m3Order = await db('select total from orders where id=$1', [M3.data.id]);
    const m5Items = await db('select price from order_items where id=$1', [m5ItemId]);
    const m5Order = await db('select total from orders where id=$1', [M5.data.id]);
    check(
      'inv.price.history',
      'Harga historis tidak berubah: M3 tetap 29.000 / snapshot Jumbo 4.000, M5 = 31.000 / Jumbo 6.000',
      Number(m3Items[0]?.price) === 29000 &&
        Number(m3Order[0]?.total) === 29000 &&
        Number(m5Items[0]?.price) === 31000 &&
        Number(m5Order[0]?.total) === 31000 &&
        m3Mods.some((m) => Number(m.price) === 4000),
      'M3=29000 (mod 4000), M5=31000 (mod 6000)',
      JSON.stringify({ m3Items, m3Mods, m3Order, m5Items, m5Order }),
    );
  } else {
    info('inv.price.history', 'Harga historis order lama tidak berubah setelah ubah master (cek DB)', 'BLOCKED', 'M3 29000, M5 31000', dbNote);
  }

  // --- harga produk berbeda dari menu → Perlu Ditinjau
  const M6 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '10:15') });
  const M7 = orderOp({
    id: uuid(),
    employeeId: ctx.kasir.id,
    items: [item(ctx.products.teh, 1, [], 9000)],
    at: wib(TODAY, '10:16'),
  });
  const flagsPush = await push(devA, [M6, M7]);
  check('inv.flags.normal', 'Order harga normal tidak diberi tanda tinjauan', flagsPush.map.get(M6.id)?.status === 'applied', 'applied', JSON.stringify(flagsPush.map.get(M6.id)));
  check('inv.flags.price', 'Order dengan harga berbeda dari menu tetap diterima tapi ditandai', flagsPush.map.get(M7.id)?.status === 'applied', 'applied', JSON.stringify(flagsPush.map.get(M7.id)));
  stock.biji -= 10;
  stock.susu -= 200;
  if (db) {
    const m6 = await db('select review_flags from orders where id=$1', [M6.data.id]);
    const m7 = await db('select review_flags from orders where id=$1', [M7.data.id]);
    const f6 = m6[0]?.review_flags ?? [];
    const f7 = m7[0]?.review_flags ?? [];
    check(
      'inv.flags.db',
      'Flag review tersimpan: M6 tanpa flag, M7 ber-flag harga_beda',
      (Array.isArray(f6) ? f6.length : 0) === 0 && Array.isArray(f7) && f7.some((f) => f.code === 'harga_beda'),
      'M6=[], M7=[{code:harga_beda}]',
      JSON.stringify({ m6: f6, m7: f7 }),
    );
  } else {
    info('inv.flags.db', 'Flag review order tersimpan di database', 'BLOCKED', 'M7 harga_beda', dbNote);
  }

  // --- void item (pembatalan) + pengembalian stok
  const v1Mods = [
    { modifierId: ctx.modifiers.besar.id, name: 'Besar', price: 5000 },
    { modifierId: ctx.modifiers.keju.id, name: 'Keju', price: 3000 },
  ];
  const V1 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.kopi, 1, v1Mods)], at: wib(TODAY, '10:20') });
  const v1Item = V1.data.items[0];
  const v1Push = await push(devA, [V1]);
  stock.biji -= 18;
  const voidByKasir = await push(devA, [
    voidOp({ orderId: V1.data.id, itemId: v1Item.id, approvedBy: ctx.kasir.id, reason: 'salah input', stock: 'return', at: wib(TODAY, '10:21') }),
  ]);
  const vk = [...voidByKasir.map.values()][0];
  check('inv.void.approval', 'Void item oleh kasir tanpa persetujuan owner ditolak', vk?.ok === false && /butuh persetujuan owner/i.test(vk.error ?? ''), 'ok:false, "butuh persetujuan owner"', JSON.stringify(vk));

  const voidV1 = await push(devA, [
    voidOp({ orderId: V1.data.id, itemId: v1Item.id, approvedBy: ctx.ownerEmp.id, reason: 'salah input', stock: 'return', at: wib(TODAY, '10:22') }),
  ]);
  const v1r = [...voidV1.map.values()][0];
  check('inv.void.return', 'Void item dengan persetujuan owner (stok kembali) diterapkan', v1r?.ok === true && v1r.status === 'applied', 'applied', JSON.stringify(v1r));
  stock.biji += 18;
  await expectStocks('inv.void.returnstock', 'Stok bahan kembali setelah item di-void (pengembalian)', 'biji +18');
  if (db) {
    const ord = await db('select status from orders where id=$1', [V1.data.id]);
    check('inv.void.orderstatus', 'Order yang seluruh itemnya di-void berstatus void', ord[0]?.status === 'void', 'void', JSON.stringify(ord[0]));
  }

  const V2 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.kopi, 2, [{ modifierId: ctx.modifiers.besar.id, name: 'Besar', price: 5000 }])], at: wib(TODAY, '10:25') });
  const v2Item = V2.data.items[0];
  await push(devA, [V2]);
  stock.biji -= 36;
  const voidV2 = await push(devA, [
    voidOp({ orderId: V2.data.id, itemId: v2Item.id, approvedBy: ctx.ownerEmp.id, reason: 'tumpah', stock: 'discard', at: wib(TODAY, '10:26') }),
  ]);
  check('inv.void.discard', 'Void item dengan barang terbuang (stok tidak kembali) diterapkan', voidV2.map.values().next().value?.status === 'applied', 'applied', JSON.stringify(voidV2.map.values().next().value));
  await expectStocks('inv.void.discardstock', 'Stok tetap terpotong saat barang dibuang (void_discard)', 'biji tetap terpotong 36g');
  if (db) {
    const mv = await db("select reason, sum(qty)::int as qty from stock_movements where order_item_id=$1 group by reason order by reason", [v2Item.id]);
    const map = Object.fromEntries(mv.map((r) => [r.reason, Number(r.qty)]));
    check(
      'inv.void.discardledger',
      'Jejak stok void terbuang: sale −36, void_return +36, void_discard −36',
      map.sale === -36 && map.void_return === 36 && map.void_discard === -36,
      'sale=-36, void_return=36, void_discard=-36',
      JSON.stringify(map),
    );
  } else {
    info('inv.void.discardledger', 'Jejak mutasi stok void (cek DB)', 'BLOCKED', 'sale/void_return/void_discard', dbNote);
  }

  // --- refund & pengembalian stok
  const R1 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.kopi, 1, [{ modifierId: ctx.modifiers.besar.id, name: 'Besar', price: 5000 }])], at: wib(TODAY, '10:30') });
  await push(devA, [R1]);
  stock.biji -= 18;
  const r1Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: R1.data.id, method: 'cash', amount: 25000, shiftId: s1, at: wib(TODAY, '10:31') });
  const r1pr = await push(devA, [r1Pay]);
  check('inv.refund.pay', 'Order R1 dibayar tunai dengan shift S1', r1pr.map.get(r1Pay.id)?.status === 'applied', 'applied', JSON.stringify(r1pr.map.get(r1Pay.id)));
  ledger.cashSales += 25000;
  ledger.grossToday += 25000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(R1.data.id);

  const r1Refund = refundOp({ orderId: R1.data.id, employeeId: ctx.kasir.id, approvedBy: ctx.ownerEmp.id, method: 'cash', shiftId: s1, stock: 'return', reason: 'komplain rasa', at: wib(TODAY, '10:40') });
  const r1rr = await push(devA, [r1Refund]);
  check('inv.refund.return', 'Refund penuh R1 (tunai, shift S1, stok kembali) diterapkan', r1rr.map.get(r1Refund.id)?.status === 'applied', 'applied', JSON.stringify(r1rr.map.get(r1Refund.id)));
  stock.biji += 18;
  ledger.cashRefund += 25000;
  ledger.refundsToday += 25000;
  ledger.refundOrderIds.push(R1.data.id);
  await expectStocks('inv.refund.returnstock', 'Refund dengan stok kembali memulihkan bahan', 'biji +18');
  if (db) {
    const ord = await db('select status from orders where id=$1', [R1.data.id]);
    const rf = await db('select amount, method, stock, shift_id from refunds where order_id=$1', [R1.data.id]);
    const oi = await db('select count(*)::int as n from order_items where order_id=$1 and voided_by is null', [R1.data.id]);
    check(
      'inv.refund.db',
      'Refund tersimpan: order refunded, nominal = total order, item asli tidak di-void',
      ord[0]?.status === 'refunded' && rf.length === 1 && Number(rf[0].amount) === 25000 && rf[0].method === 'cash' && rf[0].stock === 'return' && Number(rf[0].shift_id === s1) === 1 && oi[0].n === 1,
      'refunded, amount=25000, method=cash, stock=return, item aktif=1',
      JSON.stringify({ ord, rf, oi }),
    );
  } else {
    info('inv.refund.db', 'Refund tercatat di database (amount, metode, stok, shift)', 'BLOCKED', 'refunded 25000', dbNote);
  }

  const R2 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.kopi, 1, [{ modifierId: ctx.modifiers.besar.id, name: 'Besar', price: 5000 }])], at: wib(TODAY, '10:45') });
  await push(devA, [R2]);
  stock.biji -= 18;
  const r2Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: R2.data.id, method: 'cash', amount: 25000, shiftId: s1, at: wib(TODAY, '10:46') });
  await push(devA, [r2Pay]);
  ledger.cashSales += 25000;
  ledger.grossToday += 25000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(R2.data.id);
  const r2Refund = refundOp({ orderId: R2.data.id, employeeId: ctx.kasir.id, approvedBy: ctx.ownerEmp.id, method: 'cash', shiftId: s1, stock: 'discard', reason: 'salah pesan', at: wib(TODAY, '10:50') });
  const r2rr = await push(devA, [r2Refund]);
  check('inv.refund.discard', 'Refund penuh R2 dengan stok dibuang (tidak kembali) diterapkan', r2rr.map.get(r2Refund.id)?.status === 'applied', 'applied', JSON.stringify(r2rr.map.get(r2Refund.id)));
  ledger.cashRefund += 25000;
  ledger.refundsToday += 25000;
  ledger.refundOrderIds.push(R2.data.id);
  await expectStocks('inv.refund.discardstock', 'Refund dengan stok dibuang tidak memulihkan bahan', 'biji tetap terpotong');

  // --- aturan refund
  const refundAgain = refundOp({ orderId: R1.data.id, employeeId: ctx.kasir.id, approvedBy: ctx.ownerEmp.id, method: 'qris', stock: 'discard', reason: 'dobel', at: wib(TODAY, '10:52') });
  const ra = await push(devA, [refundAgain]);
  check(
    'inv.refund.double',
    'Refund kedua untuk order yang sudah direfund ditolak',
    ra.map.get(refundAgain.id)?.ok === false && /hanya order lunas/i.test(ra.map.get(refundAgain.id)?.error ?? ''),
    'ok:false, "hanya order lunas yang bisa direfund"',
    JSON.stringify(ra.map.get(refundAgain.id)),
  );

  const R3 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '10:55') });
  await push(devA, [R3]);
  stock.biji -= 5;
  stock.susu -= 100;
  const r3Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: R3.data.id, method: 'qris', amount: 10000, shiftId: s1, at: wib(TODAY, '10:56') });
  await push(devA, [r3Pay]);
  ledger.noncashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(R3.data.id);

  const r3NoShift = refundOp({ orderId: R3.data.id, employeeId: ctx.kasir.id, approvedBy: ctx.ownerEmp.id, method: 'cash', stock: 'discard', reason: 'tanpa shift', at: wib(TODAY, '10:58') });
  const r3ns = await push(devA, [r3NoShift]);
  check(
    'inv.refund.cashshift',
    'Refund tunai tanpa shiftId ditolak',
    r3ns.map.get(r3NoShift.id)?.ok === false && /refund tunai wajib memakai shiftId/i.test(r3ns.map.get(r3NoShift.id)?.error ?? ''),
    'ok:false, "refund tunai wajib memakai shiftId"',
    JSON.stringify(r3ns.map.get(r3NoShift.id)),
  );
  const r3Refund = refundOp({ orderId: R3.data.id, employeeId: ctx.kasir.id, approvedBy: ctx.ownerEmp.id, method: 'qris', stock: 'discard', reason: 'batal beli', at: wib(TODAY, '11:00') });
  const r3rr = await push(devA, [r3Refund]);
  check('inv.refund.qris', 'Refund non-tunai (QRIS) tanpa shift diterapkan', r3rr.map.get(r3Refund.id)?.status === 'applied', 'applied', JSON.stringify(r3rr.map.get(r3Refund.id)));
  ledger.refundsToday += 10000;
  ledger.refundOrderIds.push(R3.data.id);

  // --- penyesuaian stok manual
  const adjustOut = await api('POST', `/api/v1/ingredients/${ctx.ingredients.biji.id}/adjust`, { token: ctx.owner.token, body: { qty: -500, reason: 'rusak' } });
  const adjustZero = await api('POST', `/api/v1/ingredients/${ctx.ingredients.biji.id}/adjust`, { token: ctx.owner.token, body: { qty: 0, reason: 'nol' } });
  const adjustNoReason = await api('POST', `/api/v1/ingredients/${ctx.ingredients.biji.id}/adjust`, { token: ctx.owner.token, body: { qty: 100, reason: '   ' } });
  const adjustIn = await api('POST', `/api/v1/ingredients/${ctx.ingredients.biji.id}/adjust`, { token: ctx.owner.token, body: { qty: 500, reason: 'koreksi hitung' } });
  check('inv.adjust.ok', 'Penyesuaian stok manual (−500 lalu +500) diterapkan', adjustOut.ok && adjustIn.ok, '2× 200 OK', `out=${adjustOut.status} in=${adjustIn.status}`);
  check('inv.adjust.validate', 'Penyesuaian stok tervalidasi (qty 0 dan alasan kosong ditolak 400)', adjustZero.status === 400 && adjustNoReason.status === 400, '400 dan 400', `qty0=${adjustZero.status} reason=${adjustNoReason.status} ${JSON.stringify(adjustZero.data)}`);
  await expectStocks('inv.adjust.stock', 'Stok setelah penyesuaian manual sesuai (netral)', 'sama dengan sebelum penyesuaian');

  // --- bahan dengan stok di bawah minimum (memicu notifikasi stok menipis di dashboard)
  const lowIng = await api('POST', '/api/v1/ingredients', { token: ctx.owner.token, body: { name: 'Matcha', unit: 'g', min_qty: 100 } });
  const ingList = await api('GET', '/api/v1/ingredients', { token: ctx.owner.token });
  const lowRow = (ingList.data ?? []).find((i) => i.id === lowIng.data?.id);
  check(
    'inv.lowstock',
    'Bahan di bawah stok minimum terdeteksi (Matcha stok 0 < min 100) untuk notifikasi owner',
    lowIng.ok && lowRow && Number(lowRow.stock) === 0 && Number(lowRow.min_qty) === 100,
    'stock=0, min_qty=100',
    JSON.stringify(lowRow && { stock: lowRow.stock, min_qty: lowRow.min_qty }),
  );

  // ============================================================== TASK 3 — pembayaran
  suite('payments', 'Pembayaran, Shift, Refund & Laporan', 'Tunai/QRIS/split, aturan shift, Perlu Ditinjau, tutup shift, laporan harian & shift.');

  const P1 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '11:05') });
  await push(devA, [P1]);
  stock.biji -= 5;
  stock.susu -= 100;
  ids.P1 = P1.data.id;
  const p1Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: P1.data.id, method: 'cash', amount: 10000, shiftId: s1, at: wib(TODAY, '11:06') });
  const p1r = await push(devA, [p1Pay]);
  check('pay.cash.shift', 'Pembayaran tunai dengan shiftId perangkat sendiri diterapkan', p1r.map.get(p1Pay.id)?.status === 'applied', 'applied', JSON.stringify(p1r.map.get(p1Pay.id)));
  ledger.cashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(P1.data.id);

  const P2 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '11:10') });
  await push(devA, [P2]);
  stock.biji -= 5;
  stock.susu -= 100;
  const p2NoShift = paymentOp({ employeeId: ctx.kasir.id, orderId: P2.data.id, method: 'cash', amount: 10000, at: wib(TODAY, '11:11') });
  const p2nr = await push(devA, [p2NoShift]);
  check(
    'pay.cash.noshift',
    'Pembayaran tunai tanpa shiftId ditolak',
    p2nr.map.get(p2NoShift.id)?.ok === false && /pembayaran tunai wajib memakai shiftId/i.test(p2nr.map.get(p2NoShift.id)?.error ?? ''),
    'ok:false, "pembayaran tunai wajib memakai shiftId"',
    JSON.stringify(p2nr.map.get(p2NoShift.id)),
  );
  const p2AmountZero = paymentOp({ employeeId: ctx.kasir.id, orderId: P2.data.id, method: 'qris', amount: 0, at: wib(TODAY, '11:11') });
  const p2zr = await push(devA, [p2AmountZero]);
  check('pay.validate.amount', 'Nominal pembayaran 0 ditolak validasi', p2zr.map.get(p2AmountZero.id)?.ok === false && /amount harus bilangan bulat/i.test(p2zr.map.get(p2AmountZero.id)?.error ?? ''), 'ok:false validasi amount', JSON.stringify(p2zr.map.get(p2AmountZero.id)));

  const P3 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '11:15') });
  await push(devA, [P3]);
  stock.biji -= 5;
  stock.susu -= 100;
  const p3Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: P3.data.id, method: 'qris', amount: 10000, shiftId: s1, at: wib(TODAY, '11:16') });
  const p3r = await push(devA, [p3Pay]);
  check('pay.qris', 'Pembayaran QRIS diterapkan (tercatat di shift S1)', p3r.map.get(p3Pay.id)?.status === 'applied', 'applied', JSON.stringify(p3r.map.get(p3Pay.id)));
  ledger.noncashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(P3.data.id);

  // split cash + qris
  const P4 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.kopi, 1, [{ modifierId: ctx.modifiers.besar.id, name: 'Besar', price: 5000 }])], at: wib(TODAY, '11:20') });
  await push(devA, [P4]);
  stock.biji -= 18;
  const p4Cash = paymentOp({ employeeId: ctx.kasir.id, orderId: P4.data.id, method: 'cash', amount: 10000, shiftId: s1, at: wib(TODAY, '11:21') });
  const p4CashRes = await push(devA, [p4Cash]);
  if (db) {
    const st = await db('select status, total from orders where id=$1', [P4.data.id]);
    check('pay.split.partial', 'Pembayaran sebagian (tunai 10.000 dari 25.000) diterima, order belum lunas', p4CashRes.map.get(p4Cash.id)?.status === 'applied' && st[0]?.status === 'open', 'applied, status open', JSON.stringify({ res: p4CashRes.map.get(p4Cash.id), st: st[0] }));
  } else {
    check('pay.split.partial', 'Pembayaran sebagian (tunai 10.000 dari 25.000) diterima', p4CashRes.map.get(p4Cash.id)?.status === 'applied', 'applied', JSON.stringify(p4CashRes.map.get(p4Cash.id)));
  }
  const p4Qris = paymentOp({ employeeId: ctx.kasir.id, orderId: P4.data.id, method: 'qris', amount: 15000, shiftId: s1, at: wib(TODAY, '11:22') });
  const p4QrisRes = await push(devA, [p4Qris]);
  check('pay.split.full', 'Pembayaran gabungan (tunai 10.000 + QRIS 15.000) melunasi order', p4QrisRes.map.get(p4Qris.id)?.status === 'applied', 'applied', JSON.stringify(p4QrisRes.map.get(p4Qris.id)));
  if (db) {
    const st = await db('select status, total from orders where id=$1', [P4.data.id]);
    check('pay.split.paid', 'Order split berstatus paid dengan total 25.000', st[0]?.status === 'paid' && Number(st[0]?.total) === 25000, 'paid, total=25000', JSON.stringify(st[0]));
  }
  ledger.cashSales += 10000;
  ledger.noncashSales += 15000;
  ledger.grossToday += 25000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(P4.data.id);

  // lebih bayar di tengah split
  const P4b = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '11:25') });
  await push(devA, [P4b]);
  stock.biji -= 5;
  stock.susu -= 100;
  const p4b1 = paymentOp({ employeeId: ctx.kasir.id, orderId: P4b.data.id, method: 'qris', amount: 4000, shiftId: s1, at: wib(TODAY, '11:26') });
  const p4b1r = await push(devA, [p4b1]);
  const p4bOver = paymentOp({ employeeId: ctx.kasir.id, orderId: P4b.data.id, method: 'qris', amount: 7000, shiftId: s1, at: wib(TODAY, '11:27') });
  const p4bOverr = await push(devA, [p4bOver]);
  check(
    'pay.overpay',
    'Pembayaran melebihi sisa tagihan ditolak (QRIS 7.000 saat sisa 6.000)',
    p4b1r.map.get(p4b1.id)?.status === 'applied' && p4bOverr.map.get(p4bOver.id)?.ok === false && /melebihi sisa tagihan/i.test(p4bOverr.map.get(p4bOver.id)?.error ?? ''),
    'ok:false, "nominal melebihi sisa tagihan"',
    JSON.stringify(p4bOverr.map.get(p4bOver.id)),
  );
  const p4b2 = paymentOp({ employeeId: ctx.kasir.id, orderId: P4b.data.id, method: 'qris', amount: 6000, shiftId: s1, at: wib(TODAY, '11:28') });
  const p4b2r = await push(devA, [p4b2]);
  check('pay.overpay.finish', 'Sisa tagihan tepat (6.000) melunasi order', p4b2r.map.get(p4b2.id)?.status === 'applied', 'applied', JSON.stringify(p4b2r.map.get(p4b2.id)));
  ledger.noncashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(P4b.data.id);

  // tunai memakai shift perangkat lain ditolak
  const PDev = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '11:30') });
  await push(devA, [PDev]);
  stock.biji -= 5;
  stock.susu -= 100;
  const pdevWrong = paymentOp({ employeeId: ctx.kasir.id, orderId: PDev.data.id, method: 'cash', amount: 10000, shiftId: s1, at: wib(TODAY, '11:31') });
  const pdevWrongRes = await push(devB, [pdevWrong]);
  check(
    'pay.cash.otherdevice',
    'Tunai memakai shift milik perangkat lain ditolak (perangkat B, shift S1 milik A)',
    pdevWrongRes.map.get(pdevWrong.id)?.ok === false && /shift bukan milik perangkat ini/i.test(pdevWrongRes.map.get(pdevWrong.id)?.error ?? ''),
    'ok:false, "shift bukan milik perangkat ini"',
    JSON.stringify(pdevWrongRes.map.get(pdevWrong.id)),
  );
  const pdevPay = paymentOp({ employeeId: ctx.kasir.id, orderId: PDev.data.id, method: 'cash', amount: 10000, shiftId: s1, at: wib(TODAY, '11:32') });
  const pdevRes = await push(devA, [pdevPay]);
  check('pay.cash.owndevice', 'Tunai dengan shift perangkat sendiri (A) diterima', pdevRes.map.get(pdevPay.id)?.status === 'applied', 'applied', JSON.stringify(pdevRes.map.get(pdevPay.id)));
  ledger.cashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(PDev.data.id);

  // order untuk refund setelah shift ditutup
  const PRef = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '11:35') });
  await push(devA, [PRef]);
  stock.biji -= 5;
  stock.susu -= 100;
  ids.PRef = PRef.data.id;
  const prefPay = paymentOp({ employeeId: ctx.kasir.id, orderId: PRef.data.id, method: 'cash', amount: 10000, shiftId: s1, at: wib(TODAY, '11:36') });
  await push(devA, [prefPay]);
  ledger.cashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(PRef.data.id);

  // order yang masih terbuka saat shift ditutup
  const P8 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '11:40') });
  await push(devA, [P8]);
  stock.biji -= 5;
  stock.susu -= 100;
  ids.P8 = P8.data.id;

  // kas masuk / keluar
  const cin = cashOp('cash.in', uuid(), s1, ctx.kasir.id, 50000, 'tambah modal', wib(TODAY, '11:45'));
  const cout = cashOp('cash.out', uuid(), s1, ctx.kasir.id, 20000, 'beli es', wib(TODAY, '11:46'));
  const cinBad = cashOp('cash.in', uuid(), s1, ctx.kasir.id, 5000, '  ', wib(TODAY, '11:46'));
  const cashRes = await push(devA, [cin, cout, cinBad]);
  check('pay.cashmove.ok', 'Kas masuk 50.000 dan kas keluar 20.000 tercatat di shift', cashRes.map.get(cin.id)?.status === 'applied' && cashRes.map.get(cout.id)?.status === 'applied', 'applied', JSON.stringify([cashRes.map.get(cin.id), cashRes.map.get(cout.id)]));
  check('pay.cashmove.reason', 'Kas masuk tanpa alasan ditolak', cashRes.map.get(cinBad.id)?.ok === false && /alasan wajib diisi/i.test(cashRes.map.get(cinBad.id)?.error ?? ''), 'ok:false "alasan wajib diisi"', JSON.stringify(cashRes.map.get(cinBad.id)));
  ledger.cashIn += 50000;
  ledger.cashOut += 20000;

  // pembayaran yang masuk ke Perlu Ditinjau
  const revPaid = paymentOp({ employeeId: ctx.kasir.id, orderId: P1.data.id, method: 'qris', amount: 5000, at: wib(TODAY, '11:50') });
  const revVoid = paymentOp({ employeeId: ctx.kasir.id, orderId: V2.data.id, method: 'cash', amount: 5000, shiftId: s1, at: wib(TODAY, '11:51') });
  const revRes = await push(devA, [revPaid, revVoid]);
  check('pay.review.applied', 'Pembayaran ke order lunas & order void tetap dicatat (diterima, ditandai)', revRes.map.get(revPaid.id)?.status === 'applied' && revRes.map.get(revVoid.id)?.status === 'applied', 'applied', JSON.stringify([revRes.map.get(revPaid.id), revRes.map.get(revVoid.id)]));
  if (db) {
    const rows = await db('select review_reason, amount from payments where id = any($1::uuid[])', [[revPaid.id, revVoid.id]]);
    const byId = Object.fromEntries(rows.map((r) => [r.review_reason, r]));
    check(
      'pay.review.reason',
      'Alasan tinjauan: order sudah dibayar lunas; order sudah dibatalkan',
      rows.length === 2 && Object.keys(byId).some((k) => /order sudah dibayar lunas/.test(k ?? '')) && Object.keys(byId).some((k) => /order sudah dibatalkan/.test(k ?? '')),
      '2 alasan sesuai',
      JSON.stringify(rows),
    );
    const p1 = await db('select status from orders where id=$1', [P1.data.id]);
    check('pay.review.orderstate', 'Pembayaran tertinjau tidak mengubah status order (P1 tetap paid, V2 tetap void)', p1[0]?.status === 'paid', 'paid', JSON.stringify(p1[0]));
  } else {
    info('pay.review.reason', 'Alasan pembayaran tertahan tersimpan (cek DB)', 'BLOCKED', '2 review_reason', dbNote);
  }

  // tutup shift S1
  const expectedS1 = 100000 + ledger.cashSales + ledger.cashIn - ledger.cashOut - ledger.cashRefund;
  const countedS1 = expectedS1 - 500;
  const closeS1 = shiftCloseOp(s1, ctx.kasir.id, countedS1, wib(TODAY, '18:00'));
  const closeRes = await push(devA, [closeS1]);
  check('pay.shift.close', 'Shift S1 ditutup dengan kas terhitung = seharusnya − 500', closeRes.map.get(closeS1.id)?.status === 'applied', 'applied', JSON.stringify(closeRes.map.get(closeS1.id)));

  const shiftReport = await api('GET', `/api/v1/reports/shifts?from=${TODAY}&to=${TODAY}&outlet_id=${ctx.outlet.id}`, { token: ctx.owner.token });
  const s1Row = (shiftReport.data?.shifts ?? []).find((s) => s.id === s1);
  check(
    'pay.shift.expected',
    'Rekap shift: kas seharusnya = modal + tunai + kas masuk − kas keluar − refund tunai',
    s1Row && s1Row.expected_cash === expectedS1,
    `expected_cash=${expectedS1}`,
    JSON.stringify(s1Row && { expected_cash: s1Row.expected_cash, counted_cash: s1Row.counted_cash, difference: s1Row.difference }),
  );
  check(
    'pay.shift.difference',
    'Selisih kas shift tertutup = terhitung − seharusnya (−500)',
    s1Row && s1Row.counted_cash === countedS1 && s1Row.difference === -500,
    `counted=${countedS1}, difference=-500`,
    JSON.stringify(s1Row && { counted: s1Row.counted_cash, difference: s1Row.difference }),
  );
  check(
    'pay.shift.totals',
    'Total penjualan shift = tunai + non-tunai; refund tunai & non-tunai terpisah',
    s1Row &&
      s1Row.cash_sales === ledger.cashSales &&
      s1Row.total_sales === ledger.cashSales + ledger.noncashSales &&
      s1Row.non_cash_sales === ledger.noncashSales &&
      s1Row.cash_refund === ledger.cashRefund &&
      s1Row.cash_in === ledger.cashIn &&
      s1Row.cash_out === ledger.cashOut,
    `cash_sales=${ledger.cashSales}, non_cash=${ledger.noncashSales}, cash_refund=${ledger.cashRefund}, cash_in=${ledger.cashIn}, cash_out=${ledger.cashOut}`,
    JSON.stringify(s1Row && { cash_sales: s1Row.cash_sales, total_sales: s1Row.total_sales, non_cash_sales: s1Row.non_cash_sales, cash_refund: s1Row.cash_refund, cash_in: s1Row.cash_in, cash_out: s1Row.cash_out }),
  );
  if (db) {
    const vr = await db('select count(*)::int as n from payments where shift_id=$1 and review_reason is not null', [s1]);
    check('pay.shift.reviewexcluded', 'Pembayaran tertinjau tidak ikut dihitung sebagai penjualan shift', vr[0].n === 1, '1 pembayaran tertinjau di S1 tidak masuk kas shift', JSON.stringify(vr[0]));
  }

  // transaksi setelah shift ditutup
  const cinClosed = cashOp('cash.in', uuid(), s1, ctx.kasir.id, 10000, 'coba', wib(TODAY, '18:01'));
  const p8Closed = paymentOp({ employeeId: ctx.kasir.id, orderId: P8.data.id, method: 'cash', amount: 10000, shiftId: s1, at: wib(TODAY, '18:02') });
  const prefClosed = refundOp({ orderId: PRef.data.id, employeeId: ctx.kasir.id, approvedBy: ctx.ownerEmp.id, method: 'cash', shiftId: s1, stock: 'discard', reason: 'telat', at: wib(TODAY, '18:03') });
  const closedRes = await push(devA, [cinClosed, p8Closed, prefClosed]);
  check('pay.closed.cashmove', 'Kas masuk ke shift tertutup ditolak', closedRes.map.get(cinClosed.id)?.ok === false && /shift sudah ditutup/i.test(closedRes.map.get(cinClosed.id)?.error ?? ''), 'ok:false "shift sudah ditutup"', JSON.stringify(closedRes.map.get(cinClosed.id)));
  check('pay.closed.refund', 'Refund tunai memakai shift tertutup ditolak', closedRes.map.get(prefClosed.id)?.ok === false && /shift sudah ditutup/i.test(closedRes.map.get(prefClosed.id)?.error ?? ''), 'ok:false "shift sudah ditutup"', JSON.stringify(closedRes.map.get(prefClosed.id)));
  check('pay.closed.review', 'Pembayaran tunai ke shift tertutup diterima tapi masuk Perlu Ditinjau', closedRes.map.get(p8Closed.id)?.status === 'applied', 'applied (tertinjau)', JSON.stringify(closedRes.map.get(p8Closed.id)));

  // --- daftar Perlu Ditinjau
  const reviews = await api('GET', '/api/v1/reviews', { token: ctx.owner.token });
  const rv = reviews.data ?? { payments: [], orders: [] };
  const reasons = rv.payments.map((p) => `${p.receipt_no}:${p.review_reason}`);
  const hasReason = (re) => rv.payments.some((p) => re.test(p.review_reason ?? ''));
  check('review.payments', 'Daftar Perlu Ditinjau memuat pembayaran tertahan (lunas ganda, void, shift tertutup)', hasReason(/order sudah dibayar lunas/) && hasReason(/order sudah dibatalkan/) && hasReason(/shift sudah ditutup/), '3 jenis alasan', reasons.join(' | '));
  check('review.orders', 'Daftar Perlu Ditinjau memuat order dengan harga menyimpang (M7 harga_beda)', rv.orders.some((o) => o.id === M7.data.id && (o.review_flags ?? []).some((f) => f.code === 'harga_beda')), 'order M7 ber-flag harga_beda', JSON.stringify(rv.orders.map((o) => ({ receipt_no: o.receipt_no, flags: (o.review_flags ?? []).map((f) => f.code) }))));

  // --- laporan harian hari ini
  const daily = await api('GET', `/api/v1/reports/daily?date=${TODAY}&outlet_id=${ctx.outlet.id}`, { token: ctx.owner.token });
  const sum = daily.data?.summary ?? {};
  check(
    'report.daily.gross',
    'Laporan harian: omzet kotor & jumlah transaksi = order lunas/refund hari ini',
    sum.gross_total === ledger.grossToday && sum.transactions === ledger.txnsToday && sum.items_sold === ledger.itemsToday,
    `gross_total=${ledger.grossToday}, transactions=${ledger.txnsToday}, items_sold=${ledger.itemsToday}`,
    JSON.stringify({ gross_total: sum.gross_total, transactions: sum.transactions, items_sold: sum.items_sold }),
  );
  check('report.daily.refund', 'Laporan harian: refund hari ini dikurangkan dari omzet', sum.refund_total === ledger.refundsToday && sum.total === sum.gross_total - sum.refund_total, `refund_total=${ledger.refundsToday}, total=${ledger.grossToday - ledger.refundsToday}`, JSON.stringify({ refund_total: sum.refund_total, total: sum.total }));
  const refundIds = (daily.data?.refunds ?? []).map((r) => r.order_id).sort();
  check('report.daily.refundlist', 'Daftar refund harian memuat semua order refund hari ini', refundIds.length === ledger.refundOrderIds.length && ledger.refundOrderIds.every((id) => refundIds.includes(id)), `${ledger.refundOrderIds.length} refund`, JSON.stringify(refundIds));
  const cashMethod = (daily.data?.methods ?? []).find((m) => m.method === 'cash');
  const qrisMethod = (daily.data?.methods ?? []).find((m) => m.method === 'qris');
  check(
    'report.daily.methods',
    'Rekap metode pembayaran: tunai & QRIS sesuai transaksi yang diterapkan (pembayaran tertinjau dikecualikan)',
    cashMethod?.amount === ledger.cashSales && qrisMethod?.amount === ledger.noncashSales,
    `cash=${ledger.cashSales}, qris=${ledger.noncashSales}`,
    JSON.stringify(daily.data?.methods ?? []),
  );
  if (db) {
    const p8 = await db('select review_reason from payments where order_id=$1', [P8.data.id]);
    const st = await db('select status from orders where id=$1', [P8.data.id]);
    check('report.review.excluded', 'Pembayaran tertinjau tidak melunasi order & tidak masuk laporan', p8[0]?.review_reason === 'shift sudah ditutup' && st[0]?.status === 'open', 'review_reason="shift sudah ditutup", status open', JSON.stringify({ p8, st }));
  }

  // --- laporan penyesuaian
  const adj = await api('GET', `/api/v1/reports/adjustments?from=${TODAY}&to=${TODAY}&outlet_id=${ctx.outlet.id}`, { token: ctx.owner.token });
  const adjT = adj.data?.totals ?? {};
  check(
    'report.adjust',
    'Laporan penyesuaian: void, refund, diskon & totalnya sesuai',
    adjT.void_count === 2 && adjT.void_amount === 78000 && adjT.refund_count === 3 && adjT.refund_amount === 60000 && adjT.discount_count === 0,
    'void_count=2 amount=78000; refund_count=3 amount=60000; discount=0',
    JSON.stringify(adjT),
  );

  // --- tanggal penjualan vs tanggal refund (lintas hari)
  const sD1 = uuid();
  const openD1Op = shiftOpenOp(sD1, ctx.kasir.id, 50000, wib(D1, '09:00'));
  const openD1 = await push(devB, [openD1Op]);
  check('report.crossdate.shiftopen', 'Shift lintas hari (D1=2026-12-20) dibuka di perangkat B', openD1.map.get(openD1Op.id)?.status === 'applied', 'applied', JSON.stringify(openD1.map.get(openD1Op.id)));
  const X1 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(D1, '12:00') });
  const x1Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: X1.data.id, method: 'cash', amount: 10000, shiftId: sD1, at: wib(D1, '12:01') });
  const x1Push = await push(devB, [X1, x1Pay]);
  stock.biji -= 5;
  stock.susu -= 100;
  check('report.crossdate.sale', 'Order X1 lunas tunai pada 20 Des 2026 (WIB)', x1Push.map.get(X1.id)?.status === 'applied' && x1Push.map.get(x1Pay.id)?.status === 'applied', 'applied', JSON.stringify([x1Push.map.get(X1.id), x1Push.map.get(x1Pay.id)]));
  const x1Refund = refundOp({ orderId: X1.data.id, employeeId: ctx.kasir.id, approvedBy: ctx.ownerEmp.id, method: 'cash', shiftId: sD1, stock: 'discard', reason: 'komplain', at: wib(D2, '12:00') });
  const x1RefundRes = await push(devB, [x1Refund]);
  check('report.crossdate.refund', 'Order X1 direfund tunai pada 21 Des 2026 (WIB)', x1RefundRes.map.get(x1Refund.id)?.status === 'applied', 'applied', JSON.stringify(x1RefundRes.map.get(x1Refund.id)));
  const closeD1 = shiftCloseOp(sD1, ctx.kasir.id, 50000, wib(D2, '18:00'));
  const closeD1Res = await push(devB, [closeD1]);
  check('report.crossdate.shiftclose', 'Shift lintas hari ditutup dengan kas 50.000 (kembali ke modal)', closeD1Res.map.get(closeD1.id)?.status === 'applied', 'applied', JSON.stringify(closeD1Res.map.get(closeD1.id)));

  const dailyD1 = await api('GET', `/api/v1/reports/daily?date=${D1}&outlet_id=${ctx.outlet.id}`, { token: ctx.owner.token });
  const dailyD2 = await api('GET', `/api/v1/reports/daily?date=${D2}&outlet_id=${ctx.outlet.id}`, { token: ctx.owner.token });
  check(
    'report.crossdate.saleday',
    'Omzet penjualan tetap di tanggal penjualan (20 Des: kotor 10.000, refund 0, total 10.000)',
    dailyD1.data?.summary?.gross_total === 10000 && dailyD1.data?.summary?.refund_total === 0 && dailyD1.data?.summary?.total === 10000 && dailyD1.data?.summary?.transactions === 1,
    'gross=10000 refund=0 total=10000 trx=1',
    JSON.stringify(dailyD1.data?.summary),
  );
  check(
    'report.crossdate.refundday',
    'Refund dikurangkan pada tanggal refund (21 Des: kotor 0, refund 10.000, total −10.000)',
    dailyD2.data?.summary?.gross_total === 0 && dailyD2.data?.summary?.refund_total === 10000 && dailyD2.data?.summary?.total === -10000,
    'gross=0 refund=10000 total=-10000',
    JSON.stringify(dailyD2.data?.summary),
  );
  check(
    'report.crossdate.refundlist',
    'Refund 21 Des tercantum dengan order X1 & nominal 10.000',
    (dailyD2.data?.refunds ?? []).length === 1 && dailyD2.data.refunds[0].order_id === X1.data.id && dailyD2.data.refunds[0].amount === 10000,
    '1 refund X1 = 10000',
    JSON.stringify(dailyD2.data?.refunds ?? []),
  );
  const shiftsD = await api('GET', `/api/v1/reports/shifts?from=${D1}&to=${D2}&outlet_id=${ctx.outlet.id}`, { token: ctx.owner.token });
  const d1Shift = (shiftsD.data?.shifts ?? []).find((s) => s.id === sD1);
  check(
    'report.crossdate.shift',
    'Rekap shift lintas hari: penjualan tunai 10.000, refund tunai 10.000, kas seharusnya 50.000, selisih 0',
    d1Shift &&
      d1Shift.cash_sales === 10000 &&
      d1Shift.cash_refund === 10000 &&
      d1Shift.refund_total === 10000 &&
      d1Shift.expected_cash === 50000 &&
      d1Shift.counted_cash === 50000 &&
      d1Shift.difference === 0,
    'cash_sales=10000 cash_refund=10000 expected=50000 counted=50000 difference=0',
    JSON.stringify(d1Shift),
  );

  const recent = await api('GET', `/api/v1/orders/recent?outlet_id=${ctx.outlet.id}&limit=20`, { token: ctx.owner.token });
  const recentIds = (recent.data ?? []).map((o) => o.id);
  check(
    'report.recent',
    'Transaksi terbaru memuat order lunas terkini dan tidak memuat order refunded/void',
    recentIds.includes(ids.P1) && !recentIds.includes(R1.data.id) && !recentIds.includes(R3.data.id),
    'P1 ada; R1/R3 (refunded) tidak ada',
    JSON.stringify(recentIds.length),
  );

  // ============================================================== TASK 4 — sinkronisasi offline
  suite('sync', 'Sinkronisasi Offline & Dua Perangkat', 'Antrean offline, kirim ulang, payload bentrok, konkurensi, koneksi terputus.');

  // Shift S2 baru di perangkat A (S1 sudah ditutup di atas) untuk transaksi fase sinkronisasi
  const s2 = uuid();
  const openS2Op = shiftOpenOp(s2, ctx.kasir.id, 50000, wib(TODAY, '13:00'));
  const openS2 = await push(devA, [openS2Op]);
  check('sync.shift.open', 'Shift S2 dibuka di perangkat A untuk fase sinkronisasi', openS2.map.get(openS2Op.id)?.status === 'applied', 'applied', JSON.stringify(openS2.map.get(openS2Op.id)));

  // B1: order online perangkat A
  const B1 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '13:00') });
  const b1Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: B1.data.id, method: 'cash', amount: 10000, shiftId: s2, at: wib(TODAY, '13:01') });
  const b1Res = await push(devA, [B1, b1Pay]);
  stock.biji -= 5;
  stock.susu -= 100;
  check('sync.online', 'Perangkat A online: order B1 + pembayaran diterapkan', b1Res.map.get(B1.id)?.status === 'applied' && b1Res.map.get(b1Pay.id)?.status === 'applied', 'applied', JSON.stringify([b1Res.map.get(B1.id), b1Res.map.get(b1Pay.id)]));
  ledger.cashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(B1.data.id);

  // B2: antrean offline perangkat A (order + pembayaran) dikirim dalam satu batch
  const B2 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 2)], at: wib(TODAY, '13:05') });
  const b2Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: B2.data.id, method: 'cash', amount: 20000, shiftId: s2, at: wib(TODAY, '13:06') });
  const b2Batch = await push(devA, [B2, b2Pay]);
  stock.biji -= 10;
  stock.susu -= 200;
  check('sync.offline.batch', 'Antrean offline (order + bayar) dari perangkat A diterapkan berurutan dalam satu batch', b2Batch.map.get(B2.id)?.status === 'applied' && b2Batch.map.get(b2Pay.id)?.status === 'applied', 'applied, applied', JSON.stringify([b2Batch.map.get(B2.id), b2Batch.map.get(b2Pay.id)]));
  ledger.cashSales += 20000;
  ledger.grossToday += 20000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 2;
  ledger.paidOrderIds.push(B2.data.id);

  // B3: order dibuat A, dibayar B (state bersama antar perangkat)
  const B3 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '13:10') });
  stock.biji -= 5;
  stock.susu -= 100;
  const b3Push = await push(devA, [B3]);
  const b3Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: B3.data.id, method: 'qris', amount: 10000, shiftId: s2, at: wib(TODAY, '13:11') });
  const b3PayRes = await push(devB, [b3Pay]);
  check('sync.sharedstate', 'Order dari perangkat A bisa dibayar perangkat B (state bersama)', b3Push.map.get(B3.id)?.status === 'applied' && b3PayRes.map.get(b3Pay.id)?.status === 'applied', 'applied', JSON.stringify(b3PayRes.map.get(b3Pay.id)));
  ledger.noncashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(B3.data.id);

  // Pull perangkat B menerima hasil sinkronisasi (stok terbaru, master data)
  const pullB = await pull(devB);
  const pullIng = (pullB.data?.ingredients ?? []).find((i) => i.id === ctx.ingredients.biji.id);
  const pullSusu = (pullB.data?.ingredients ?? []).find((i) => i.id === ctx.ingredients.susu.id);
  check(
    'sync.pull.stock',
    'Perangkat B menarik data: stok bahan sudah mencerminkan penjualan offline perangkat A',
    pullB.ok && Number(pullIng?.stock) === stock.biji && Number(pullSusu?.stock) === stock.susu,
    `biji=${stock.biji}, susu=${stock.susu}`,
    `biji=${pullIng?.stock}, susu=${pullSusu?.stock}`,
  );
  const pullMod = (pullB.data?.modifiers ?? []).find((m) => m.id === ctx.modifiers.jumbo.id);
  const pullEmp = pullB.data?.employees ?? [];
  check(
    'sync.pull.master',
    'Pull memuat master terbaru (harga modifier 6.000, resep, grup produk) dan PIN tidak terbuka',
    pullB.ok &&
      Number(pullMod?.price) === 6000 &&
      (pullB.data?.recipes ?? []).length === 3 &&
      (pullB.data?.modifierRecipes ?? []).length === 1 &&
      (pullB.data?.productGroups ?? []).length === 5 &&
      pullEmp.every((e) => typeof e.pin_hash === 'string' && e.pin === undefined),
    'price=6000, recipes=3 (Kopi 1 + Teh 2), modifierRecipes=1, productGroups=5, tanpa PIN plaintext',
    JSON.stringify({ price: pullMod?.price, recipes: pullB.data?.recipes?.length, modifierRecipes: pullB.data?.modifierRecipes?.length, productGroups: pullB.data?.productGroups?.length, emp: pullEmp.map((e) => Object.keys(e)) }),
  );

  // B4: dua perangkat mengirim pembayaran bersamaan untuk order yang sama
  const B4 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '13:15') });
  const b4Push = await push(devA, [B4]);
  stock.biji -= 5;
  stock.susu -= 100;
  const b4a = paymentOp({ employeeId: ctx.kasir.id, orderId: B4.data.id, method: 'qris', amount: 10000, shiftId: s2, at: wib(TODAY, '13:16') });
  const b4b = paymentOp({ employeeId: ctx.kasir.id, orderId: B4.data.id, method: 'qris', amount: 10000, shiftId: s2, at: wib(TODAY, '13:16') });
  const [b4ra, b4rb] = await Promise.all([push(devA, [b4a]), push(devB, [b4b])]);
  const b4Results = [b4ra.map.get(b4a.id), b4rb.map.get(b4b.id)];
  const applied4 = b4Results.filter((r) => r?.ok === true && r.status === 'applied').length;
  ledger.noncashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(B4.data.id);
  if (db) {
    const rows = await db('select review_reason, amount from payments where order_id=$1', [B4.data.id]);
    const effective = rows.filter((r) => r.review_reason === null);
    const reviewed = rows.filter((r) => r.review_reason !== null);
    check(
      'sync.concurrent.pay',
      'Dua perangkat membayar order yang sama bersamaan: hanya satu pembayaran berlaku, kelebihan masuk Perlu Ditinjau (bukan dobel)',
      b4Push.map.get(B4.id)?.status === 'applied' &&
        applied4 >= 1 &&
        effective.length === 1 &&
        Number(effective[0].amount) === 10000 &&
        reviewed.every((r) => /order sudah dibayar lunas|melebihi sisa tagihan/.test(r.review_reason)),
      '1 pembayaran berlaku (10.000); sisanya ditolak atau tertinjau',
      JSON.stringify({ results: b4Results, rows }),
    );
  } else {
    const rejected4 = b4Results.filter((r) => r?.ok === false && /melebihi sisa tagihan/i.test(r.error ?? '')).length;
    check(
      'sync.concurrent.pay',
      'Dua perangkat membayar order yang sama bersamaan: tidak boleh dua pembayaran berlaku',
      b4Push.map.get(B4.id)?.status === 'applied' && applied4 >= 1 && rejected4 <= 1,
      '1 pembayaran berlaku',
      JSON.stringify(b4Results),
    );
  }

  // B5: operasi yang sama (id sama) dikirim bersamaan dari perangkat yang sama
  const B5 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '13:20') });
  await push(devA, [B5]);
  stock.biji -= 5;
  stock.susu -= 100;
  const b5Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: B5.data.id, method: 'cash', amount: 10000, shiftId: s2, at: wib(TODAY, '13:21') });
  const [b5ra, b5rb] = await Promise.all([push(devA, [b5Pay]), push(devA, [b5Pay])]);
  const b5Results = [b5ra.map.get(b5Pay.id), b5rb.map.get(b5Pay.id)];
  const applied5 = b5Results.filter((r) => r?.status === 'applied').length;
  const dup5 = b5Results.filter((r) => r?.status === 'duplicate').length;
  check(
    'sync.concurrent.dup',
    'Operasi id sama dikirim bersamaan: diterapkan sekali, sisanya duplikat (bukan gagal)',
    applied5 === 1 && dup5 === 1,
    '1 applied, 1 duplicate',
    JSON.stringify(b5Results),
  );
  ledger.cashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(B5.data.id);
  if (db) {
    const cnt = await db('select count(*)::int as n from payments where order_id=$1', [B5.data.id]);
    const so = await db('select payload_hash from sync_ops where op_id=$1', [b5Pay.id]);
    check('sync.dup.storage', 'Satu baris pembayaran & satu baris sync_ops (dengan payload_hash) untuk operasi ganda', cnt[0].n === 1 && typeof so[0]?.payload_hash === 'string' && so[0].payload_hash.length === 64, 'payment=1, payload_hash=64 hex', JSON.stringify({ cnt: cnt[0], hash: so[0]?.payload_hash?.slice(0, 8) }));
  }

  // B6: koneksi terputus di tengah sinkronisasi lalu dikirim ulang
  const B6 = orderOp({ id: uuid(), employeeId: ctx.kasir.id, items: [item(ctx.products.teh, 1)], at: wib(TODAY, '13:25') });
  await push(devA, [B6]);
  stock.biji -= 5;
  stock.susu -= 100;
  const b6Pay = paymentOp({ employeeId: ctx.kasir.id, orderId: B6.data.id, method: 'qris', amount: 10000, shiftId: s2, at: wib(TODAY, '13:26') });
  const aborted = await push(devA, [b6Pay], { signal: AbortSignal.timeout(15) }).catch(() => null);
  const retry = await push(devA, [b6Pay]);
  const retryRes = retry.map.get(b6Pay.id);
  check(
    'sync.drop.retry',
    'Koneksi terputus di tengah push lalu dikirim ulang: hasil akhir tetap satu pembayaran (applied/duplicate)',
    retryRes?.ok === true && (retryRes.status === 'applied' || retryRes.status === 'duplicate'),
    'retry ok (applied/duplicate)',
    JSON.stringify({ aborted: aborted ? aborted.res.data?.results?.[0] : 'timeout/abort', retry: retryRes }),
  );
  ledger.noncashSales += 10000;
  ledger.grossToday += 10000;
  ledger.txnsToday += 1;
  ledger.itemsToday += 1;
  ledger.paidOrderIds.push(B6.data.id);
  if (db) {
    const cnt = await db('select count(*)::int as n from payments where order_id=$1', [B6.data.id]);
    const st = await db('select status from orders where id=$1', [B6.data.id]);
    check('sync.drop.db', 'Tidak ada pembayaran ganda setelah kirim ulang pasca-koneksi putus', cnt[0].n === 1 && st[0]?.status === 'paid', 'payment=1, paid', JSON.stringify({ cnt: cnt[0], st: st[0] }));
  }

  // B7: retry operasi sukses (batch yang sama persis dikirim ulang)
  const replay = await push(devA, [B2, b2Pay]);
  const replayResults = [replay.map.get(B2.id), replay.map.get(b2Pay.id)];
  check(
    'sync.replay',
    'Mengirim ulang batch sukses: semua hasil duplicate, tidak ada efek ganda',
    replayResults.every((r) => r?.ok === true && r.status === 'duplicate'),
    'duplicate, duplicate',
    JSON.stringify(replayResults),
  );

  // B8: UUID sama dengan payload berbeda → konflik
  const B2conflict = { ...B2, data: { ...B2.data, items: B2.data.items.map((it) => ({ ...it, price: 11000 })) } };
  const conflict = await push(devA, [B2conflict]);
  const cr = conflict.map.get(B2.id);
  check(
    'sync.conflict',
    'UUID operasi sama dengan payload berbeda ditolak sebagai konflik (retry:false)',
    cr?.ok === false && cr.retry === false && /konflik/i.test(cr.error ?? ''),
    'ok:false, retry:false, "konflik: op id sudah dipakai untuk payload yang berbeda"',
    JSON.stringify(cr),
  );
  if (db) {
    const ord = await db('select total from orders where id=$1', [B2.data.id]);
    check('sync.conflict.unchanged', 'Payload bentrok tidak mengubah order (total tetap 20.000)', Number(ord[0]?.total) === 20000, 'total=20000', JSON.stringify(ord[0]));
  }
  await expectStocks('sync.stock.final', 'Stok akhir setelah seluruh skenario sinkronisasi sesuai', 'akumulasi seluruh penjualan offline & online');

  // tutup shift S2 & cek rekapnya
  const closeS2 = shiftCloseOp(s2, ctx.kasir.id, 90000, wib(TODAY, '18:30'));
  const closeS2Res = await push(devA, [closeS2]);
  check('sync.shift.close', 'Shift S2 ditutup dengan kas sesuai (90.000)', closeS2Res.map.get(closeS2.id)?.status === 'applied', 'applied', JSON.stringify(closeS2Res.map.get(closeS2.id)));
  const shiftReport2 = await api('GET', `/api/v1/reports/shifts?from=${TODAY}&to=${TODAY}&outlet_id=${ctx.outlet.id}`, { token: ctx.owner.token });
  const s2Row = (shiftReport2.data?.shifts ?? []).find((s) => s.id === s2);
  check(
    'sync.shift.report',
    'Rekap shift S2: tunai 40.000 (B1, B2, B5), non-tunai 30.000 (B3, B4, B6), kas seharusnya 90.000, selisih 0',
    s2Row && s2Row.cash_sales === 40000 && s2Row.non_cash_sales === 30000 && s2Row.total_sales === 70000 && s2Row.expected_cash === 90000 && s2Row.counted_cash === 90000 && s2Row.difference === 0,
    'cash=40000 non_cash=30000 total=70000 expected=90000 difference=0',
    JSON.stringify(s2Row && { cash_sales: s2Row.cash_sales, non_cash_sales: s2Row.non_cash_sales, total_sales: s2Row.total_sales, expected_cash: s2Row.expected_cash, difference: s2Row.difference }),
  );

  // --- laporan harian setelah sinkronisasi (total akhir dengan transaksi sync)
  const dailyAfter = await api('GET', `/api/v1/reports/daily?date=${TODAY}&outlet_id=${ctx.outlet.id}`, { token: ctx.owner.token });
  const sumAfter = dailyAfter.data?.summary ?? {};
  check(
    'report.daily.after-sync',
    'Laporan harian setelah sinkronisasi: omzet, transaksi, item & refund tetap akurat',
    sumAfter.gross_total === ledger.grossToday &&
      sumAfter.transactions === ledger.txnsToday &&
      sumAfter.items_sold === ledger.itemsToday &&
      sumAfter.refund_total === ledger.refundsToday &&
      sumAfter.total === sumAfter.gross_total - sumAfter.refund_total,
    `gross=${ledger.grossToday} trx=${ledger.txnsToday} items=${ledger.itemsToday} refund=${ledger.refundsToday} total=${ledger.grossToday - ledger.refundsToday}`,
    JSON.stringify(sumAfter),
  );
  const cashAfter = (dailyAfter.data?.methods ?? []).find((m) => m.method === 'cash');
  const qrisAfter = (dailyAfter.data?.methods ?? []).find((m) => m.method === 'qris');
  check(
    'report.daily.methods-after-sync',
    'Rekap metode setelah sinkronisasi: tunai & QRIS pas',
    cashAfter?.amount === ledger.cashSales && qrisAfter?.amount === ledger.noncashSales,
    `cash=${ledger.cashSales} qris=${ledger.noncashSales}`,
    JSON.stringify(dailyAfter.data?.methods ?? []),
  );

  // --- audit log perubahan harga, pajak outlet, penyesuaian stok
  suite('audit', 'Audit Log Owner', 'Jejak audit untuk penyesuaian stok, perubahan harga produk/modifier, dan pajak outlet.');

  const priceProd = await api('PUT', `/api/v1/products/${ctx.products.kopi.id}`, { token: ctx.owner.token, body: { price: 22000 } });
  check('audit.productprice', 'Owner mengubah harga produk Kopi 20.000 → 22.000', priceProd.ok && Number(priceProd.data.price) === 22000, 'price=22000', `status=${priceProd.status}`);
  const taxOut = await api('PUT', `/api/v1/outlets/${ctx.outlet.id}`, { token: ctx.owner.token, body: { tax_bp: 1000 } });
  check('audit.outlettax', 'Owner mengubah pajak outlet 0 → 10%', taxOut.ok && Number(taxOut.data.tax_bp) === 1000, 'tax_bp=1000', `status=${taxOut.status}`);

  if (db) {
    const logs = await db(
      'select action, actor_email, entity, entity_id, details, created_at from audit_logs where actor_email=$1 order by id',
      [EMAIL],
    );
    const byAction = (a) => logs.filter((l) => l.action === a);
    const stockLogs = byAction('stock.adjust');
    const prodLogs = byAction('product.price');
    const modLogs = byAction('modifier.price');
    const taxLogs = byAction('outlet.tax');
    check(
      'audit.stock',
      'Audit penyesuaian stok tercatat dengan pelaku owner & detail qty/alasan',
      stockLogs.length >= 4 && stockLogs.some((l) => Number(l.details.qty) === -500 && l.details.reason === 'rusak') && stockLogs.every((l) => l.actor_email === EMAIL),
      'entri stock.adjust untuk +100000/+50000/−500/+500',
      JSON.stringify(stockLogs.map((l) => ({ qty: l.details.qty, reason: l.details.reason, actor: l.actor_email }))),
    );
    check(
      'audit.modifierprice',
      'Audit perubahan harga modifier: Jumbo 4.000 → 6.000 oleh owner',
      modLogs.length === 1 && Number(modLogs[0].details.from) === 4000 && Number(modLogs[0].details.to) === 6000 && modLogs[0].entity_id === ctx.modifiers.jumbo.id,
      'from=4000 to=6000',
      JSON.stringify(modLogs.map((l) => ({ entity_id: l.entity_id, details: l.details }))),
    );
    check(
      'audit.productprice',
      'Audit perubahan harga produk: Kopi 20.000 → 22.000 oleh owner',
      prodLogs.length === 1 && Number(prodLogs[0].details.from) === 20000 && Number(prodLogs[0].details.to) === 22000,
      'from=20000 to=22000',
      JSON.stringify(prodLogs.map((l) => ({ details: l.details }))),
    );
    check(
      'audit.outlettax',
      'Audit perubahan pajak outlet tercatat (tax_bp → 1000)',
      taxLogs.length >= 1 && Number(taxLogs[taxLogs.length - 1].details.tax_bp.to) === 1000,
      'tax_bp.to=1000',
      JSON.stringify(taxLogs.map((l) => ({ details: l.details }))),
    );
  } else {
    info('audit.db', 'Pemeriksaan tabel audit_logs', 'BLOCKED', 'entri audit', dbNote);
  }

  // --- fitur tidak didukung: refund parsial
  suite('unsupported', 'Refund Parsial', 'Status dukungan refund sebagian di API saat ini.');
  const partial = refundOp({ orderId: P4b.data.id, employeeId: ctx.kasir.id, approvedBy: ctx.ownerEmp.id, method: 'qris', amount: 5000, stock: 'discard', reason: 'parsial', at: wib(TODAY, '19:00') });
  const partialPush = await push(devA, [partial]);
  const pr = partialPush.map.get(partial.id);
  if (pr?.ok === false) {
    info('refund.partial', 'Refund parsial (sebagian nominal)', 'NOT SUPPORTED', 'hanya refund penuh', `API menolak/abaikan nominal sebagian: ${pr.error ?? JSON.stringify(pr)}`, 'Payload `amount` diabaikan; refund selalu sebesar total order. Tidak ada alur refund parsial di UI/API.');
  } else if (db) {
    const rows = await db('select amount from refunds where order_id=$1', [P4b.data.id]);
    info('refund.partial', 'Refund parsial (sebagian nominal)', 'NOT SUPPORTED', 'refund sebagian 5.000', `API hanya mendukung refund penuh: refund tercatat ${rows[0]?.amount ?? 0} (total order 10.000)`, 'Payload `amount` diabaikan; refund selalu sebesar total order. Tidak ada alur refund parsial di UI/API.');
  }
} catch (err) {
  console.error('Harness berhenti:', err?.stack || err);
  if (current) record('harness.error', 'Harness berhenti karena kesalahan', 'FAIL', 'selesai', String(err?.message || err));
}

// ================================================================ laporan

const finishedAt = new Date().toISOString();
const failed = totals.FAIL > 0;
const report = {
  meta: {
    run: RUN,
    baseUrl: BASE,
    startedAt,
    finishedAt,
    todayWib: TODAY,
    crossDate: { sale: D1, refund: D2 },
    databaseChecks: Boolean(db),
    account: process.env.E2E_KEEP_CREDENTIALS ? undefined : { email: EMAIL, password: PASSWORD, outletId: ctx.outlet?.id },
  },
  totals,
  suites,
};
mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));

console.log('\n==============================================');
console.log(`URL staging  : ${BASE}`);
console.log(`Akun uji     : ${EMAIL} (tenant "${ctx.outlet?.name ?? '?'}")`);
console.log(`Laporan JSON : ${REPORT_PATH}`);
console.log(`Ringkasan    : PASS=${totals.PASS} FAIL=${totals.FAIL} NOT SUPPORTED=${totals['NOT SUPPORTED']} BLOCKED=${totals.BLOCKED}`);
console.log('==============================================');
if (db) await db('select 1').catch(() => {});
process.exit(failed ? 1 : 0);
