import pg from 'pg';
export type Q = (sql: string, params?: unknown[]) => Promise<any[]>;
export type Runner = <T>(tenant: string | null, fn: (q: Q) => Promise<T>) => Promise<T>;
let pool: pg.Pool | undefined;
let runner: Runner = async (tenant, fn) => {
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query('set local role pos_app');
    if (tenant) await c.query("select set_config('app.tenant',$1,true)", [tenant]);
    const out = await fn(async (s, p) => (await c.query(s, p)).rows);
    await c.query('commit');
    return out;
  } catch (e) { await c.query('rollback'); throw e; }
  finally { c.release(); }
};
export const tx: Runner = (t, fn) => runner(t, fn);
export const setRunner = (r: Runner) => { runner = r; };
