function groupDigits(value: number) {
  return String(Math.abs(Math.round(value))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatRupiah(value: number) {
  return `${Math.round(value) < 0 ? '-' : ''}Rp ${groupDigits(value)}`;
}

export function formatRupiahSigned(value: number) {
  const rounded = Math.round(value);
  if (rounded === 0) return 'Rp 0';
  return `${rounded > 0 ? '+' : '-'}Rp ${groupDigits(rounded)}`;
}
