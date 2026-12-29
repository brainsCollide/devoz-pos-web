import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcOrderTotals } from '../lib/totals.ts';

test('total: pajak eksklusif ditambahkan setelah service charge', () => {
  assert.deepEqual(
    calcOrderTotals({ subtotal: 100000, discount: 0, serviceBp: 500, taxBp: 1000, taxInclusive: false, roundTo: 100 }),
    { service: 5000, tax: 10500, rounding: 0, total: 115500 },
  );
});

test('total: pajak inklusif diekstrak dari harga, total tidak berubah', () => {
  assert.deepEqual(
    calcOrderTotals({ subtotal: 115500, discount: 0, serviceBp: 0, taxBp: 1000, taxInclusive: true, roundTo: 100 }),
    { service: 0, tax: 10500, rounding: 0, total: 115500 },
  );
});

test('total: pajak inklusif tetap mengekstrak komponen pajak setelah service dan diskon', () => {
  const r = calcOrderTotals({ subtotal: 110000, discount: 0, serviceBp: 500, taxBp: 1000, taxInclusive: true, roundTo: 100 });
  assert.equal(r.service, 5500);
  assert.equal(r.tax, 10500);
  assert.equal(r.total, 115500);
});

test('total: pajak inklusif 0% dan pembulatan total', () => {
  assert.deepEqual(
    calcOrderTotals({ subtotal: 12345, discount: 0, serviceBp: 0, taxBp: 0, taxInclusive: true, roundTo: 100 }),
    { service: 0, tax: 0, rounding: -45, total: 12300 },
  );
  const rounded = calcOrderTotals({ subtotal: 12345, discount: 0, serviceBp: 0, taxBp: 1000, taxInclusive: true, roundTo: 100 });
  assert.equal(rounded.tax, 1122);
  assert.equal(rounded.total, 12300);
  assert.equal(rounded.rounding, -45);
});
