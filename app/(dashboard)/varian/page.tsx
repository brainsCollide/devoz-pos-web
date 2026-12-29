import type { Metadata } from 'next';
import type { Modifier, ModifierGroup, Product, ProductGroup } from '../../../lib/dashboard-types';
import { ownerApi } from '../../../lib/server-api';
import ModifiersView from './modifiers-view';

export const metadata: Metadata = {
  title: 'Varian & Tambahan · DevOz POS',
  description: 'Kelola grup varian dan tambahan yang bisa dipilih pelanggan saat memesan.',
};

export default async function Page() {
  const [groups, modifiers, products, productGroups] = await Promise.all([
    ownerApi<ModifierGroup[]>('modifier-groups'),
    ownerApi<Modifier[]>('modifiers'),
    ownerApi<Product[]>('products'),
    ownerApi<ProductGroup[]>('product-groups'),
  ]);
  return <ModifiersView groups={groups} modifiers={modifiers} products={products} productGroups={productGroups} />;
}
