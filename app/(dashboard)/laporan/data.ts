// Bentuk data mengikuti respons GET /api/v1/reports/daily dan /reports/shifts.
export type PaymentMethod = 'cash' | 'qris' | 'transfer';

export type DailyRefund = {
  id: string;
  order_id: string;
  receipt_no: string;
  amount: number;
  method: PaymentMethod;
  reason: string;
  created_at: string;
  employee_name: string;
  approved_by_name: string;
};

export type DailyReport = {
  date: string;
  summary: {
    subtotal: number;
    discount: number;
    service: number;
    tax: number;
    rounding: number;
    gross_total: number;
    refund_total: number;
    total: number;
    transactions: number;
    items_sold: number;
    avg_per_transaction: number;
  };
  hours: { hour: number; transactions: number; amount: number }[];
  methods: { method: PaymentMethod; count: number; amount: number }[];
  top_products: { product_id: string; name: string; qty: number; amount: number }[];
  refunds: DailyRefund[];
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
  refund_total: number;
  cash_refund: number;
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
    refund_total: number;
    cash_refund: number;
    difference: number;
  };
};

export type AdjustmentVoid = {
  id: string;
  order_id: string;
  receipt_no: string;
  outlet_name: string;
  name: string;
  qty: number;
  price: number;
  amount: number;
  reason: string;
  voided_at: string;
  cashier_name: string;
  voided_by_name: string;
};

export type AdjustmentDiscount = {
  id: string;
  receipt_no: string;
  outlet_name: string;
  discount: number;
  total: number;
  order_status: 'open' | 'paid' | 'void' | 'refunded';
  created_at: string;
  cashier_name: string;
  approved_by_name: string | null;
};

export type AdjustmentRefund = {
  id: string;
  order_id: string;
  receipt_no: string;
  outlet_name: string;
  amount: number;
  method: PaymentMethod;
  stock: 'return' | 'discard';
  reason: string;
  created_at: string;
  shift_id: string | null;
  employee_name: string;
  approved_by_name: string;
};

export type AdjustmentsReport = {
  from: string;
  to: string;
  voids: AdjustmentVoid[];
  discounts: AdjustmentDiscount[];
  refunds: AdjustmentRefund[];
  totals: {
    void_count: number;
    void_amount: number;
    discount_count: number;
    discount_amount: number;
    refund_count: number;
    refund_amount: number;
  };
};

export const ORDER_STATUS_LABEL: Record<AdjustmentDiscount['order_status'], string> = {
  open: 'Berjalan',
  paid: 'Lunas',
  void: 'Batal',
  refunded: 'Refund',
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
