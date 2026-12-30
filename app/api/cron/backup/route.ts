import { NextResponse } from 'next/server';
import pg from 'pg';
import { put } from '@vercel/blob';
import { backupConnectionString } from '../../../../scripts/backup.mjs';
import { isAuthorizedCron, runScheduledBackup } from '../../../../lib/backup-job.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'CRON_SECRET belum diatur' }, { status: 503 });
  }
  if (!isAuthorizedCron(req, secret)) {
    return NextResponse.json({ error: 'tidak berwenang' }, { status: 401 });
  }
  const connectionString = backupConnectionString();
  if (!connectionString) {
    return NextResponse.json({ error: 'DATABASE_URL belum diatur' }, { status: 503 });
  }

  const client = new pg.Client({ connectionString });
  try {
    await client.connect();
    const result = await runScheduledBackup({
      client,
      now: new Date(),
      upload: (pathname, body) =>
        put(pathname, body, {
          access: 'private',
          contentType: 'application/json',
          addRandomSuffix: false,
        }),
    });
    return NextResponse.json({
      ok: true,
      pathname: result.pathname,
      tables: result.tables,
      rows: result.rows,
      bytes: result.bytes,
    });
  } catch (error) {
    console.error('[v0] backup otomatis gagal:', error);
    return NextResponse.json({ error: 'backup gagal' }, { status: 500 });
  } finally {
    await client.end().catch(() => {});
  }
}
