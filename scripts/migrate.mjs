import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';

const dir = new URL('../db/', import.meta.url);
const files = await readdir(dir);
const steps = ['schema.sql', ...files.filter((f) => /^\d+_.*\.sql$/.test(f)).sort(), 'grants.sql'];

const c = new pg.Client({ connectionString: process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL });
await c.connect();
try {
  // aplikasi konek sebagai pemilik lalu SET LOCAL ROLE pos_app; pemilik bisa melewati RLS
  await c.query(`do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'pos_app') then
      create role pos_app nologin nosuperuser nobypassrls nocreatedb;
    end if;
    execute format('grant pos_app to %I', current_user);
  end $$`);
  for (const file of steps) {
    await c.query(await readFile(new URL(file, dir), 'utf8'));
    console.log('ok:', file);
  }
} finally {
  await c.end();
}
