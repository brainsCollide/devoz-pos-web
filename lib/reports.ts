import type { Q } from './db.ts';
import { need } from './error.ts';
import { calcOrderTotals } from './totals.ts';

const TZ = 'Asia/Jakarta';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseDate(value: string | null, name: string): string {
  need(typeof value === 'string' && DATE_RE.test(value), `${name} wajib (YYYY-MM-DD)`);
  const date = new Date(value + 'T00:00:00Z');
  need(!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value, `${name} tidak valid`);
  return value;
}

export function parseOutlet(value: string | null): string | null {
  if (!value) return null;
  need(UUID_RE.test(value), 'outlet_id tidak valid');
  return value;
}

export function parseLimit(value: string | null, fallback: number, max: number): number {
  if (value === null || value === '') return fallback;
  need(/^\d+$/.test(value), 'limit tidak valid');
  const n = Number(value);
  need(n >= 1 && n <= max, `limit harus 1-${max}`);
  return n;
}

/**
 * Penjualan harian: order yang pernah lunas (status 'paid' atau 'refunded') menurut
 * pembayaran terakhirnya pada tanggal tersebut (WIB). Order yang kemudian direfund
 * tetap dihitung pada tanggal penjualannya, lalu refund dikurangkan pada tanggal refund.
 * Order yang belum lunas dan item void tidak dihitung.
 */
export async function dailyReport(q: Q, { date, outletId }: { date: string; outletId: string | null }) {
  const orders = await q(
    `select o.id, o.total, o.discount, o.service_bp, o.tax_bp, o.tax_inclusive, o.round_to,
            coalesce(i.subtotal, 0)::int as subtotal, coalesce(i.qty, 0)::int as items_sold,
            extract(hour from (po.paid_at at time zone $3::text))::int as paid_hour
     from orders o
     join (
       select tenant_id, order_id, max(paid_at) as paid_at
       from payments where review_reason is null group by tenant_id, order_id
     ) po on po.tenant_id = o.tenant_id and po.order_id = o.id
     left join (
       select tenant_id, order_id, sum(price * qty)::int as subtotal, sum(qty)::int as qty
       from order_items where voided_by is null group by tenant_id, order_id
     ) i on i.tenant_id = o.tenant_id and i.order_id = o.id
     where o.status in ('paid','refunded')
       and (po.paid_at at time zone $3::text)::date = $1::date
       and ($2::uuid is null or o.outlet_id = $2::uuid)
     order by po.paid_at`,
    [date, outletId, TZ],
  );

  const summary = {
    subtotal: 0, discount: 0, service: 0, tax: 0, rounding: 0,
    gross_total: 0, refund_total: 0, total: 0, transactions: 0, items_sold: 0, avg_per_transaction: 0,
  };
  const byHour = new Map<number, { hour: number; transactions: number; amount: number }>();
  for (const o of orders) {
    const t = calcOrderTotals({
      subtotal: o.subtotal, discount: o.discount, serviceBp: o.service_bp,
      taxBp: o.tax_bp, taxInclusive: o.tax_inclusive, roundTo: o.round_to,
    });
    summary.subtotal += o.subtotal;
    summary.discount += o.discount;
    summary.service += t.service;
    summary.tax += t.tax;
    summary.rounding += t.rounding;
    summary.gross_total += o.total;
    summary.transactions += 1;
    summary.items_sold += o.items_sold;
    const h = byHour.get(o.paid_hour) ?? { hour: o.paid_hour, transactions: 0, amount: 0 };
    h.transactions += 1;
    h.amount += o.total;
    byHour.set(o.paid_hour, h);
  }
  summary.avg_per_transaction = summary.transactions ? Math.round(summary.gross_total / summary.transactions) : 0;
  const hours = [...byHour.values()].sort((a, b) => a.hour - b.hour);

  const methods = await q(
    `with paid as (
       select o.tenant_id, o.id, max(p.paid_at) as paid_at
       from orders o
       join payments p on p.tenant_id = o.tenant_id and p.order_id = o.id
       where o.status in ('paid','refunded') and p.review_reason is null and ($2::uuid is null or o.outlet_id = $2::uuid)
       group by o.tenant_id, o.id
     )
     select p.method, count(*)::int as count, sum(p.amount)::int as amount
     from payments p
     join paid on paid.tenant_id = p.tenant_id and paid.id = p.order_id
     where p.review_reason is null and (paid.paid_at at time zone $3::text)::date = $1::date
     group by p.method
     order by amount desc, p.method`,
    [date, outletId, TZ],
  );

  const topProducts = await q(
    `with paid as (
       select o.tenant_id, o.id, max(p.paid_at) as paid_at
       from orders o
       join payments p on p.tenant_id = o.tenant_id and p.order_id = o.id
       where o.status in ('paid','refunded') and p.review_reason is null and ($2::uuid is null or o.outlet_id = $2::uuid)
       group by o.tenant_id, o.id
     )
     select oi.product_id, max(oi.name) as name, sum(oi.qty)::int as qty, sum(oi.qty * oi.price)::int as amount
     from order_items oi
     join paid on paid.tenant_id = oi.tenant_id and paid.id = oi.order_id
     where oi.voided_by is null and (paid.paid_at at time zone $3::text)::date = $1::date
     group by oi.product_id
     order by amount desc, qty desc
     limit 10`,
    [date, outletId, TZ],
  );

  // Omzet tanggal penjualan tetap; refund dikurangkan pada tanggal refund terjadi.
  const refundRows = await q(
    `select r.id, r.order_id, r.amount, r.method, r.reason, r.created_at,
            o.receipt_no, e.name as employee_name, a.name as approved_by_name
     from refunds r
     join orders o on o.tenant_id = r.tenant_id and o.id = r.order_id
     join employees e on e.tenant_id = r.tenant_id and e.id = r.employee_id
     join employees a on a.tenant_id = r.tenant_id and a.id = r.approved_by
     where (r.created_at at time zone $3::text)::date = $1::date
       and ($2::uuid is null or r.outlet_id = $2::uuid)
     order by r.created_at desc, r.id desc`,
    [date, outletId, TZ],
  );
  const refunds = refundRows.map((r) => ({
    id: r.id,
    order_id: r.order_id,
    receipt_no: r.receipt_no,
    amount: Number(r.amount),
    method: r.method as 'cash' | 'qris' | 'transfer',
    reason: r.reason,
    created_at: r.created_at,
    employee_name: r.employee_name,
    approved_by_name: r.approved_by_name,
  }));
  summary.refund_total = refunds.reduce((sum, r) => sum + r.amount, 0);
  summary.total = summary.gross_total - summary.refund_total;

  return { date, summary, hours, methods, top_products: topProducts, refunds };
}

/**
 * Transaksi lunas terbaru lintas tanggal (urut waktu pembayaran terakhir).
 * Metode pembayaran diurutkan dari nominal terbesar supaya split bill tetap terbaca.
 */
export async function recentOrders(q: Q, { outletId, limit }: { outletId: string | null; limit: number }) {
  const rows = await q(
    `with paid as (
       select o.tenant_id, o.id, o.receipt_no, max(p.paid_at) as paid_at
       from orders o
       join payments p on p.tenant_id = o.tenant_id and p.order_id = o.id
       where o.status = 'paid' and p.review_reason is null and ($1::uuid is null or o.outlet_id = $1::uuid)
       group by o.tenant_id, o.id, o.receipt_no
       order by paid_at desc, receipt_no desc
       limit $2
     )
     select o.id, o.receipt_no, paid.paid_at, e.name as cashier_name,
            coalesce(i.item_count, 0)::int as item_count, o.total,
            coalesce((
              select array_agg(m.method order by m.amount desc, m.method)
              from (
                select p2.method, sum(p2.amount) as amount
                from payments p2
                where p2.tenant_id = o.tenant_id and p2.order_id = o.id and p2.review_reason is null
                group by p2.method
              ) m
            ), '{}') as methods
     from paid
     join orders o on o.tenant_id = paid.tenant_id and o.id = paid.id
     join employees e on e.tenant_id = o.tenant_id and e.id = o.employee_id
     left join (
       select tenant_id, order_id, sum(qty)::int as item_count
       from order_items where voided_by is null group by tenant_id, order_id
     ) i on i.tenant_id = o.tenant_id and i.order_id = o.id
     order by paid.paid_at desc, paid.receipt_no desc`,
    [outletId, limit],
  );
  return rows.map((r) => ({
    id: r.id,
    receipt_no: r.receipt_no,
    paid_at: r.paid_at,
    cashier_name: r.cashier_name,
    item_count: Number(r.item_count),
    total: Number(r.total),
    methods: r.methods as string[],
  }));
}

/**
 * Rekap per shift: penjualan tiap shift dan selisih kas.
 * Kas seharusnya = modal awal + penerimaan tunai + kas masuk − kas keluar shift itu.
 * Shift yang masih berjalan belum punya selisih (null) karena kas fisik belum dihitung.
 */
export async function shiftReport(q: Q, { from, to, outletId }: { from: string; to: string; outletId: string | null }) {
  const days = (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5;
  need(days >= 0, 'tanggal from harus sebelum to');
  need(days <= 92, 'rentang laporan maksimal 92 hari');

  const rows = await q(
    `select s.id, s.opened_at, s.closed_at, s.opening_cash, s.counted_cash,
            o.name as outlet_name, e.name as cashier_name,
            coalesce(p.total_sales, 0)::int as total_sales,
            coalesce(p.cash_sales, 0)::int as cash_sales,
            coalesce(p.payment_count, 0)::int as payment_count,
            coalesce(p.transaction_count, 0)::int as transaction_count,
            coalesce(c.cash_in, 0)::int as cash_in,
            coalesce(c.cash_out, 0)::int as cash_out,
            coalesce(rf.refund_total, 0)::int as refund_total,
            coalesce(rf.cash_refund, 0)::int as cash_refund
     from shifts s
     join outlets o on o.tenant_id = s.tenant_id and o.id = s.outlet_id
     join employees e on e.tenant_id = s.tenant_id and e.id = s.opened_by
     left join (
       select tenant_id, shift_id,
              sum(amount)::int as total_sales,
              coalesce(sum(amount) filter (where method = 'cash'), 0)::int as cash_sales,
              count(*)::int as payment_count,
              count(distinct order_id)::int as transaction_count
       from payments
       where shift_id is not null and review_reason is null
       group by tenant_id, shift_id
     ) p on p.tenant_id = s.tenant_id and p.shift_id = s.id
     left join (
       select tenant_id, shift_id,
              coalesce(sum(amount) filter (where type = 'in'), 0)::int as cash_in,
              coalesce(sum(amount) filter (where type = 'out'), 0)::int as cash_out
       from cash_movements
       group by tenant_id, shift_id
     ) c on c.tenant_id = s.tenant_id and c.shift_id = s.id
     left join (
       select tenant_id, shift_id,
              sum(amount)::int as refund_total,
              coalesce(sum(amount) filter (where method = 'cash'), 0)::int as cash_refund
       from refunds
       where shift_id is not null
       group by tenant_id, shift_id
     ) rf on rf.tenant_id = s.tenant_id and rf.shift_id = s.id
     where (s.opened_at at time zone $4::text)::date between $1::date and $2::date
       and ($3::uuid is null or s.outlet_id = $3::uuid)
     order by s.opened_at desc`,
    [from, to, outletId, TZ],
  );

  const movementRows = await q(
    `select m.id, m.shift_id, m.type, m.amount, m.reason, m.created_at,
            e.name as cashier_name, o.name as outlet_name
     from cash_movements m
     join shifts s on s.tenant_id = m.tenant_id and s.id = m.shift_id
     join employees e on e.tenant_id = s.tenant_id and e.id = s.opened_by
     join outlets o on o.tenant_id = s.tenant_id and o.id = s.outlet_id
     where (s.opened_at at time zone $4::text)::date between $1::date and $2::date
       and ($3::uuid is null or s.outlet_id = $3::uuid)
     order by m.created_at desc, m.id desc`,
    [from, to, outletId, TZ],
  );

  const cashMovements = movementRows.map((m) => ({
    id: m.id,
    shift_id: m.shift_id,
    type: m.type as 'in' | 'out',
    amount: Number(m.amount),
    reason: m.reason,
    created_at: m.created_at,
    cashier_name: m.cashier_name,
    outlet_name: m.outlet_name,
  }));

  const shifts = rows.map((r) => {
    const opening = Number(r.opening_cash);
    const cashSales = Number(r.cash_sales);
    const cashIn = Number(r.cash_in);
    const cashOut = Number(r.cash_out);
    const totalSales = Number(r.total_sales);
    const refundTotal = Number(r.refund_total);
    const cashRefund = Number(r.cash_refund);
    const expected = opening + cashSales + cashIn - cashOut - cashRefund;
    const closed = r.closed_at !== null;
    const counted = r.counted_cash === null ? null : Number(r.counted_cash);
    return {
      id: r.id,
      outlet_name: r.outlet_name,
      cashier_name: r.cashier_name,
      opened_at: r.opened_at,
      closed_at: r.closed_at,
      opening_cash: opening,
      total_sales: totalSales,
      cash_sales: cashSales,
      cash_in: cashIn,
      cash_out: cashOut,
      non_cash_sales: totalSales - cashSales,
      refund_total: refundTotal,
      cash_refund: cashRefund,
      payment_count: Number(r.payment_count),
      transaction_count: Number(r.transaction_count),
      expected_cash: expected,
      counted_cash: counted,
      difference: closed && counted !== null ? counted - expected : null,
    };
  });

  const totals = {
    shifts: shifts.length,
    open: shifts.filter((s) => s.closed_at === null).length,
    total_sales: shifts.reduce((a, s) => a + s.total_sales, 0),
    cash_sales: shifts.reduce((a, s) => a + s.cash_sales, 0),
    cash_in: shifts.reduce((a, s) => a + s.cash_in, 0),
    cash_out: shifts.reduce((a, s) => a + s.cash_out, 0),
    non_cash_sales: shifts.reduce((a, s) => a + s.non_cash_sales, 0),
    refund_total: shifts.reduce((a, s) => a + s.refund_total, 0),
    cash_refund: shifts.reduce((a, s) => a + s.cash_refund, 0),
    difference: shifts.reduce((a, s) => a + (s.difference ?? 0), 0),
  };

  return { from, to, shifts, cash_movements: cashMovements, totals };
}

/**
 * Jejak penyesuaian transaksi untuk owner: item yang di-void, diskon yang
 * diberikan, dan refund order lunas pada rentang tanggal (WIB).
 */
export async function adjustmentsReport(q: Q, { from, to, outletId }: { from: string; to: string; outletId: string | null }) {
  const days = (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5;
  need(days >= 0, 'tanggal from harus sebelum to');
  need(days <= 92, 'rentang laporan maksimal 92 hari');

  const voidRows = await q(
    `select oi.id, oi.order_id, oi.name, oi.qty, oi.price, oi.void_reason,
            coalesce(oi.voided_at, o.created_at) as voided_at,
            o.receipt_no, ou.name as outlet_name,
            e.name as cashier_name, v.name as voided_by_name
     from order_items oi
     join orders o on o.tenant_id = oi.tenant_id and o.id = oi.order_id
     join outlets ou on ou.tenant_id = o.tenant_id and ou.id = o.outlet_id
     join employees e on e.tenant_id = o.tenant_id and e.id = o.employee_id
     join employees v on v.tenant_id = oi.tenant_id and v.id = oi.voided_by
     where oi.voided_by is not null
       and (coalesce(oi.voided_at, o.created_at) at time zone $4::text)::date between $1::date and $2::date
       and ($3::uuid is null or o.outlet_id = $3::uuid)
     order by voided_at desc, oi.id desc`,
    [from, to, outletId, TZ],
  );

  const discountRows = await q(
    `select o.id, o.receipt_no, o.discount, o.total, o.status, o.created_at, ou.name as outlet_name,
            e.name as cashier_name, a.name as approved_by_name
     from orders o
     join outlets ou on ou.tenant_id = o.tenant_id and ou.id = o.outlet_id
     join employees e on e.tenant_id = o.tenant_id and e.id = o.employee_id
     left join employees a on a.tenant_id = o.tenant_id and a.id = o.discount_approved_by
     where o.discount > 0
       and (o.created_at at time zone $4::text)::date between $1::date and $2::date
       and ($3::uuid is null or o.outlet_id = $3::uuid)
     order by o.created_at desc, o.id desc`,
    [from, to, outletId, TZ],
  );

  const refundRows = await q(
    `select r.id, r.order_id, r.amount, r.method, r.stock, r.reason, r.created_at, r.shift_id,
            o.receipt_no, ou.name as outlet_name, e.name as employee_name, a.name as approved_by_name
     from refunds r
     join orders o on o.tenant_id = r.tenant_id and o.id = r.order_id
     join outlets ou on ou.tenant_id = r.tenant_id and ou.id = r.outlet_id
     join employees e on e.tenant_id = r.tenant_id and e.id = r.employee_id
     join employees a on a.tenant_id = r.tenant_id and a.id = r.approved_by
     where (r.created_at at time zone $4::text)::date between $1::date and $2::date
       and ($3::uuid is null or r.outlet_id = $3::uuid)
     order by r.created_at desc, r.id desc`,
    [from, to, outletId, TZ],
  );

  const voids = voidRows.map((r) => ({
    id: r.id,
    order_id: r.order_id,
    receipt_no: r.receipt_no,
    outlet_name: r.outlet_name,
    name: r.name,
    qty: Number(r.qty),
    price: Number(r.price),
    amount: Number(r.qty) * Number(r.price),
    reason: r.void_reason,
    voided_at: r.voided_at,
    cashier_name: r.cashier_name,
    voided_by_name: r.voided_by_name,
  }));

  const discounts = discountRows.map((r) => ({
    id: r.id,
    receipt_no: r.receipt_no,
    outlet_name: r.outlet_name,
    discount: Number(r.discount),
    total: Number(r.total),
    order_status: r.status as string,
    created_at: r.created_at,
    cashier_name: r.cashier_name,
    approved_by_name: r.approved_by_name ?? null,
  }));

  const refunds = refundRows.map((r) => ({
    id: r.id,
    order_id: r.order_id,
    receipt_no: r.receipt_no,
    outlet_name: r.outlet_name,
    amount: Number(r.amount),
    method: r.method as 'cash' | 'qris' | 'transfer',
    stock: r.stock as 'return' | 'discard',
    reason: r.reason,
    created_at: r.created_at,
    shift_id: r.shift_id,
    employee_name: r.employee_name,
    approved_by_name: r.approved_by_name,
  }));

  const totals = {
    void_count: voids.length,
    void_amount: voids.reduce((a, v) => a + v.amount, 0),
    discount_count: discounts.length,
    discount_amount: discounts.reduce((a, d) => a + d.discount, 0),
    refund_count: refunds.length,
    refund_amount: refunds.reduce((a, r) => a + r.amount, 0),
  };

  return { from, to, voids, discounts, refunds, totals };
}
