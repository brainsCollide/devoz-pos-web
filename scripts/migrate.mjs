import {readFile} from 'node:fs/promises'; import pg from 'pg';
const c=new pg.Client({connectionString:process.env.MIGRATE_DATABASE_URL}); await c.connect();
await c.query(await readFile(new URL('../db/schema.sql',import.meta.url),'utf8')); await c.end(); console.log('ok');
