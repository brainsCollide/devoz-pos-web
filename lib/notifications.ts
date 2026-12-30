import type { Ingredient } from './dashboard-types';
import type { ReviewList } from './reviews';
import { isLowStock } from './inventory';

export type NotificationItem = {
  key: 'low-stock' | 'reviews';
  label: string;
  href: string;
  icon: string;
  count: number;
};

export type NotificationSummary = {
  lowStock: number;
  reviews: number;
  total: number;
  items: NotificationItem[];
};

/** Notifikasi header dihitung dari stok bahan menipis dan catatan "Perlu ditinjau". */
export function buildNotifications(
  ingredients: Pick<Ingredient, 'active' | 'stock' | 'min_qty'>[] | null,
  reviews: Pick<ReviewList, 'payments' | 'orders'> | null,
): NotificationSummary {
  const lowStock = (ingredients ?? []).filter(isLowStock).length;
  const reviewCount = (reviews?.payments.length ?? 0) + (reviews?.orders.length ?? 0);
  return {
    lowStock,
    reviews: reviewCount,
    total: lowStock + reviewCount,
    items: [
      { key: 'low-stock', label: 'Stok menipis', href: '/inventori', icon: 'inventory_2', count: lowStock },
      { key: 'reviews', label: 'Perlu ditinjau', href: '/perlu-ditinjau', icon: 'flag', count: reviewCount },
    ],
  };
}
