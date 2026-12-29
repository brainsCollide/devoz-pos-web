import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';

const dir = new URL('../db/', import.meta.url);
const files = await readdir(dir);
const steps = ['schema.sql', ...files.filter((f) => /^\d+_.*\.sql$/.test(f)).sort()];

const c = new pg.Client({ connectionString: process.env.MIGRATE_DATABASE_URL });
await c.connect();
try {
  for (const file of steps) {
    await c.query(await readFile(new URL(file, dir), 'utf8'));
    console.log('ok:', file);
  }
  const { rows } = await c.query("select exists(select 1 from pg_roles where rolname='pos_app') as exists");
  if (rows[0].exists) {
    await c.query(await readFile(new URL('grants.sql', dir), 'utf8'));
    console.log('ok: grants.sql');
  } else {
    console.warn('role pos_app belum ada, db/grants.sql dilewati');
  }
} finally {
  await c.end();
}
