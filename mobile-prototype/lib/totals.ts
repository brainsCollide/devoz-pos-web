import type { Discount, OrderItem } from './types';

// Disamakan dengan aturan server (pos-web/lib/totals.ts & SPEC MVP):
// subtotal - diskon, + service charge, + pajak, lalu pembulatan. Uang selalu bilangan bulat rupiah.
export const PRICING = { serviceBp: 500, taxBp: 1000, taxInclusive: false, roundTo: 100 };

export type TotalsInput = {
  subtotal: number;
  discount: number;
  serviceBp: number;
  taxBp: number;
  taxInclusive: boolean;
  roundTo: number;
};

export function calcOrderTotals(o: TotalsInput) {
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

export function discountAmount(subtotal: number, discount: Discount) {
  if (discount.type === 'percent') return Math.round((subtotal * Math.min(100, Math.max(0, discount.value))) / 100);
  if (discount.type === 'nominal') return Math.min(subtotal, Math.max(0, Math.round(discount.value)));
  return 0;
}

export function summarizeItems(items: Pick<OrderItem, 'price' | 'qty'>[], discount: Discount) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const discountValue = discountAmount(subtotal, discount);
  const totals = calcOrderTotals({ subtotal, discount: discountValue, ...PRICING });
  return { subtotal, discountAmount: discountValue, ...totals };
}
