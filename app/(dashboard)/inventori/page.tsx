import type { Metadata } from 'next';
import type { Ingredient } from '../../../lib/dashboard-types';
import { ownerApi } from '../../../lib/server-api';
import InventoryView from './inventory-view';

export const metadata: Metadata = {
  title: 'Inventori Bahan · DevOz POS',
  description: 'Kelola bahan baku, stok minimum, dan penyesuaian stok.',
};

export default async function Page() {
  const ingredients = await ownerApi<Ingredient[]>('ingredients');
  return <InventoryView ingredients={ingredients} />;
}
