export function formatRupiah(value: number, opts: { sign?: boolean } = {}) {
  const abs = Math.abs(Math.round(value)).toLocaleString('id-ID');
  const prefix = value < 0 ? '-' : opts.sign && value > 0 ? '+' : '';
  return `${prefix}Rp ${abs}`;
}

export function formatCompactRupiah(value: number) {
  if (value >= 1_000_000) return `Rp ${(value / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  if (value >= 1_000) return `Rp ${Math.round(value / 1_000)} rb`;
  return `Rp ${value}`;
}

export function formatNumber(value: number) {
  return Math.round(value).toLocaleString('id-ID');
}

export function formatTime(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDateLong(date: Date) {
  return date.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function formatDateShort(iso: string | Date) {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

export function formatDayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay) return 'Hari ini';
  if (d.toDateString() === yesterday.toDateString()) return 'Kemarin';
  return formatDateShort(d);
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function methodLabel(method: 'cash' | 'qris' | 'transfer') {
  return method === 'cash' ? 'Tunai' : method === 'qris' ? 'QRIS' : 'Transfer';
}

export function statusLabel(status: 'paid' | 'open' | 'refunded' | 'void') {
  return status === 'paid' ? 'Lunas' : status === 'open' ? 'Terbuka' : status === 'refunded' ? 'Refund' : 'Batal';
}

export function receiptNumber(deviceCode: string, date: Date, seq: number) {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${deviceCode}-${yy}${mm}${dd}-${String(seq).padStart(4, '0')}`;
}
