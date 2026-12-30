import { timingSafeEqual } from 'node:crypto';
import { backupFileName, createBackup, serializeBackup } from '../scripts/backup.mjs';

export type BackupQueryable = {
  query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }>;
};

export function isAuthorizedCron(req: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(req.headers.get('authorization') ?? '');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function backupBlobPath(now: Date): string {
  return `backups/${backupFileName(now)}`;
}

export async function runScheduledBackup({
  client,
  upload,
  now = new Date(),
}: {
  client: BackupQueryable;
  upload: (pathname: string, body: string) => Promise<{ url: string }>;
  now?: Date;
}) {
  const backup = await createBackup(client, { now });
  const body = serializeBackup(backup);
  const pathname = backupBlobPath(now);
  const uploaded = await upload(pathname, body);
  const rows = backup.tables.reduce((total: number, table: { rows: unknown[][] }) => total + table.rows.length, 0);
  return {
    pathname,
    url: uploaded.url,
    tables: backup.tables.length,
    rows,
    bytes: Buffer.byteLength(body),
  };
}
