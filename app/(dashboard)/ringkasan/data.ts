// Bentuk data dari GET /api/v1/orders/recent.
export type RecentOrder = {
  id: string;
  receipt_no: string;
  paid_at: string;
  cashier_name: string;
  item_count: number;
  total: number;
  methods: string[];
};

export function compareToYesterday(today: number, yesterday: number) {
  if (yesterday === 0) return today === 0 ? 'Belum ada transaksi kemarin' : 'Tanpa pembanding kemarin';
  const pct = ((today - yesterday) / yesterday) * 100;
  if (Math.abs(pct) < 0.05) return 'Sama dengan kemarin';
  const sign = pct > 0 ? '+' : '-';
  return `${sign}${Math.abs(pct).toFixed(1).replace('.', ',')}% dari kemarin`;
}

export function wibDate(iso: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(iso));
}

export function wibDayMonth(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(iso));
}
