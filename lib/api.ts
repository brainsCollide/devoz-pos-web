import { tx, type Q } from './db.ts';
import { sign, verify, hash, check, type Session } from './auth.ts';
import { push } from './sync.ts';
import { dailyReport, shiftReport, recentOrders, adjustmentsReport, parseDate, parseOutlet, parseLimit } from './reports.ts';
import { reviewList } from './reviews.ts';
import { loadSubscription } from './subscription.ts';
import { need, HttpError } from './error.ts';
import { EMPLOYEE_ROLES, isEmployeeRole } from './employees.ts';
import { isUuid } from './validate.ts';

// kolom yang boleh ditulis per resource (mencegah tenant_id dll. ditimpa)
const RES: Record<string, { table: string; cols: string[] }> = {
  'modifier-groups': { table: 'modifier_groups', cols: ['name', 'min_select', 'max_select', 'active'] },
  modifiers: { table: 'modifiers', cols: ['group_id', 'name', 'price', 'active'] },
  categories: { table: 'categories', cols: ['name', 'active'] },
  products: { table: 'products', cols: ['category_id', 'name', 'sku', 'price', 'image_url', 'active'] },
  tables: { table: 'dining_tables', cols: ['outlet_id', 'area', 'name', 'active'] },
  ingredients: { table: 'ingredients', cols: ['name', 'unit', 'min_qty', 'active'] },
  employees: { table: 'employees', cols: ['name', 'role', 'pin_hash', 'active'] },
};
const EMP = 'id,name,role,active';
const TBL = 'id,outlet_id,area,name,active';
const REGISTER_LIMIT = 5;

type Actor = { id: string; email: string };

async function audit(q: Q, tenant: string, actor: Actor, action: string, entity: string, entityId: string, details: Record<string, unknown>) {
  await q(
    'insert into audit_logs(tenant_id, actor_user_id, actor_email, action, entity, entity_id, details) values($1,$2,$3,$4,$5,$6,$7::jsonb)',
    [tenant, actor.id, actor.email, action, entity, entityId, JSON.stringify(details)],
  );
}

/** IP klien dari header proxy (Vercel mengisi x-forwarded-for); dipakai untuk membatasi percobaan register. */
export function clientIp(req: Request) {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || req.headers.get('x-real-ip')?.trim();
  return ip ? ip.slice(0, 100) : 'unknown';
}

async function crud(q: Q, s: Session, actor: Actor, method: string, name: string, id: string | undefined, body: any) {
  const r = RES[name];
  const out = name === 'employees' ? EMP : name === 'tables' ? TBL : '*';
  if (method === 'GET') {
    if (name === 'ingredients') return q(`select i.*, coalesce((select sum(qty) from stock_movements m where m.ingredient_id=i.id),0)::float8 as stock from ingredients i order by name`);
    return q(`select ${out} from ${r.table} order by name`);
  }
  if (method === 'DELETE') { // nonaktifkan, bukan hapus
    const rows = await q(`update ${r.table} set active=false where id=$1 returning id`, [id]);
    need(rows.length, 'tidak ditemukan', 404);
    return { ok: true };
  }
  if (name === 'ingredients' && body.min_qty !== undefined) {
    need(Number.isInteger(body.min_qty) && body.min_qty >= 0 && body.min_qty <= 1_000_000_000, 'min_qty harus bilangan bulat ≥ 0');
  }
  if (name === 'employees' && body.pin !== undefined) {
    need(typeof body.pin === 'string' && /^\d{4,6}$/.test(body.pin), 'PIN 4-6 angka');
    body.pin_hash = hash(body.pin);
  } else delete body.pin_hash;
  if (name === 'employees') {
    if (body.name !== undefined) need(typeof body.name === 'string' && body.name.trim().length >= 1 && body.name.length <= 120, 'nama wajib diisi (maks. 120 karakter)');
    if (body.role !== undefined) need(isEmployeeRole(body.role), `peran harus salah satu dari: ${EMPLOYEE_ROLES.join(', ')}`);
    if (method === 'POST' && !id) need(body.pin_hash !== undefined, 'PIN wajib diisi');
  }
  if (name === 'tables') {
    if (body.name !== undefined) {
      need(typeof body.name === 'string' && body.name.trim().length >= 1 && body.name.trim().length <= 120, 'nama meja wajib diisi (maks. 120 karakter)');
      body.name = body.name.trim();
    }
    if (body.area !== undefined) {
      need(typeof body.area === 'string' && body.area.trim().length <= 60, 'nama area maks. 60 karakter');
      body.area = body.area.trim();
    }
    if (body.outlet_id !== undefined) need(isUuid(body.outlet_id), 'outlet tidak valid');
    if (body.active !== undefined) need(typeof body.active === 'boolean', 'status aktif harus true atau false');
    if (method === 'POST' && !id) {
      need(body.name !== undefined, 'nama meja wajib diisi');
      need(body.outlet_id !== undefined, 'outlet wajib dipilih');
      const [outlet] = await q('select 1 from outlets where id=$1', [body.outlet_id]);
      need(outlet, 'outlet tidak ditemukan');
    }
  }
  const cols = r.cols.filter((c) => body[c] !== undefined);
  need(cols.length, 'tidak ada data');
  const vals = cols.map((c) => body[c]);
  if (method === 'POST' && !id) {
    const [row] = await q(`insert into ${r.table}(tenant_id,${cols}) values($1,${cols.map((_, i) => `$${i + 2}`)}) returning ${out}`, [s.t, ...vals]);
    return row;
  }
  need(method === 'PUT' && id, 'metode tidak didukung', 405);
  const tracksPrice = (name === 'products' || name === 'modifiers') && body.price !== undefined;
  const before = tracksPrice ? (await q(`select price, name from ${r.table} where id=$1`, [id]))[0] : null;
  const [row] = await q(`update ${r.table} set ${cols.map((c, i) => `${c}=$${i + 2}`)} where id=$1 returning ${out}`, [id, ...vals]);
  need(row, 'tidak ditemukan', 404);
  if (before && Number(before.price) !== Number(row.price)) {
    const isProduct = name === 'products';
    await audit(q, s.t, actor, isProduct ? 'product.price' : 'modifier.price', isProduct ? 'product' : 'modifier', id, {
      name: row.name ?? before.name,
      from: Number(before.price),
      to: Number(row.price),
    });
  }
  return row;
}

async function route(method: string, path: string[], s: Session | null, body: any, url: URL, ip: string): Promise<unknown> {
  const [a, id, sub] = path;

  if (method === 'POST' && a === 'auth' && id === 'register') {
    // di-commit dulu, supaya percobaan gagal pun terhitung per IP
    const [attempt] = await tx(null, (q) => q(`insert into register_attempts as r (ip) values($1) on conflict(ip) do update set
      count = case when r.window_start < now() - interval '15 minutes' then 1 else r.count + 1 end,
      window_start = case when r.window_start < now() - interval '15 minutes' then now() else r.window_start end
      returning count`, [ip]));
    need(attempt.count <= REGISTER_LIMIT, 'terlalu banyak percobaan pendaftaran, coba lagi 15 menit lagi', 429);
    const email = String(body.email ?? '').trim().toLowerCase();
    const business = String(body.business ?? '').trim();
    need(email && typeof body.password === 'string' && body.password.length >= 8 && business, 'email, password (min 8), business wajib');
    return tx(null, async (q) => {
      const [existing] = await q('select 1 from users where email=$1', [email]);
      need(!existing, 'email sudah terdaftar', 409);
      const [t] = await q('insert into tenants(name) values($1) returning id', [business]);
      const [u] = await q('insert into users(tenant_id,email,password_hash) values($1,$2,$3) returning id', [t.id, email, hash(body.password)]);
      await q("select set_config('app.tenant',$1,true)", [t.id]);
      await q('insert into outlets(tenant_id,name) values($1,$2)', [t.id, business]);
      return { token: sign({ t: t.id, role: 'owner', u: u.id, v: 1 }, 7) };
    });
  }
    if (method === 'POST' && a === 'auth' && id === 'login') {
    const email = String(body.email ?? '').toLowerCase().slice(0, 200);
    // di-commit dulu, supaya percobaan gagal tidak ikut ter-rollback
    const [t] = await tx(null, (q) => q(`insert into login_attempts as l (email) values($1) on conflict(email) do update set
      count = case when l.window_start < now() - interval '15 minutes' then 1 else l.count + 1 end,
      window_start = case when l.window_start < now() - interval '15 minutes' then now() else l.window_start end
      returning count`, [email]));
    need(t.count <= 5, 'terlalu banyak percobaan, coba lagi 15 menit lagi', 429);
    const [u] = await tx(null, (q) => q('select * from users where email=$1', [email]));
    need(u && check(String(body.password), u.password_hash), 'email atau password salah', 401);
    await tx(null, (q) => q('delete from login_attempts where email=$1', [email]));
    return { token: sign({ t: u.tenant_id, role: 'owner', u: u.id, v: u.token_version }, 7) };
  }

  need(s, 'belum login', 401);

  if (s.role === 'device') {
    const [dev] = await tx(null, (q) => q('select active from devices where id=$1 and tenant_id=$2', [s.d, s.t]));
    need(dev?.active, 'perangkat dinonaktifkan', 401);
    if (method === 'POST' && a === 'sync' && id === 'push') return push(s, body.ops);
    if (method === 'GET' && a === 'sync' && id === 'pull') return tx(s.t, async (q) => ({
      outlet: (await q('select * from outlets where id=$1', [s.o]))[0],
      categories: await q('select * from categories'),
      products: await q('select * from products'),
      tables: await q('select * from dining_tables where outlet_id=$1', [s.o]),
      employees: await q('select id,name,role,active,pin_hash from employees'),
      modifierGroups: await q('select * from modifier_groups'),
      modifiers: await q('select * from modifiers'),
      productGroups: await q('select product_id,group_id from product_groups'),
      ingredients: await q(`select i.id, i.name, i.unit, i.min_qty, i.active,
        coalesce((select sum(m.qty) from stock_movements m where m.tenant_id = i.tenant_id and m.ingredient_id = i.id), 0)::float8 as stock
        from ingredients i order by i.name`),
      recipes: await q('select product_id, ingredient_id, qty from recipes'),
      modifierRecipes: await q('select modifier_id, ingredient_id, qty from modifier_recipes'),
      subscription: await loadSubscription(q, s.t),
    }));
    throw new HttpError(403, 'tidak diizinkan untuk perangkat');
  }

    const [user] = await tx(null, (q) => q('select token_version, email from users where id=$1 and tenant_id=$2', [s.u, s.t]));
  need(user && user.token_version === s.v, 'sesi berakhir, silakan login lagi', 401);
  const actor: Actor = { id: s.u!, email: user.email };
  if (method === 'POST' && a === 'auth' && id === 'logout-all') {
    await tx(null, (q) => q('update users set token_version = token_version + 1 where id=$1', [s.u]));
    return { ok: true };
  }
  if (method === 'POST' && a === 'auth' && id === 'change-password') {
    const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const next = typeof body.newPassword === 'string' ? body.newPassword : '';
    need(current && current.length <= 200, 'password saat ini wajib diisi');
    need(next.length >= 8 && next.length <= 200, 'password baru minimal 8 karakter');
    need(next !== current, 'password baru harus berbeda dari password saat ini');
    const [row] = await tx(null, (q) => q('select id, password_hash from users where id=$1 and tenant_id=$2', [s.u, s.t]));
    need(row && check(current, row.password_hash), 'password saat ini salah');
    // token_version naik: semua sesi lain langsung berakhir, sesi ini lanjut dengan token baru
    const [updated] = await tx(null, (q) => q('update users set password_hash=$2, token_version = token_version + 1 where id=$1 returning token_version', [row.id, hash(next)]));
    return { token: sign({ t: s.t, role: 'owner', u: s.u, v: updated.token_version }, 7) };
  }

  return tx(s.t, async (q) => {
    if (a === 'subscription') {
      need(method === 'GET', 'metode tidak didukung', 405);
      return loadSubscription(q, s.t);
    }
    if (a === 'outlets') {
      if (method === 'GET') return q('select * from outlets');
      need(method === 'PUT' && id, 'metode tidak didukung', 405);
      const cols = ['name', 'service_bp', 'tax_bp', 'tax_inclusive', 'round_to', 'receipt_footer'].filter((c) => body[c] !== undefined);
      need(cols.length, 'tidak ada data');
      const [before] = await q('select tax_bp, tax_inclusive from outlets where id=$1', [id]);
      const [row] = await q(`update outlets set ${cols.map((c, i) => `${c}=$${i + 2}`)} where id=$1 returning *`, [id, ...cols.map((c) => body[c])]);
      need(row, 'tidak ditemukan', 404);
      if (before && (Number(before.tax_bp) !== Number(row.tax_bp) || before.tax_inclusive !== row.tax_inclusive)) {
        await audit(q, s.t, actor, 'outlet.tax', 'outlet', id, {
          tax_bp: { from: Number(before.tax_bp), to: Number(row.tax_bp) },
          tax_inclusive: { from: before.tax_inclusive, to: row.tax_inclusive },
        });
      }
      return row;
    }
    if (a === 'devices') {
      if (method === 'GET') return q('select id,name,outlet_id,active from devices where tenant_id=$1', [s.t]);
      if (method === 'DELETE') { await q('update devices set active=false where id=$1 and tenant_id=$2', [id, s.t]); return { ok: true }; }
      const [d] = await q('insert into devices(tenant_id,outlet_id,name) values($1,$2,$3) returning id', [s.t, body.outlet_id, body.name]);
      return { id: d.id, token: sign({ t: s.t, role: 'device', o: body.outlet_id, d: d.id }, 365) };
    }
    // resep produk/pilihan dan grup milik produk: GET membaca, PUT mengganti seluruh isi
    const link = ({ 'products/recipe': ['recipes', 'product_id'], 'modifiers/recipe': ['modifier_recipes', 'modifier_id'], 'products/groups': ['product_groups', 'product_id'] } as Record<string, string[]>)[`${a}/${sub}`];
    if (link) {
      const [table, key] = link;
      if (method === 'GET') return q(`select * from ${table} where ${key}=$1`, [id]);
      need(method === 'PUT', 'metode tidak didukung', 405);
      const list = sub === 'groups' ? body.group_ids : body.items;
      need(Array.isArray(list), 'daftar wajib');
      await q(`delete from ${table} where ${key}=$1`, [id]);
      for (const x of list) {
        if (sub === 'groups') await q('insert into product_groups values($1,$2,$3)', [s.t, id, x]);
        else await q(`insert into ${table} values($1,$2,$3,$4)`, [s.t, id, x.ingredient_id, x.qty]);
      }
      return { ok: true };
    }
    if (a === 'ingredients' && sub === 'adjust' && method === 'POST') {
      const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
      need(
        Number.isInteger(body.qty) && body.qty !== 0 && Math.abs(body.qty) <= 1_000_000_000 && reason && reason.length <= 200,
        'qty (bilangan bulat ≠ 0) dan reason (maks. 200 karakter) wajib',
      );
      await q('insert into stock_movements(tenant_id,ingredient_id,qty,reason) values($1,$2,$3,$4)', [s.t, id, body.qty, reason]);
      await audit(q, s.t, actor, 'stock.adjust', 'ingredient', id!, { qty: body.qty, reason });
      return { ok: true };
    }
    if (a === 'product-groups' && method === 'GET') {
      return q('select product_id,group_id from product_groups');
    }
    if (a === 'recipes' && method === 'GET' && !id) {
      return q('select product_id, ingredient_id, qty from recipes');
    }
    if (a === 'orders' && method === 'GET' && id === 'recent') {
      return recentOrders(q, {
        outletId: parseOutlet(url.searchParams.get('outlet_id')),
        limit: parseLimit(url.searchParams.get('limit'), 5, 20),
      });
    }
    if (a === 'reviews' && method === 'GET' && !id) {
      need(s.role === 'owner', 'daftar tinjauan hanya untuk owner', 403);
      return reviewList(q, { limit: parseLimit(url.searchParams.get('limit'), 50, 100) });
    }
    if (a === 'reports') {
      need(s.role === 'owner', 'laporan hanya untuk owner', 403);
      const outletId = parseOutlet(url.searchParams.get('outlet_id'));
      if (id === 'daily') return dailyReport(q, { date: parseDate(url.searchParams.get('date'), 'date'), outletId });
      if (id === 'shifts') return shiftReport(q, {
        from: parseDate(url.searchParams.get('from'), 'from'),
        to: parseDate(url.searchParams.get('to'), 'to'),
        outletId,
      });
      if (id === 'adjustments') return adjustmentsReport(q, {
        from: parseDate(url.searchParams.get('from'), 'from'),
        to: parseDate(url.searchParams.get('to'), 'to'),
        outletId,
      });
      throw new HttpError(404, 'tidak ditemukan');
    }
    need(RES[a], 'tidak ditemukan', 404);
    return crud(q, s, actor, method, a, id, body);
  });
}

export async function handle(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api\/v1\//, '').split('/').filter(Boolean);
    const s = verify(req.headers.get('authorization')?.replace(/^Bearer /, '') ?? '');
    let body: any = {};
    if (req.method === 'POST' || req.method === 'PUT') {
      const text = await req.text();
      try { body = JSON.parse(text || '{}'); } catch { throw new HttpError(400, 'JSON tidak valid'); }
    }
    need(body && typeof body === 'object', 'body tidak valid');
    return Response.json(await route(req.method, path, s, body, url, clientIp(req)));
  } catch (e: any) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    if (e?.code === '23505') return Response.json({ error: 'data bentrok dengan data yang sudah ada (mis. SKU sudah dipakai)' }, { status: 400 });
    if (/^(22|23)/.test(e?.code ?? '')) return Response.json({ error: 'data tidak valid atau bentrok' }, { status: 400 });
    console.error(e);
    return Response.json({ error: 'kesalahan server' }, { status: 500 });
  }
}
