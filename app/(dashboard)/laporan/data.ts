// Bentuk data mengikuti respons GET /api/v1/reports/daily dan /reports/shifts.
export type PaymentMethod = 'cash' | 'qris' | 'transfer';

export type DailyReport = {
  date: string;
  summary: {
    subtotal: number;
    discount: number;
    service: number;
    tax: number;
    rounding: number;
    total: number;
    transactions: number;
    items_sold: number;
    avg_per_transaction: number;
  };
  hours: { hour: number; transactions: number; amount: number }[];
  methods: { method: PaymentMethod; count: number; amount: number }[];
  top_products: { product_id: string; name: string; qty: number; amount: number }[];
};

export type ShiftRow = {
  id: string;
  outlet_name: string;
  cashier_name: string;
  opened_at: string;
  closed_at: string | null;
  opening_cash: number;
  total_sales: number;
  cash_sales: number;
  cash_in: number;
  cash_out: number;
  non_cash_sales: number;
  payment_count: number;
  transaction_count: number;
  expected_cash: number;
  counted_cash: number | null;
  difference: number | null;
};

export type CashMovement = {
  id: string;
  shift_id: string;
  type: 'in' | 'out';
  amount: number;
  reason: string;
  created_at: string;
  cashier_name: string;
  outlet_name: string;
};

export type ShiftReport = {
  from: string;
  to: string;
  shifts: ShiftRow[];
  cash_movements: CashMovement[];
  totals: {
    shifts: number;
    open: number;
    total_sales: number;
    cash_sales: number;
    cash_in: number;
    cash_out: number;
    non_cash_sales: number;
    difference: number;
  };
};

export const PAYMENT_METHOD_META: Record<PaymentMethod, { label: string; icon: string }> = {
  cash: { label: 'Tunai', icon: 'payments' },
  qris: { label: 'QRIS', icon: 'qr_code_2' },
  transfer: { label: 'Transfer Bank', icon: 'account_balance' },
};

export function formatTimeWib(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}

export function formatDateWib(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}
