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
  non_cash_sales: number;
  payment_count: number;
  transaction_count: number;
  expected_cash: number;
  counted_cash: number | null;
  difference: number | null;
};

export type ShiftReport = {
  from: string;
  to: string;
  shifts: ShiftRow[];
  totals: { shifts: number; open: number; total_sales: number; cash_sales: number; non_cash_sales: number; difference: number };
};

export const PAYMENT_METHOD_META: Record<PaymentMethod, { label: string; icon: string }> = {
  cash: { label: 'Tunai', icon: 'payments' },
  qris: { label: 'QRIS', icon: 'qr_code_2' },
  transfer: { label: 'Transfer Bank', icon: 'account_balance' },
};

export const SAMPLE_DAILY: DailyReport = {
  date: '2026-12-27',
  summary: {
    subtotal: 13000000,
    discount: 142900,
    service: 642855,
    tax: 1349996,
    rounding: 49,
    total: 14850000,
    transactions: 128,
    items_sold: 342,
    avg_per_transaction: 116016,
  },
  hours: [
    { hour: 9, transactions: 3, amount: 350000 },
    { hour: 10, transactions: 6, amount: 725000 },
    { hour: 11, transactions: 9, amount: 1120000 },
    { hour: 12, transactions: 21, amount: 2480000 },
    { hour: 13, transactions: 17, amount: 1960000 },
    { hour: 14, transactions: 10, amount: 1180000 },
    { hour: 15, transactions: 8, amount: 890000 },
    { hour: 16, transactions: 7, amount: 760000 },
    { hour: 17, transactions: 8, amount: 940000 },
    { hour: 18, transactions: 12, amount: 1460000 },
    { hour: 19, transactions: 14, amount: 1635000 },
    { hour: 20, transactions: 7, amount: 860000 },
    { hour: 21, transactions: 6, amount: 490000 },
  ],
  methods: [
    { method: 'qris', count: 62, amount: 7420000 },
    { method: 'cash', count: 41, amount: 4305000 },
    { method: 'transfer', count: 25, amount: 3125000 },
  ],
  top_products: [
    { product_id: 'prd-kopi-susu', name: 'Kopi Susu Gula Aren', qty: 64, amount: 1408000 },
    { product_id: 'prd-nasi-goreng', name: 'Nasi Goreng Kampung', qty: 41, amount: 1148000 },
    { product_id: 'prd-burger-wagyu', name: 'Burger Wagyu Spesial', qty: 22, amount: 990000 },
    { product_id: 'prd-es-teh', name: 'Es Teh Manis', qty: 58, amount: 696000 },
    { product_id: 'prd-croissant', name: 'Croissant Almond', qty: 21, amount: 525000 },
  ],
};

export const SAMPLE_SHIFTS: ShiftReport = {
  from: '2026-12-27',
  to: '2026-12-27',
  shifts: [
    {
      id: 'shift-malam',
      outlet_name: 'Cabang Sudirman',
      cashier_name: 'Dewi Lestari',
      opened_at: '2026-12-27T15:00:00.000Z',
      closed_at: null,
      opening_cash: 500000,
      total_sales: 2250000,
      cash_sales: 240000,
      non_cash_sales: 2010000,
      payment_count: 24,
      transaction_count: 24,
      expected_cash: 740000,
      counted_cash: null,
      difference: null,
    },
    {
      id: 'shift-siang',
      outlet_name: 'Cabang Sudirman',
      cashier_name: 'Budi Santoso',
      opened_at: '2026-12-27T09:00:00.000Z',
      closed_at: '2026-12-27T15:00:00.000Z',
      opening_cash: 500000,
      total_sales: 6180000,
      cash_sales: 1925000,
      non_cash_sales: 4255000,
      payment_count: 56,
      transaction_count: 54,
      expected_cash: 2425000,
      counted_cash: 2410000,
      difference: -15000,
    },
    {
      id: 'shift-pagi',
      outlet_name: 'Cabang Sudirman',
      cashier_name: 'Siti Rahma',
      opened_at: '2026-12-27T01:00:00.000Z',
      closed_at: '2026-12-27T09:00:00.000Z',
      opening_cash: 500000,
      total_sales: 6420000,
      cash_sales: 2140000,
      non_cash_sales: 4280000,
      payment_count: 52,
      transaction_count: 50,
      expected_cash: 2640000,
      counted_cash: 2640000,
      difference: 0,
    },
  ],
  totals: {
    shifts: 3,
    open: 1,
    total_sales: 14850000,
    cash_sales: 4305000,
    non_cash_sales: 10545000,
    difference: -15000,
  },
};

export function formatTimeWib(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso));
}
