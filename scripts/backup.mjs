import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

export const BACKUP_FORMAT = 'devoz-pos-backup';
export const BACKUP_VERSION = 1;
export const ENCRYPTED_BACKUP_FORMAT = 'devoz-pos-backup-encrypted';

function encryptionKey(secret) {
  if (typeof secret !== 'string' || !secret) {
    throw new Error('BACKUP_ENCRYPTION_KEY belum diatur');
  }
  return createHash('sha256').update(secret).digest();
}

export function encryptBackup(text, secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(secret), iv);
  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return JSON.stringify({
    format: ENCRYPTED_BACKUP_FORMAT,
    version: 1,
    algorithm: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  });
}

export function isEncryptedBackup(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed?.format === ENCRYPTED_BACKUP_FORMAT;
  } catch {
    return false;
  }
}

export function decryptBackup(text, secret) {
  let envelope;
  try {
    envelope = JSON.parse(text);
  } catch {
    throw new Error('backup terenkripsi tidak valid: bukan JSON');
  }
  if (envelope?.format !== ENCRYPTED_BACKUP_FORMAT || envelope.version !== 1 || envelope.algorithm !== 'aes-256-gcm') {
    throw new Error('backup terenkripsi tidak valid: format tidak dikenal');
  }
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      encryptionKey(secret),
      Buffer.from(envelope.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('backup terenkripsi gagal didekripsi (kunci salah atau berkas rusak)');
  }
}

const JSON_TYPES = new Set(['json', 'jsonb']);

const q = (name) => `"${String(name).replaceAll('"', '""')}"`;

export function backupConnectionString() {
  return (
    process.env.BACKUP_DATABASE_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL
  );
}

export function backupFileName(now = new Date()) {
  const stamp = now.toISOString().replace(/\.\d{3}Z$/, 'Z').replaceAll(':', '-');
  return `devoz-pos-${stamp}.json`;
}

function checksumTables(tables) {
  return createHash('sha256').update(JSON.stringify(tables)).digest('hex');
}

function normalizeValue(value) {
  if (value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  if (Buffer.isBuffer(value)) return value.toString('base64');
  return value;
}

async function listPublicTables(client) {
  const { rows } = await client.query(
    `select table_name from information_schema.tables
     where table_schema = 'public' and table_type = 'BASE TABLE'
     order by table_name`,
  );
  return rows.map((r) => r.table_name);
}

async function listPublicColumns(client) {
  const { rows } = await client.query(
    `select table_name, column_name, udt_name from information_schema.columns
     where table_schema = 'public'
     order by table_name, ordinal_position`,
  );
  const byTable = new Map();
  for (const row of rows) {
    if (!byTable.has(row.table_name)) byTable.set(row.table_name, []);
    byTable.get(row.table_name).push({ name: row.column_name, type: row.udt_name });
  }
  return byTable;
}

async function dumpTables(client) {
  const tables = await listPublicTables(client);
  const columnsByTable = await listPublicColumns(client);
  const out = [];
  for (const table of tables) {
    const columns = (columnsByTable.get(table) ?? []).map((c) => c.name);
    const { rows } = await client.query(`select * from ${q(table)}`);
    const rowsOut = rows.map((row) => columns.map((column) => normalizeValue(row[column])));
    rowsOut.sort((a, b) => {
      const left = JSON.stringify(a);
      const right = JSON.stringify(b);
      return left < right ? -1 : left > right ? 1 : 0;
    });
    out.push({ name: table, columns, rows: rowsOut });
  }
  return out;
}

/**
 * Mengambil seluruh data tabel publik dalam satu snapshot transaksi read-only.
 * Skema tidak ikut disimpan karena pemulihan menjalankan migrasi lebih dulu.
 */
export async function createBackup(client, { now = new Date(), snapshot = true } = {}) {
  let tables;
  if (snapshot) {
    await client.query('begin isolation level repeatable read read only');
    try {
      tables = await dumpTables(client);
      await client.query('commit');
    } catch (error) {
      await client.query('rollback').catch(() => {});
      throw error;
    }
  } else {
    tables = await dumpTables(client);
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: now.toISOString(),
    tables,
    checksum: checksumTables(tables),
  };
}

export function serializeBackup(backup) {
  return JSON.stringify(backup);
}

export function verifyBackup(backup) {
  if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
    throw new Error('backup tidak valid: harus berupa objek');
  }
  if (backup.format !== BACKUP_FORMAT) throw new Error('backup tidak valid: format tidak dikenal');
  if (backup.version !== BACKUP_VERSION) throw new Error(`backup tidak valid: versi ${backup.version} tidak didukung`);
  if (typeof backup.createdAt !== 'string' || Number.isNaN(Date.parse(backup.createdAt))) {
    throw new Error('backup tidak valid: createdAt harus berupa waktu ISO');
  }
  if (!Array.isArray(backup.tables)) throw new Error('backup tidak valid: tables harus berupa array');
  const names = new Set();
  for (const table of backup.tables) {
    if (!table || typeof table !== 'object' || typeof table.name !== 'string' || !table.name) {
      throw new Error('backup tidak valid: nama tabel tidak boleh kosong');
    }
    if (names.has(table.name)) throw new Error(`backup tidak valid: tabel ${table.name} ganda`);
    names.add(table.name);
    if (!Array.isArray(table.columns) || !table.columns.every((c) => typeof c === 'string' && c)) {
      throw new Error(`backup tidak valid: kolom tabel ${table.name} rusak`);
    }
    if (!Array.isArray(table.rows)) throw new Error(`backup tidak valid: baris tabel ${table.name} rusak`);
    for (const row of table.rows) {
      if (!Array.isArray(row) || row.length !== table.columns.length) {
        throw new Error(`backup tidak valid: jumlah nilai baris tabel ${table.name} tidak sama dengan jumlah kolom`);
      }
    }
  }
  const actual = checksumTables(backup.tables);
  if (typeof backup.checksum !== 'string' || actual !== backup.checksum) {
    throw new Error('backup tidak valid: checksum tidak cocok (berkas rusak atau diubah)');
  }
  return backup;
}

export function parseBackup(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('backup tidak valid: bukan JSON yang dapat dibaca');
  }
  return verifyBackup(parsed);
}

function sortByDependencies(tables, edges) {
  const set = new Set(tables);
  const parents = new Map(tables.map((t) => [t, new Set()]));
  const children = new Map(tables.map((t) => [t, new Set()]));
  for (const [child, parent] of edges) {
    if (!set.has(child) || !set.has(parent) || child === parent) continue;
    parents.get(child).add(parent);
    children.get(parent).add(child);
  }
  const remaining = new Map(tables.map((t) => [t, parents.get(t).size]));
  const queue = tables.filter((t) => remaining.get(t) === 0).sort();
  const ordered = [];
  while (queue.length) {
    queue.sort();
    const table = queue.shift();
    ordered.push(table);
    for (const child of [...children.get(table)].sort()) {
      const left = remaining.get(child) - 1;
      remaining.set(child, left);
      if (left === 0) queue.push(child);
    }
  }
  if (ordered.length !== tables.length) {
    throw new Error('pemulihan gagal: siklus foreign key terdeteksi');
  }
  return ordered;
}

function restoreValue(value, pgType) {
  if (value === null || value === undefined) return null;
  if (JSON_TYPES.has(pgType)) return JSON.stringify(value);
  if (pgType === 'bytea' && typeof value === 'string') return Buffer.from(value, 'base64');
  return value;
}

async function assertTargetEmpty(client, force) {
  const tables = await listPublicTables(client);
  for (const table of tables) {
    if (table === 'schema_migrations') continue;
    const { rows } = await client.query(`select exists(select 1 from ${q(table)}) as has_rows`);
    if (rows[0]?.has_rows) {
      if (!force) {
        throw new Error(
          `database tujuan tidak kosong (tabel ${table} berisi data); gunakan database baru atau jalankan dengan --force`,
        );
      }
      return;
    }
  }
}

async function resetSequences(client) {
  const { rows } = await client.query(
    `select table_name, column_name from information_schema.columns
     where table_schema = 'public' and column_default like 'nextval(%'`,
  );
  for (const { table_name: table, column_name: column } of rows) {
    await client.query(
      `select setval(
         pg_get_serial_sequence($1, $2),
         coalesce((select max(${q(column)}) from ${q(table)}), 1),
         (select max(${q(column)}) is not null from ${q(table)})
       )`,
      [`public.${table}`, column],
    );
  }
}

/**
 * Memulihkan data backup ke database kosong (boleh sudah dimigrasi tetapi belum
 * berisi data). Skema dibuat lewat `migrateFn` (dari scripts/migrate.mjs), lalu
 * seluruh tabel diisi ulang dalam satu transaksi dengan urutan foreign key dan
 * sequence yang disetel ulang.
 * @param {any} client
 * @param {any} backup
 * @param {{ force?: boolean, migrateFn?: (client: any) => Promise<any> }} [options]
 */
export async function restoreBackup(client, backup, { force = false, migrateFn } = {}) {
  verifyBackup(backup);
  if (typeof migrateFn !== 'function') {
    throw new Error('pemulihan gagal: fungsi migrasi wajib diberikan');
  }
  await assertTargetEmpty(client, force);
  await migrateFn(client);

  const liveTables = await listPublicTables(client);
  const liveSet = new Set(liveTables);
  const liveColumns = await listPublicColumns(client);
  for (const table of backup.tables) {
    if (!liveSet.has(table.name)) {
      throw new Error(`pemulihan gagal: tabel ${table.name} tidak ada setelah migrasi (backup dari skema lebih baru?)`);
    }
    const known = new Set((liveColumns.get(table.name) ?? []).map((c) => c.name));
    for (const column of table.columns) {
      if (!known.has(column)) {
        throw new Error(`pemulihan gagal: kolom ${table.name}.${column} tidak ada setelah migrasi`);
      }
    }
  }

  const { rows: fkRows } = await client.query(
    `select child.relname as child, parent.relname as parent
     from pg_constraint c
     join pg_class child on child.oid = c.conrelid
     join pg_class parent on parent.oid = c.confrelid
     join pg_namespace n on n.oid = c.connamespace
     where c.contype = 'f' and n.nspname = 'public'`,
  );
  const edges = fkRows.map((r) => [r.child, r.parent]);
  const order = sortByDependencies(
    backup.tables.map((t) => t.name),
    edges,
  );
  const tablesByName = new Map(backup.tables.map((t) => [t.name, t]));
  const typeByTableColumn = new Map();
  for (const [table, cols] of liveColumns) {
    typeByTableColumn.set(table, new Map(cols.map((c) => [c.name, c.type])));
  }

  let rowsInserted = 0;
  await client.query('begin');
  try {
    if (liveTables.length) {
      await client.query(`truncate table ${liveTables.map(q).join(', ')} restart identity cascade`);
    }
    for (const tableName of order) {
      const table = tablesByName.get(tableName);
      if (!table.rows.length) continue;
      const types = typeByTableColumn.get(tableName);
      const sql = `insert into ${q(tableName)} (${table.columns.map(q).join(', ')})
        values (${table.columns.map((_, i) => `$${i + 1}`).join(', ')})`;
      for (const row of table.rows) {
        const values = row.map((value, i) => restoreValue(value, types.get(table.columns[i])));
        await client.query(sql, values);
        rowsInserted += 1;
      }
    }
    await resetSequences(client);
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  }
  return { tables: backup.tables.length, rows: rowsInserted };
}

function parseArgs(argv) {
  const args = { out: undefined, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--out' || arg === '-o') args.out = argv[++i];
    else if (arg.startsWith('--out=')) args.out = arg.slice('--out='.length);
    else throw new Error(`argumen tidak dikenal: ${arg}`);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Pemakaian: node --env-file=.env scripts/backup.mjs [--out <berkas.json>]');
    return;
  }
  const connectionString = backupConnectionString();
  if (!connectionString) throw new Error('DATABASE_URL atau BACKUP_DATABASE_URL belum diatur');
  const now = new Date();
  const outPath = args.out ? path.resolve(args.out) : path.resolve('backups', backupFileName(now));
  const client = new pg.Client({ connectionString });
  await client.connect();
  let backup;
  try {
    backup = await createBackup(client, { now });
  } finally {
    await client.end();
  }
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, serializeBackup(backup), { mode: 0o600 });
  await chmod(outPath, 0o600);
  const rows = backup.tables.reduce((total, table) => total + table.rows.length, 0);
  console.log(`backup ok: ${outPath} (${backup.tables.length} tabel, ${rows} baris)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error('backup gagal:', error.message);
    process.exitCode = 1;
  });
}
