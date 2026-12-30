import { tx, type Q } from './db.ts';
import { need, HttpError } from './error.ts';
import { calcOrderTotals } from './totals.ts';
import { loadSubscription } from './subscription.ts';
import { isUuid } from './validate.ts';
import { formatRupiah } from './format.ts';
import { operationHash } from './idempotency.ts';
import type { Session } from './auth.ts';
import type { ReviewFlag } from './reviews.ts';

export type Op = { id: string; type: string; data: any };

async function addItems(q: Q, t: string, orderId: string, items: any[], employeeId: string): Promise<ReviewFlag[]> {
  need(Array.isArray(items) && items.length, 'items kosong');
  const flags: ReviewFlag[] = [];
  for (const i of items) {
    if (i.modifiers !== undefined && i.modifiers !== null) need(Array.isArray(i.modifiers), 'modifiers tidak valid');
    const mods: any[] = i.modifiers ?? [];
    const [product] = await q('select price from products where id=$1', [i.productId]);
    need(product, 'produk tidak ditemukan', 404);
    // Harga dasar dari perangkat tetap dipakai, tetapi selisih dengan menu ditandai untuk ditinjau owner.
    if (Number(product.price) !== i.price) {
      flags.push({ code: 'harga_beda', message: `Harga ${i.name} ${formatRupiah(i.price)} berbeda dari menu ${formatRupiah(Number(product.price))}` });
    }
    const selectedGroups = new Map<string, number>();
    const seenModifiers = new Set<string>();
    const resolvedMods: { modifierId: string; name: string; price: number }[] = [];
    for (const m of mods) {
      need(m && isUuid(m.modifierId), 'modifierId tidak valid');
      need(!seenModifiers.has(m.modifierId), 'modifier duplikat');
      seenModifiers.add(m.modifierId);
      const [modifier] = await q('select id, group_id, name, price from modifiers where id=$1', [m.modifierId]);
      need(modifier, 'modifier tidak ditemukan', 404);
      const [linked] = await q('select 1 as ok from product_groups where product_id=$1 and group_id=$2', [i.productId, modifier.group_id]);
      need(linked, `modifier ${modifier.name} tidak terhubung ke produk ${i.name}`);
      const masterPrice = Number(modifier.price);
      // Harga dan nama pilihan selalu dari master data; klien tidak boleh memaksakan harga sendiri.
      if (m.price !== undefined && m.price !== null) {
        need(m.price === masterPrice, `harga modifier ${modifier.name} tidak sesuai master`);
      }
      selectedGroups.set(modifier.group_id, (selectedGroups.get(modifier.group_id) ?? 0) + 1);
      resolvedMods.push({ modifierId: modifier.id, name: modifier.name, price: masterPrice });
    }
    const groups = await q(`select g.id, g.name, g.min_select, g.max_select
      from product_groups pg join modifier_groups g on g.tenant_id = pg.tenant_id and g.id = pg.group_id
      where pg.product_id = $1`, [i.productId]);
    for (const g of groups) {
      const selected = selectedGroups.get(g.id) ?? 0;
      need(selected >= g.min_select && selected <= g.max_select,
        `Varian ${g.name} pada ${i.name}: dipilih ${selected}, wajib ${g.min_select}–${g.max_select}`);
    }
    // price item = harga dasar + tambahan, sesuai harga saat transaksi
    const unit = resolvedMods.reduce((a, m) => a + m.price, i.price);
    await q('insert into order_items(tenant_id,id,order_id,product_id,name,price,qty,note,added_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [t, i.id, orderId, i.productId, i.name, unit, i.qty, i.note ?? '', employeeId]);
    for (const m of resolvedMods) {
      await q('insert into order_item_modifiers(tenant_id,order_item_id,modifier_id,name,price) values($1,$2,$3,$4,$5)',
        [t, i.id, m.modifierId, m.name, m.price]);
      await q(`insert into stock_movements(tenant_id,ingredient_id,qty,reason,order_item_id)
        select tenant_id, ingredient_id, -(qty * $3::int), 'sale', $4::uuid from modifier_recipes where tenant_id=$1 and modifier_id=$2`,
        [t, m.modifierId, i.qty, i.id]);
    }
    // stok dipotong saat order masuk
    await q(`insert into stock_movements(tenant_id,ingredient_id,qty,reason,order_item_id)
      select tenant_id, ingredient_id, -(qty * $3::int), 'sale', $4::uuid from recipes where tenant_id=$1 and product_id=$2`,
      [t, i.productId, i.qty, i.id]);
  }
  return flags;
}

// total selalu dihitung server, dari harga dan tarif yang tersimpan saat transaksi
async function recalc(q: Q, orderId: string) {
  const [o] = await q('select * from orders where id=$1', [orderId]);
  const [s] = await q('select coalesce(sum(price*qty),0)::float8 as sub from order_items where order_id=$1 and voided_by is null', [orderId]);
  const { total } = calcOrderTotals({
    subtotal: s.sub, discount: o.discount, serviceBp: o.service_bp,
    taxBp: o.tax_bp, taxInclusive: o.tax_inclusive, roundTo: o.round_to,
  });
  const [p] = await q('select coalesce(sum(amount),0)::float8 as paid from payments where order_id=$1 and review_reason is null', [orderId]);
  const [n] = await q('select count(*)::int as n from order_items where order_id=$1 and voided_by is null', [orderId]);
  const status = o.status === 'refunded' ? 'refunded' : n.n === 0 && p.paid === 0 ? 'void' : p.paid >= total ? 'paid' : 'open';
  await q('update orders set total=$2, status=$3 where id=$1', [orderId, total, status]);
}

async function ownOrder(q: Q, id: string, outlet: string) {
  const [o] = await q('select id,status,total from orders where id=$1 and outlet_id=$2 for update', [id, outlet]);
  need(o, 'order tidak ditemukan', 404);
  return o;
}

// Kembalikan stok yang terpotong oleh item ini (pemakaian resep item & tambahan).
async function restoreItemStock(q: Q, itemId: string, reason: string) {
  await q(`insert into stock_movements(tenant_id,ingredient_id,qty,reason,order_item_id)
    select tenant_id,ingredient_id,-qty,$2,order_item_id from stock_movements where order_item_id=$1 and reason='sale'`, [itemId, reason]);
}

// Setiap op transaksi membawa karyawan pelakunya; hanya karyawan aktif di tenant ini yang diakui.
async function activeEmployee(q: Q, employeeId: unknown) {
  need(isUuid(employeeId), 'employeeId karyawan wajib diisi');
  const [e] = await q('select id, role from employees where id=$1 and active', [employeeId]);
  need(e, 'karyawan tidak ditemukan atau nonaktif', 403);
  return e as { id: string; role: string };
}

// Menurut tabel peran: terima pembayaran, kas masuk/keluar, serta buka dan tutup shift hanya kasir atau owner.
async function cashier(q: Q, employeeId: unknown, error: string) {
  const e = await activeEmployee(q, employeeId);
  need(e.role === 'kasir' || e.role === 'owner', error, 403);
  return e.id;
}

// void dan diskon wajib disetujui karyawan aktif berperan owner
async function ownerApprover(q: Q, employeeId: unknown) {
  need(typeof employeeId === 'string' && employeeId, 'butuh persetujuan owner', 403);
  const [boss] = await q("select id from employees where id=$1 and role='owner' and active", [employeeId]);
  need(boss, 'butuh persetujuan owner', 403);
  return boss.id as string;
}

async function apply(q: Q, s: Session, { type, data: d }: Op) {
  const t = s.t, outlet = s.o!;
  switch (type) {
    case 'shift.open': {
      const employeeId = await cashier(q, d.employeeId, 'hanya kasir atau owner yang boleh membuka shift');
      need(Number.isInteger(d.openingCash) && d.openingCash >= 0 && d.openingCash <= 1_000_000_000, 'openingCash tidak valid');
      const [openShift] = await q('select id from shifts where device_id=$1 and closed_at is null', [s.d]);
      need(!openShift, 'masih ada shift terbuka di perangkat ini', 409);
      await q('insert into shifts(tenant_id,id,outlet_id,device_id,opened_by,opening_cash,opened_at) values($1,$2,$3,$4,$5,$6,$7)',
        [t, d.id, outlet, s.d, employeeId, d.openingCash, d.at]);
      return;
    }
    case 'shift.close': { // tutup buta: tidak mengembalikan selisih
      need(Number.isInteger(d.countedCash) && d.countedCash >= 0, 'countedCash tidak valid');
      const employeeId = await cashier(q, d.employeeId, 'hanya kasir atau owner yang boleh menutup shift');
      const r = await q('update shifts set counted_cash=$3, closed_at=$4, closed_by=$5 where id=$1 and outlet_id=$2 and closed_at is null returning id',
        [d.id, outlet, d.countedCash, d.at, employeeId]);
      need(r.length, 'shift tidak ditemukan atau sudah ditutup', 409);
      return;
    }
    case 'cash.in':
    case 'cash.out': {
      const movementType = type === 'cash.in' ? 'in' : 'out';
      need(Number.isInteger(d.amount) && d.amount > 0 && d.amount <= 1_000_000_000, 'amount harus bilangan bulat 1–1.000.000.000');
      const reason = typeof d.reason === 'string' ? d.reason.trim() : '';
      need(reason.length >= 1 && reason.length <= 200, 'alasan wajib diisi (maks. 200 karakter)');
      const employeeId = await cashier(q, d.employeeId, 'hanya kasir atau owner yang boleh mencatat kas');
      const [shift] = await q('select closed_at from shifts where id=$1 and outlet_id=$2 for update', [d.shiftId, outlet]);
      need(shift, 'shift tidak ditemukan', 404);
      need(shift.closed_at === null, 'shift sudah ditutup', 409);
      await q('insert into cash_movements(tenant_id,id,shift_id,device_id,employee_id,type,amount,reason,created_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [t, d.id, d.shiftId, s.d, employeeId, movementType, d.amount, reason, d.at]);
      return;
    }
    case 'order.create': {
      const employeeId = (await activeEmployee(q, d.employeeId)).id;
      const orderType = d.orderType ?? 'dine_in';
      need(orderType === 'dine_in' || orderType === 'takeaway', 'orderType harus dine_in atau takeaway');
      const tableId = d.tableId ?? null;
      need(!(orderType === 'takeaway' && tableId), 'takeaway tidak memakai meja');
      if (tableId) {
        need(isUuid(tableId), 'tableId tidak valid');
        const [table] = await q('select id from dining_tables where id=$1 and outlet_id=$2', [tableId, outlet]);
        need(table, 'meja tidak ditemukan di outlet perangkat', 404);
      }
      const discount = d.discount ?? 0;
      need(Number.isInteger(discount) && discount >= 0 && discount <= 1_000_000_000, 'discount harus bilangan bulat 0 atau lebih');
      const discountApprovedBy = discount > 0 ? await ownerApprover(q, d.discountApprovedBy) : null;
      await q(`insert into orders(tenant_id,id,outlet_id,device_id,table_id,employee_id,receipt_no,order_type,service_bp,tax_bp,tax_inclusive,round_to,discount,discount_approved_by,created_at)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [t, d.id, outlet, s.d, tableId, employeeId, d.receiptNo, orderType, d.serviceBp, d.taxBp, d.taxInclusive, d.roundTo, discount, discountApprovedBy, d.at]);
      const flags = await addItems(q, t, d.id, d.items, employeeId);
      if (flags.length) await q('update orders set review_flags=$2::jsonb where id=$1', [d.id, JSON.stringify(flags)]);
      return recalc(q, d.id);
    }
    case 'order.add_items': {
      const employeeId = (await activeEmployee(q, d.employeeId)).id;
      const o = await ownOrder(q, d.orderId, outlet);
      need(o.status === 'open', 'order sudah selesai', 409);
      const flags = await addItems(q, t, d.orderId, d.items, employeeId);
      if (flags.length) await q('update orders set review_flags = review_flags || $2::jsonb where id=$1', [d.orderId, JSON.stringify(flags)]);
      return recalc(q, d.orderId);
    }
    case 'payment.add': {
      const employeeId = await cashier(q, d.employeeId, 'hanya kasir atau owner yang boleh menerima pembayaran');
      need(d.method === 'cash' || d.method === 'qris' || d.method === 'transfer', 'metode pembayaran harus cash, qris, atau transfer');
      need(Number.isInteger(d.amount) && d.amount > 0 && d.amount <= 1_000_000_000, 'amount harus bilangan bulat 1–1.000.000.000');
      const isCash = d.method === 'cash';
      if (isCash) need(d.shiftId !== undefined && d.shiftId !== null, 'pembayaran tunai wajib memakai shiftId');
      if (d.shiftId !== undefined && d.shiftId !== null) need(isUuid(d.shiftId), 'shiftId tidak valid');
      const o = await ownOrder(q, d.orderId, outlet);
      let shift: { closed_at: unknown; device_id: string | null } | null = null;
      if (d.shiftId !== undefined && d.shiftId !== null) {
        const [row] = await q('select closed_at, device_id from shifts where id=$1 and outlet_id=$2 for update', [d.shiftId, outlet]);
        need(row, 'shift tidak ditemukan', 404);
        // Tunai hanya boleh masuk ke shift perangkat pengirim; non-tunai mengikuti kebijakan shift yang sudah ada.
        need(!isCash || row.device_id === s.d, 'shift bukan milik perangkat ini', 403);
        shift = row;
      }
      const reviewReasons: string[] = [];
      if (o.status === 'paid') reviewReasons.push('order sudah dibayar lunas');
      else if (o.status === 'void') reviewReasons.push('order sudah dibatalkan');
      else if (o.status === 'refunded') reviewReasons.push('order sudah direfund');
      if (shift && shift.closed_at !== null) reviewReasons.push('shift sudah ditutup');
      if (!reviewReasons.length) {
        // pembayaran gabungan boleh, asal totalnya tidak melebihi tagihan order
        const [p] = await q('select coalesce(sum(amount),0)::int as paid from payments where order_id=$1 and review_reason is null', [d.orderId]);
        need(d.amount <= o.total - p.paid, 'nominal melebihi sisa tagihan');
      }
      // Uang sudah diterima di kasir: pembayaran yang tidak bisa diterapkan tetap disimpan untuk ditinjau owner.
      const reviewReason = reviewReasons.length ? reviewReasons.join('; ') : null;
      await q('insert into payments(tenant_id,id,order_id,shift_id,device_id,employee_id,method,amount,paid_at,review_reason) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [t, d.id, d.orderId, d.shiftId ?? null, s.d, employeeId, d.method, d.amount, d.at, reviewReason]);
      if (reviewReason) return;
      return recalc(q, d.orderId);
    }
    case 'item.void': {
      const o = await ownOrder(q, d.orderId, outlet);
      need(o.status === 'open', 'order sudah selesai', 409);
      need(d.reason, 'alasan wajib diisi');
      const approvedBy = await ownerApprover(q, d.approvedBy);
      const r = await q('update order_items set voided_by=$3, void_reason=$4, voided_at=$5 where id=$1 and order_id=$2 and voided_by is null returning id',
        [d.itemId, d.orderId, approvedBy, d.reason, d.at ?? new Date().toISOString()]);
      need(r.length, 'item tidak ditemukan atau sudah batal', 409);
      // Stok yang sudah dipotong selalu dikembalikan dulu; barang terbuang lalu dicatat sebagai pemakaian (net nol).
      await restoreItemStock(q, d.itemId, 'void_return');
      if (d.stock !== 'return') {
        await q(`insert into stock_movements(tenant_id,ingredient_id,qty,reason,order_item_id)
          select tenant_id,ingredient_id,-qty,'void_discard',order_item_id from stock_movements where order_item_id=$1 and reason='void_return'`, [d.itemId]);
      }
      return recalc(q, d.orderId);
    }
    case 'order.refund': {
      const o = await ownOrder(q, d.orderId, outlet);
      need(o.status === 'paid', 'hanya order lunas yang bisa direfund', 409);
      const reason = typeof d.reason === 'string' ? d.reason.trim() : '';
      need(reason.length >= 1 && reason.length <= 200, 'alasan refund wajib diisi (maks. 200 karakter)');
      const method = d.method ?? 'cash';
      need(method === 'cash' || method === 'qris' || method === 'transfer', 'metode refund tidak dikenal');
      const approvedBy = await ownerApprover(q, d.approvedBy);
      const [emp] = await q('select id from employees where id=$1 and active', [d.employeeId]);
      need(emp, 'petugas tidak ditemukan');
      let shiftId: string | null = null;
      if (d.shiftId !== undefined && d.shiftId !== null) {
        need(isUuid(d.shiftId), 'shiftId tidak valid');
        const [shift] = await q('select closed_at from shifts where id=$1 and outlet_id=$2', [d.shiftId, outlet]);
        need(shift, 'shift tidak ditemukan', 404);
        need(shift.closed_at === null, 'shift sudah ditutup', 409);
        shiftId = d.shiftId;
      }
      need(method !== 'cash' || shiftId !== null, 'refund tunai wajib memakai shiftId');
      need(Number.isInteger(o.total) && o.total > 0, 'total order tidak valid untuk direfund', 409);
      const stock = d.stock === 'return' ? 'return' : 'discard';
      await q(`insert into refunds(tenant_id,id,order_id,outlet_id,shift_id,device_id,employee_id,approved_by,method,amount,stock,reason,created_at)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [t, d.id, d.orderId, outlet, shiftId, s.d, emp.id, approvedBy, method, o.total, stock, reason, d.at ?? new Date().toISOString()]);
      const r = await q("update orders set status='refunded' where id=$1 and status='paid' returning id", [d.orderId]);
      need(r.length, 'order sudah direfund', 409);
      if (stock === 'return') {
        await q(`insert into stock_movements(tenant_id,ingredient_id,qty,reason,order_item_id)
          select m.tenant_id, m.ingredient_id, -m.qty, 'refund_return', m.order_item_id
          from stock_movements m
          join order_items oi on oi.tenant_id = m.tenant_id and oi.id = m.order_item_id
          where oi.order_id = $1 and oi.voided_by is null and m.reason = 'sale'`, [d.orderId]);
      }
      return;
    }
    default: throw new HttpError(400, 'jenis operasi tidak dikenal');
  }
}

const CONFLICT_ID = 'konflik: op id sudah dipakai untuk payload yang berbeda';

/** Satu operasi = satu transaksi. op.id yang sama hanya diterapkan sekali dan payload-nya harus identik. */
export async function push(s: Session, ops: Op[]) {
  need(Array.isArray(ops) && ops.length <= 100, 'ops maksimal 100');
  const subscription = await tx(s.t, (q) => loadSubscription(q, s.t));
  need(subscription.state !== 'expired', 'masa langganan sudah berakhir; hubungi pemilik untuk memperpanjang', 402);
  const results = [];
  for (const op of ops) {
    try {
      const hash = operationHash(op);
      const status = await tx(s.t, async (q) => {
        const fresh = await q('insert into sync_ops(tenant_id,op_id,payload_hash) values($1,$2,$3) on conflict do nothing returning op_id', [s.t, op.id, hash]);
        if (fresh.length) {
          await apply(q, s, op);
          return 'applied';
        }
        const [existing] = await q('select payload_hash from sync_ops where tenant_id=$1 and op_id=$2', [s.t, op.id]);
        need(existing, 'operasi duplikat tidak ditemukan', 409);
        if (existing.payload_hash === null) {
          // Baris lama (sebelum migrasi hash): ikat hash pada retry pertama agar kompatibel.
          await q('update sync_ops set payload_hash=$3 where tenant_id=$1 and op_id=$2 and payload_hash is null', [s.t, op.id, hash]);
          const [bound] = await q('select payload_hash from sync_ops where tenant_id=$1 and op_id=$2', [s.t, op.id]);
          need(bound?.payload_hash === hash, CONFLICT_ID, 409);
          return 'duplicate';
        }
        need(existing.payload_hash === hash, CONFLICT_ID, 409);
        return 'duplicate';
      });
      results.push({ id: op.id, ok: true, status });
    } catch (e: any) {
      // gagal = rollback, op.id tidak tercatat, jadi boleh dikirim ulang
      const known = e instanceof HttpError || /^(22|23)/.test(e?.code ?? '');
      if (!known) console.error(e);
      results.push({ id: op.id, ok: false, error: e instanceof HttpError ? e.message : known ? 'data tidak valid atau bentrok' : 'kesalahan server', retry: !known });
    }
  }
  return { results };
}
