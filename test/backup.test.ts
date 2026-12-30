import { test } from 'node:test'; import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { migrate } from '../scripts/migrate.mjs';
import {
  BACKUP_FORMAT, createBackup, serializeBackup, parseBackup, verifyBackup, restoreBackup,
  encryptBackup, decryptBackup, isEncryptedBackup,
} from '../scripts/backup.mjs';
import { runScheduledBackup, backupBlobPath, isAuthorizedCron } from '../lib/backup-job.ts';
import { GET } from '../app/api/cron/backup/route.ts';

const ids = {
  tenantA: '11111111-1111-4111-8111-111111111111',
  tenantB: '22222222-2222-4222-8222-222222222222',
  userA: '11111111-1111-4111-8111-111111111112',
  userB: '22222222-2222-4222-8222-222222222223',
  outletA: '11111111-1111-4111-8111-111111111113',
  outletB: '22222222-2222-4222-8222-222222222224',
  deviceA: '11111111-1111-4111-8111-111111111114',
  employeeA: '11111111-1111-4111-8111-111111111115',
  categoryA: '11111111-1111-4111-8111-111111111116',
  productA: '11111111-1111-4111-8111-111111111117',
  tableA: '11111111-1111-4111-8111-111111111118',
  ingredientA: '11111111-1111-4111-8111-111111111119',
  groupA: '11111111-1111-4111-8111-11111111111a',
  modifierA: '11111111-1111-4111-8111-11111111111b',
  shiftA: '11111111-1111-4111-8111-11111111111c',
  cashA: '11111111-1111-4111-8111-11111111111d',
  orderA: '11111111-1111-4111-8111-11111111111e',
  itemA: '11111111-1111-4111-8111-11111111111f',
  paymentA: '11111111-1111-4111-8111-111111111120',
  refundA: '11111111-1111-4111-8111-111111111121',
  syncA: '11111111-1111-4111-8111-111111111122',
};

async function seed(db: PGlite) {
  await db.query(
    `insert into tenants(id,name,plan,subscription_until) values
      ($1,'Kafe A','kasir','2027-01-01T00:00:00Z'),($2,'Kafe B','pro','2027-02-01T00:00:00Z')`,
    [ids.tenantA, ids.tenantB],
  );
  await db.query(
    `insert into users(id,tenant_id,email,password_hash,token_version) values
      ($1,$2,'a@x.id','hash-a',2),($3,$4,'b@x.id','hash-b',1)`,
    [ids.userA, ids.tenantA, ids.userB, ids.tenantB],
  );
  await db.query(
    `insert into outlets(tenant_id,id,name,service_bp,tax_bp,tax_inclusive,round_to,receipt_footer) values
      ($1,$2,'Outlet A',500,1000,false,100,'Terima kasih'),($3,$4,'Outlet B',0,0,true,1,'')`,
    [ids.tenantA, ids.outletA, ids.tenantB, ids.outletB],
  );
  await db.query(`insert into devices(id,tenant_id,outlet_id,name) values($1,$2,$3,'Kasir A')`, [
    ids.deviceA, ids.tenantA, ids.outletA,
  ]);
  await db.query(`insert into employees(tenant_id,id,name,role,pin_hash) values($1,$2,'Sari','owner','pin-a')`, [
    ids.tenantA, ids.employeeA,
  ]);
  await db.query(`insert into categories(tenant_id,id,name) values($1,$2,'Minuman')`, [ids.tenantA, ids.categoryA]);
  await db.query(`insert into products(tenant_id,id,category_id,name,price) values($1,$2,$3,'Kopi Susu',25000)`, [
    ids.tenantA, ids.productA, ids.categoryA,
  ]);
  await db.query(`insert into dining_tables(tenant_id,id,outlet_id,area,name) values($1,$2,$3,'Indoor','Meja 1')`, [
    ids.tenantA, ids.tableA, ids.outletA,
  ]);
  await db.query(`insert into ingredients(tenant_id,id,name,unit,min_qty) values($1,$2,'Susu','ml',500)`, [
    ids.tenantA, ids.ingredientA,
  ]);
  await db.query(`insert into recipes(tenant_id,product_id,ingredient_id,qty) values($1,$2,$3,150)`, [
    ids.tenantA, ids.productA, ids.ingredientA,
  ]);
  await db.query(`insert into modifier_groups(tenant_id,id,name,min_select,max_select) values($1,$2,'Ekstra',0,2)`, [
    ids.tenantA, ids.groupA,
  ]);
  await db.query(`insert into modifiers(tenant_id,id,group_id,name,price) values($1,$2,$3,'Extra shot',5000)`, [
    ids.tenantA, ids.modifierA, ids.groupA,
  ]);
  await db.query(`insert into product_groups(tenant_id,product_id,group_id) values($1,$2,$3)`, [
    ids.tenantA, ids.productA, ids.groupA,
  ]);
  await db.query(`insert into modifier_recipes(tenant_id,modifier_id,ingredient_id,qty) values($1,$2,$3,20)`, [
    ids.tenantA, ids.modifierA, ids.ingredientA,
  ]);
  await db.query(
    `insert into shifts(tenant_id,id,outlet_id,device_id,opened_by,opening_cash,opened_at)
     values($1,$2,$3,$4,$5,100000,'2026-12-30T01:00:00Z')`,
    [ids.tenantA, ids.shiftA, ids.outletA, ids.deviceA, ids.employeeA],
  );
  await db.query(
    `insert into cash_movements(tenant_id,id,shift_id,device_id,employee_id,type,amount,reason,created_at)
     values($1,$2,$3,$4,$5,'in',50000,'Tambah modal','2026-12-30T01:30:00Z')`,
    [ids.tenantA, ids.cashA, ids.shiftA, ids.deviceA, ids.employeeA],
  );
  await db.query(
    `insert into orders(tenant_id,id,outlet_id,device_id,table_id,employee_id,receipt_no,
       service_bp,tax_bp,tax_inclusive,round_to,discount,total,status,review_flags,created_at)
     values($1,$2,$3,$4,$5,$6,'A-001',500,1000,false,100,0,50000,'paid',$7::jsonb,'2026-12-30T02:00:00Z')`,
    [ids.tenantA, ids.orderA, ids.outletA, ids.deviceA, ids.tableA, ids.employeeA,
      JSON.stringify([{ code: 'price_mismatch', note: 'beda menu' }])],
  );
  await db.query(
    `insert into order_items(tenant_id,id,order_id,product_id,name,price,qty,note)
     values($1,$2,$3,$4,'Kopi Susu',25000,2,'less sugar')`,
    [ids.tenantA, ids.itemA, ids.orderA, ids.productA],
  );
  await db.query(
    `insert into order_item_modifiers(tenant_id,order_item_id,modifier_id,name,price)
     values($1,$2,$3,'Extra shot',5000)`,
    [ids.tenantA, ids.itemA, ids.modifierA],
  );
  await db.query(
    `insert into payments(tenant_id,id,order_id,shift_id,device_id,employee_id,method,amount,paid_at)
     values($1,$2,$3,$4,$5,$6,'cash',50000,'2026-12-30T02:05:00Z')`,
    [ids.tenantA, ids.paymentA, ids.orderA, ids.shiftA, ids.deviceA, ids.employeeA],
  );
  await db.query(
    `insert into refunds(tenant_id,id,order_id,outlet_id,shift_id,device_id,employee_id,approved_by,
       method,amount,stock,reason,created_at)
     values($1,$2,$3,$4,$5,$6,$7,$8,'cash',10000,'discard','Salah pesan','2026-12-30T02:30:00Z')`,
    [ids.tenantA, ids.refundA, ids.orderA, ids.outletA, ids.shiftA, ids.deviceA, ids.employeeA, ids.employeeA],
  );
  await db.query(
    `insert into stock_movements(tenant_id,ingredient_id,qty,reason,order_item_id)
     values($1,$2,-300,'sale',$3)`,
    [ids.tenantA, ids.ingredientA, ids.itemA],
  );
  await db.query(
    `insert into audit_logs(tenant_id,actor_user_id,actor_email,action,entity,entity_id,details)
     values($1,$2,'a@x.id','product.price','product',$3,$4::jsonb)`,
    [ids.tenantA, ids.userA, ids.productA, JSON.stringify({ from: 20000, to: 25000 })],
  );
  await db.query(`insert into sync_ops(tenant_id,op_id) values($1,$2)`, [ids.tenantA, ids.syncA]);
}

async function setupSource() {
  const db = new PGlite();
  await migrate(db);
  await seed(db);
  return db;
}

test('backup: seluruh tabel publik tersimpan dengan checksum yang valid', async () => {
  const db = await setupSource();
  const now = new Date('2026-12-30T18:00:00.000Z');
  const backup = await createBackup(db as any, { now });

  assert.equal(backup.format, BACKUP_FORMAT);
  assert.equal(backup.version, 1);
  assert.equal(backup.createdAt, now.toISOString());
  assert.equal(backup.checksum.length, 64);

  const names = backup.tables.map((t: any) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const required of [
    'tenants', 'users', 'outlets', 'devices', 'employees', 'products', 'orders', 'order_items',
    'payments', 'refunds', 'shifts', 'cash_movements', 'stock_movements', 'audit_logs', 'sync_ops',
    'schema_migrations',
  ]) {
    assert.ok(names.includes(required), `tabel ${required} harus ikut di-backup`);
  }
  const byName = Object.fromEntries(backup.tables.map((t: any) => [t.name, t]));
  assert.equal(byName.tenants.rows.length, 2);
  assert.equal(byName.outlets.rows.length, 2);
  assert.equal(byName.orders.rows.length, 1);
  assert.equal(byName.audit_logs.rows.length, 1);

  const roundtrip = parseBackup(serializeBackup(backup));
  assert.deepEqual(roundtrip.tables, backup.tables);

  const tampered = JSON.parse(JSON.stringify(backup));
  tampered.tables.find((t: any) => t.name === 'tenants').rows[0][1] = 'Diubah';
  assert.throws(() => verifyBackup(tampered), /checksum/);
  assert.throws(() => parseBackup('{bukan json'), /JSON/);
});

test('restore: database baru identik dengan sumber, foreign key dan sequence ikut pulih', async () => {
  const source = await setupSource();
  const backup = await createBackup(source as any, { now: new Date('2026-12-30T18:00:00.000Z') });

  const target = new PGlite();
  const result = await restoreBackup(target as any, parseBackup(serializeBackup(backup)), { migrateFn: migrate });
  assert.equal(result.tables, backup.tables.length);

  const after = await createBackup(target as any, { now: new Date('2026-12-31T00:00:00.000Z') });
  assert.deepEqual(after.tables, backup.tables);
  assert.equal(after.checksum, backup.checksum);

  const joined = await target.query<any>(
    'select o.receipt_no, o.review_flags, p.amount from orders o join payments p on p.order_id = o.id where o.id = $1',
    [ids.orderA],
  );
  assert.deepEqual(joined.rows, [
    { receipt_no: 'A-001', review_flags: [{ code: 'price_mismatch', note: 'beda menu' }], amount: 50000 },
  ]);

  const oldAuditMax = (await target.query<any>('select max(id)::int as n from audit_logs')).rows[0].n;
  await target.query(
    `insert into audit_logs(tenant_id,actor_email,action,entity,entity_id)
     values($1,'baru@x.id','stock.adjust','ingredient',$2)`,
    [ids.tenantA, ids.ingredientA],
  );
  const newAudit = (await target.query<any>('select id::int as n from audit_logs order by id desc limit 1')).rows[0].n;
  assert.ok(newAudit > oldAuditMax, 'sequence audit_logs harus melanjutkan id terakhir');

  await target.query(
    `insert into stock_movements(tenant_id,ingredient_id,qty,reason) values($1,$2,10,'restock')`,
    [ids.tenantA, ids.ingredientA],
  );
  const newStock = (await target.query<any>('select id::int as n from stock_movements order by id desc limit 1')).rows[0].n;
  assert.ok(newStock > 1, 'sequence stock_movements harus melanjutkan id terakhir');
});

test('restore: menolak database berisi data tanpa --force dan checksum palsu', async () => {
  const source = await setupSource();
  const backup = await createBackup(source as any);

  const target = new PGlite();
  await migrate(target);
  await target.query(`insert into tenants(id,name) values('33333333-3333-4333-8333-333333333333','Kafe Lama')`);

  await assert.rejects(() => restoreBackup(target as any, backup, { migrateFn: migrate }), /tidak kosong/);
  assert.equal((await target.query<any>('select name from tenants')).rows[0].name, 'Kafe Lama');

  const tampered = JSON.parse(JSON.stringify(backup));
  tampered.tables.find((t: any) => t.name === 'tenants').rows[0][1] = 'Diubah';
  await assert.rejects(() => restoreBackup(target as any, tampered, { force: true, migrateFn: migrate }), /checksum/);
  assert.equal((await target.query<any>('select count(*)::int as n from tenants')).rows[0].n, 1);

  // database yang sudah dimigrasi tetapi belum berisi data tetap boleh dipulihkan tanpa --force
  const migratedEmpty = new PGlite();
  await migrate(migratedEmpty);
  await restoreBackup(migratedEmpty as any, backup, { migrateFn: migrate });
  assert.equal((await migratedEmpty.query<any>('select count(*)::int as n from tenants')).rows[0].n, 2);

  const forced = await restoreBackup(target as any, backup, { force: true, migrateFn: migrate });
  assert.equal(forced.tables, backup.tables.length);
  const names = (await target.query<any>('select name from tenants order by name')).rows.map((r: any) => r.name);
  assert.deepEqual(names, ['Kafe A', 'Kafe B']);
});

test('backup otomatis: terenkripsi sebelum diunggah dan bisa dipulihkan', async () => {
  const db = await setupSource();
  const uploads: { pathname: string; body: string }[] = [];
  const now = new Date('2026-12-30T18:00:00.000Z');
  const key = 'kunci-enkripsi-backup-uji';
  const result = await runScheduledBackup({
    client: db as any,
    now,
    encryptionKey: key,
    upload: async (pathname, body) => {
      uploads.push({ pathname, body });
      return { url: `https://blob.public.example/${pathname}` };
    },
  });

  assert.equal(result.pathname, 'backups/devoz-pos-2026-12-30T18-00-00Z.json.enc');
  assert.equal(backupBlobPath(now), result.pathname);
  assert.equal(uploads.length, 1);
  assert.ok(result.tables > 20);
  assert.ok(result.rows >= 25);
  assert.ok(result.bytes > 0);

  // blob publik tidak boleh memuat data sensitif dalam bentuk terbaca
  const uploaded = uploads[0].body;
  assert.equal(isEncryptedBackup(uploaded), true);
  assert.ok(!uploaded.includes('Kafe A'));
  assert.ok(!uploaded.includes('a@x.id'));
  assert.ok(!uploaded.includes('hash-a'));

  assert.throws(() => decryptBackup(uploaded, 'kunci-salah'), /kunci salah|rusak/);
  const envelope = JSON.parse(uploaded);
  const corrupted = JSON.stringify({ ...envelope, tag: 'AAAAAAAAAAAAAAAAAAAAAA==' });
  assert.throws(() => decryptBackup(corrupted, key), /kunci salah|rusak/);

  const parsed = parseBackup(decryptBackup(uploaded, key));
  const fresh = new PGlite();
  await restoreBackup(fresh as any, parsed, { migrateFn: migrate });
  assert.equal((await fresh.query<any>('select count(*)::int as n from orders')).rows[0].n, 1);
  assert.equal((await fresh.query<any>('select count(*)::int as n from users')).rows[0].n, 2);

  const raw = serializeBackup(await createBackup(db as any, { now }));
  assert.equal(decryptBackup(encryptBackup(raw, key), key), raw);
});

test('cron backup: Authorization wajib cocok dengan CRON_SECRET', async () => {
  const req = (auth?: string) =>
    new Request('http://localhost/api/cron/backup', auth ? { headers: { authorization: auth } } : undefined);

  assert.equal(isAuthorizedCron(req(), 'rahasia'), false);
  assert.equal(isAuthorizedCron(req('Bearer salah'), 'rahasia'), false);
  assert.equal(isAuthorizedCron(req('Bearer rahasia-panjang'), 'rahasia'), false);
  assert.equal(isAuthorizedCron(req(), undefined), false);
  assert.equal(isAuthorizedCron(req('Bearer rahasia'), 'rahasia'), true);

  const previous = process.env.CRON_SECRET;
  const previousKey = process.env.BACKUP_ENCRYPTION_KEY;
  try {
    delete process.env.CRON_SECRET;
    assert.equal((await GET(req())).status, 503);
    process.env.CRON_SECRET = 'rahasia-cron';
    assert.equal((await GET(req('Bearer salah'))).status, 401);
    assert.equal((await GET(req())).status, 401);
    delete process.env.BACKUP_ENCRYPTION_KEY;
    assert.equal((await GET(req('Bearer rahasia-cron'))).status, 503);
  } finally {
    if (previous === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = previous;
    if (previousKey === undefined) delete process.env.BACKUP_ENCRYPTION_KEY;
    else process.env.BACKUP_ENCRYPTION_KEY = previousKey;
  }
});
