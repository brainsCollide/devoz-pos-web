import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import pg from 'pg';

const defaultDir = new URL('../db/', import.meta.url);
const BASE = 'schema.sql';

async function exec(c, sql) {
  if (typeof c.exec === 'function') return c.exec(sql);
  return c.query(sql);
}

async function inTransaction(c, fn) {
  await exec(c, 'begin');
  try {
    await fn();
    await exec(c, 'commit');
  } catch (e) {
    await exec(c, 'rollback');
    throw e;
  }
}

/**
 * Membuat database baru atau meng-upgrade database lama tanpa menghapus data.
 * `schema.sql` hanya dijalankan bila tabel dasar belum ada; migrasi bernomor
 * yang belum tercatat di schema_migrations dijalankan sekali lalu dicatat.
 */
export async function migrate(c, { dir = defaultDir, log = () => {} } = {}) {
  const root = dir instanceof URL ? dir : pathToFileURL(path.resolve(dir) + path.sep);
  const files = await readdir(root);
  const steps = files.filter((f) => /^\d+_.*\.sql$/.test(f)).sort();

  // aplikasi konek sebagai pemilik lalu SET LOCAL ROLE pos_app; pemilik bisa melewati RLS
  await exec(c, `do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'pos_app') then
      create role pos_app nologin nosuperuser nobypassrls nocreatedb;
    end if;
    execute format('grant pos_app to %I', current_user);
  end $$`);

  await exec(c, `create table if not exists schema_migrations(
    id text primary key,
    applied_at timestamptz not null default now()
  )`);

  const { rows: done } = await c.query('select id from schema_migrations');
  const applied = new Set(done.map((r) => r.id));

  const { rows: base } = await c.query("select to_regclass('public.tenants') as name");
  if (!base[0]?.name) {
    const sql = await readFile(new URL(BASE, root), 'utf8');
    await inTransaction(c, async () => {
      await exec(c, sql);
      await c.query('insert into schema_migrations(id) values($1)', [BASE]);
    });
    applied.add(BASE);
    log('ok:', BASE);
  } else if (!applied.has(BASE)) {
    await c.query('insert into schema_migrations(id) values($1) on conflict do nothing', [BASE]);
    applied.add(BASE);
    log('skip (database lama):', BASE);
  }

  for (const file of steps) {
    if (applied.has(file)) continue;
    const sql = await readFile(new URL(file, root), 'utf8');
    await inTransaction(c, async () => {
      await exec(c, sql);
      await c.query('insert into schema_migrations(id) values($1)', [file]);
    });
    applied.add(file);
    log('ok:', file);
  }

  // selalu dijalankan ulang supaya tabel baru tetap mendapat hak akses pos_app
  const grants = await readFile(new URL('grants.sql', root), 'utf8');
  await inTransaction(c, async () => {
    await exec(c, grants);
    await exec(c, `do $$ begin
      if exists (select 1 from pg_roles where rolname = 'pos_app') then
        revoke all on table schema_migrations from pos_app;
      end if;
    end $$`);
    log('ok:', 'grants.sql');
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const c = new pg.Client({ connectionString: process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL });
  await c.connect();
  try {
    await migrate(c, { log: console.log.bind(console) });
  } finally {
    await c.end();
  }
}
