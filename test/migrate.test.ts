import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises'; import { randomUUID as id } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../scripts/migrate.mjs';

const MIGRATIONS = [
  '002_security.sql', '003_cash_movements.sql', '004_order_attribution.sql',
  '005_refund_langganan.sql', '006_roles_payments.sql', '007_refund_shift.sql',
  '008_review_guards_indexes.sql', '009_audit_logs.sql', '010_register_attempts.sql',
  '011_idempotency_payload_hash.sql',
];

test('migrasi: database baru mendapat skema lengkap, role pos_app, dan catatan migrasi', async () => {
  const db = new PGlite();
  await migrate(db);

  const role = (await db.query<any>("select rolsuper, rolbypassrls, rolcanlogin from pg_roles where rolname='pos_app'")).rows;
  assert.deepEqual(role, [{ rolsuper: false, rolbypassrls: false, rolcanlogin: false }]);

  const { rows: applied } = await db.query<any>('select id from schema_migrations order by id');
  assert.deepEqual(applied.map((r) => r.id), [...MIGRATIONS, 'schema.sql'].sort());

  for (const t of ['refunds', 'cash_movements', 'login_attempts', 'audit_logs', 'register_attempts']) {
    const { rows } = await db.query<any>("select to_regclass('public.' || $1) as name", [t]);
    assert.equal(rows[0].name, t, `tabel ${t} harus ada`);
  }
  for (const index of [
    'order_items_order_idx', 'payments_order_idx', 'stock_movements_ingredient_idx',
    'orders_outlet_created_idx', 'shifts_open_device_uidx',
  ]) {
    const { rows } = await db.query<any>("select 1 from pg_indexes where schemaname='public' and indexname=$1", [index]);
    assert.equal(rows.length, 1, `index ${index} harus ada`);
  }

  // data yang sudah ada tidak hilang saat migrate dijalankan ulang
  const tid = id();
  await db.query('insert into tenants(id,name) values($1,$2)', [tid, 'Kafe Baru']);
  await migrate(db);
  assert.deepEqual((await db.query<any>('select name from tenants')).rows, [{ name: 'Kafe Baru' }]);
  assert.equal((await db.query<any>('select count(*)::int as n from schema_migrations')).rows[0].n, MIGRATIONS.length + 1);
});

test('migrasi: database lama di-upgrade tanpa menghapus data', async () => {
  const db = new PGlite();
  await db.exec(await readFile('db/schema.sql', 'utf8'));
  // Kembalikan skema ke bentuk lama: tanpa tabel/kolom yang ditambahkan migrasi 002-010
  await db.exec(`
    drop table if exists refunds cascade;
    drop table if exists cash_movements cascade;
    drop table if exists audit_logs cascade;
    drop table if exists register_attempts cascade;
    alter table users drop column if exists token_version;
    alter table tenants drop column if exists plan, drop column if exists subscription_until;
    alter table orders drop column if exists order_type, drop column if exists discount_approved_by, drop column if exists device_id;
    alter table orders drop column if exists review_flags;
    alter table shifts drop column if exists device_id, drop column if exists closed_by;
    alter table payments drop column if exists device_id, drop column if exists employee_id, drop column if exists review_reason;
    alter table order_items drop column if exists voided_at, drop column if exists added_by;
    alter table sync_ops drop column if exists payload_hash;
    drop index if exists order_items_order_idx;
    drop index if exists payments_order_idx;
    drop index if exists payments_shift_idx;
    drop index if exists stock_movements_ingredient_idx;
    drop index if exists stock_movements_order_item_idx;
    drop index if exists orders_outlet_created_idx;
    drop index if exists shifts_open_device_uidx;
    alter table orders drop constraint if exists orders_status_check;
    alter table orders add constraint orders_status_check check(status in('open','paid','void'));
  `);

  const tid = id(), uid = id(), oid = id(), eid = id(), orderId = id(), payId = id();
  await db.query('insert into tenants(id,name) values($1,$2)', [tid, 'Kafe Lama']);
  await db.query('insert into users(id,tenant_id,email,password_hash) values($1,$2,$3,$4)', [uid, tid, 'lama@x.id', 'hash']);
  await db.query('insert into outlets(tenant_id,id,name) values($1,$2,$3)', [tid, oid, 'Outlet Lama']);
  await db.query("insert into employees(tenant_id,id,name,role,pin_hash) values($1,$2,'Sari','kasir','hash')", [tid, eid]);
  await db.query(`insert into orders(tenant_id,id,outlet_id,employee_id,receipt_no,service_bp,tax_bp,tax_inclusive,round_to,discount,total,status,created_at)
    values($1,$2,$3,$4,'OLD-1',0,0,false,1,0,20000,'paid','2026-12-20T05:00:00Z')`, [tid, orderId, oid, eid]);
  await db.query(`insert into payments(tenant_id,id,order_id,method,amount,paid_at)
    values($1,$2,$3,'cash',20000,'2026-12-20T05:00:00Z')`, [tid, payId, orderId]);

  await migrate(db);
  await migrate(db); // idempoten

  const [tenant] = (await db.query<any>('select name, plan, subscription_until from tenants')).rows;
  assert.equal(tenant.name, 'Kafe Lama');
  assert.equal(tenant.plan, 'kasir');
  assert.ok(tenant.subscription_until instanceof Date);

  assert.deepEqual((await db.query<any>('select email, token_version from users where id=$1', [uid])).rows,
    [{ email: 'lama@x.id', token_version: 1 }]);
  assert.deepEqual(
    (await db.query<any>('select receipt_no, status, order_type, discount_approved_by, device_id from orders where id=$1', [orderId])).rows,
    [{ receipt_no: 'OLD-1', status: 'paid', order_type: 'dine_in', discount_approved_by: null, device_id: null }],
  );
  assert.deepEqual((await db.query<any>('select device_id, employee_id from payments where id=$1', [payId])).rows,
    [{ device_id: null, employee_id: null }]);

  for (const t of ['refunds', 'cash_movements', 'login_attempts', 'audit_logs', 'register_attempts']) {
    const { rows } = await db.query<any>("select to_regclass('public.' || $1) as name", [t]);
    assert.equal(rows[0].name, t, `tabel ${t} harus dibuat oleh migrasi`);
  }
  for (const index of ['audit_logs_tenant_created_idx']) {
    const { rows } = await db.query<any>("select 1 from pg_indexes where schemaname='public' and indexname=$1", [index]);
    assert.equal(rows.length, 1, `index ${index} harus dibuat oleh migrasi`);
  }
  const { rows: auditPolicies } = await db.query<any>(
    "select 1 from pg_policies where schemaname='public' and tablename='audit_logs' and policyname='iso'",
  );
  assert.equal(auditPolicies.length, 1, 'RLS audit_logs harus aktif dari migrasi');
  for (const [table, col] of [
    ['shifts', 'closed_by'], ['order_items', 'voided_at'], ['cash_movements', 'employee_id'],
    ['orders', 'review_flags'], ['payments', 'review_reason'], ['order_items', 'added_by'],
    ['sync_ops', 'payload_hash'],
  ]) {
    const { rows } = await db.query<any>(
      'select 1 from information_schema.columns where table_name=$1 and column_name=$2', [table, col]);
    assert.equal(rows.length, 1, `kolom ${table}.${col} harus ada`);
  }
  for (const index of [
    'order_items_order_idx', 'payments_order_idx', 'stock_movements_ingredient_idx',
    'orders_outlet_created_idx', 'shifts_open_device_uidx',
  ]) {
    const { rows } = await db.query<any>("select 1 from pg_indexes where schemaname='public' and indexname=$1", [index]);
    assert.equal(rows.length, 1, `index ${index} harus dibuat oleh migrasi`);
  }

  const { rows: applied } = await db.query<any>('select id from schema_migrations order by id');
  assert.deepEqual(applied.map((r) => r.id), [...MIGRATIONS, 'schema.sql'].sort());
  assert.equal((await db.query<any>('select count(*)::int as n from tenants')).rows[0].n, 1);

  // 007: refund tunai tanpa shift ditolak untuk baris baru, refund non-tunai tetap boleh
  const refund = (method: string) => db.query(
    `insert into refunds(tenant_id,id,order_id,outlet_id,shift_id,employee_id,approved_by,method,amount,stock,reason,created_at)
     values($1,$2,$3,$4,null,$5,$5,$6,10000,'discard','uji',$7)`,
    [tid, id(), orderId, oid, eid, method, '2026-12-21T05:00:00Z'],
  );
  await assert.rejects(refund('cash'), /refunds_cash_shift_check/);
  await refund('qris');
  assert.equal((await db.query<any>('select count(*)::int as n from refunds')).rows[0].n, 1);
});
