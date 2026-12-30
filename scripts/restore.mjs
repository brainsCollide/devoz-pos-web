import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from './migrate.mjs';
import { decryptBackup, isEncryptedBackup, parseBackup, restoreBackup } from './backup.mjs';

function parseArgs(argv) {
  const args = { file: undefined, force: false, help: false };
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--force') args.force = true;
    else if (arg.startsWith('-')) throw new Error(`argumen tidak dikenal: ${arg}`);
    else if (!args.file) args.file = arg;
    else throw new Error(`argumen tidak dikenal: ${arg}`);
  }
  return args;
}

function restoreConnectionString() {
  return (
    process.env.RESTORE_DATABASE_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.file) {
    console.log('Pemakaian: node --env-file=.env scripts/restore.mjs <berkas.json> [--force]');
    return;
  }
  const connectionString = restoreConnectionString();
  if (!connectionString) throw new Error('RESTORE_DATABASE_URL atau DATABASE_URL belum diatur');
  const file = path.resolve(args.file);
  let raw = await readFile(file, 'utf8');
  if (isEncryptedBackup(raw)) {
    if (!process.env.BACKUP_ENCRYPTION_KEY) {
      throw new Error('berkas backup terenkripsi: BACKUP_ENCRYPTION_KEY wajib diisi');
    }
    raw = decryptBackup(raw, process.env.BACKUP_ENCRYPTION_KEY);
  }
  const backup = parseBackup(raw);
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const result = await restoreBackup(client, backup, { force: args.force, migrateFn: migrate });
    console.log(`restore ok: ${file} (${result.tables} tabel, ${result.rows} baris)`);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error('restore gagal:', error.message);
    process.exitCode = 1;
  });
}
