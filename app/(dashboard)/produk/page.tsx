import type { Metadata } from 'next';
import type { Category, Product } from '../../../lib/dashboard-types';
import { ownerApi } from '../../../lib/server-api';
import ProductsView from './products-view';

export const metadata: Metadata = {
  title: 'Produk & Kategori · DevOz POS',
  description: 'Kelola katalog produk, harga, dan kategori outlet.',
};

export default async function Page() {
  const [products, categories] = await Promise.all([
    ownerApi<Product[]>('products'),
    ownerApi<Category[]>('categories'),
  ]);
  return <ProductsView products={products} categories={categories} />;
}
