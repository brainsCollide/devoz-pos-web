import type { Q } from './db.ts';

export type ReviewFlag = { code: string; message: string };

export type ReviewPayment = {
  id: string;
  order_id: string;
  receipt_no: string;
  outlet_name: string;
  method: 'cash' | 'qris' | 'transfer';
  amount: number;
  paid_at: string;
  review_reason: string;
  employee_name: string | null;
  device_name: string | null;
};

export type ReviewOrder = {
  id: string;
  receipt_no: string;
  outlet_name: string;
  status: 'open' | 'paid' | 'void' | 'refunded';
  total: number;
  item_count: number;
  created_at: string;
  cashier_name: string;
  device_name: string | null;
  review_flags: ReviewFlag[];
};

export type ReviewList = { payments: ReviewPayment[]; orders: ReviewOrder[] };

function parseFlags(value: unknown): ReviewFlag[] {
  let parsed = value;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((f): f is Record<string, unknown> => Boolean(f) && typeof f === 'object')
    .map((f) => ({ code: String(f.code ?? ''), message: String(f.message ?? '') }));
}

/** Daftar "Perlu ditinjau" untuk owner: pembayaran yang tertahan dan order yang harga/variannya menyimpang. */
export async function reviewList(q: Q, { limit }: { limit: number }): Promise<ReviewList> {
  const paymentRows = await q(
    `select p.id, p.order_id, o.receipt_no, ou.name as outlet_name, p.method, p.amount,
            p.paid_at, p.review_reason, e.name as employee_name, d.name as device_name
     from payments p
     join orders o on o.tenant_id = p.tenant_id and o.id = p.order_id
     join outlets ou on ou.tenant_id = o.tenant_id and ou.id = o.outlet_id
     left join employees e on e.tenant_id = p.tenant_id and e.id = p.employee_id
     left join devices d on d.id = p.device_id
     where p.review_reason is not null
     order by p.paid_at desc, p.id desc
     limit $1`,
    [limit],
  );
  const payments: ReviewPayment[] = paymentRows.map((r) => ({
    id: r.id,
    order_id: r.order_id,
    receipt_no: r.receipt_no,
    outlet_name: r.outlet_name,
    method: r.method,
    amount: Number(r.amount),
    paid_at: r.paid_at,
    review_reason: r.review_reason,
    employee_name: r.employee_name ?? null,
    device_name: r.device_name ?? null,
  }));

  const orderRows = await q(
    `select o.id, o.receipt_no, ou.name as outlet_name, o.status, o.total, o.created_at,
            o.review_flags, e.name as cashier_name, d.name as device_name,
            coalesce(i.item_count, 0)::int as item_count
     from orders o
     join outlets ou on ou.tenant_id = o.tenant_id and ou.id = o.outlet_id
     join employees e on e.tenant_id = o.tenant_id and e.id = o.employee_id
     left join devices d on d.id = o.device_id
     left join (
       select tenant_id, order_id, sum(qty)::int as item_count
       from order_items where voided_by is null group by tenant_id, order_id
     ) i on i.tenant_id = o.tenant_id and i.order_id = o.id
     where o.review_flags <> '[]'::jsonb
     order by o.created_at desc, o.id desc
     limit $1`,
    [limit],
  );
  const orders: ReviewOrder[] = orderRows.map((r) => ({
    id: r.id,
    receipt_no: r.receipt_no,
    outlet_name: r.outlet_name,
    status: r.status,
    total: Number(r.total),
    item_count: Number(r.item_count),
    created_at: r.created_at,
    cashier_name: r.cashier_name,
    device_name: r.device_name ?? null,
    review_flags: parseFlags(r.review_flags),
  }));

  return { payments, orders };
}
