export type OrderTotalsInput = {
  subtotal: number;
  discount: number;
  serviceBp: number;
  taxBp: number;
  taxInclusive: boolean;
  roundTo: number;
};

// Urutan hitung: subtotal - diskon, + service charge, + pajak, lalu pembulatan.
// Bila harga termasuk pajak, total tidak ditambah pajak lagi; komponen pajak
// diekstrak dari (subtotal - diskon + service) memakai tarif bruto.
export function calcOrderTotals(o: OrderTotalsInput) {
  const base = Math.max(0, o.subtotal - o.discount);
  const service = Math.round((base * o.serviceBp) / 10000);
  const beforeTax = base + service;
  const tax = o.taxInclusive
    ? Math.round((beforeTax * o.taxBp) / (10000 + o.taxBp))
    : Math.round((beforeTax * o.taxBp) / 10000);
  const rawTotal = beforeTax + (o.taxInclusive ? 0 : tax);
  const total = Math.round(rawTotal / o.roundTo) * o.roundTo;
  return { service, tax, rounding: total - rawTotal, total };
}
