import type { Ingredient } from './dashboard-types';

// Sama dengan kartu Stok Menipis di Ringkasan: stok habis (≤ 0) juga terhitung menipis.
export function isLowStock(ingredient: Pick<Ingredient, 'active' | 'stock' | 'min_qty'>) {
  return ingredient.active && ingredient.stock <= ingredient.min_qty;
}

export function isOutOfStock(ingredient: Pick<Ingredient, 'active' | 'stock'>) {
  return ingredient.active && ingredient.stock <= 0;
}

export function formatStock(value: number) {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded).replace('.', ',');
}
