import type { Metadata } from 'next';
import type { Category, Ingredient, ModifierGroup, Product, ProductGroup, RecipeItem } from '../../../lib/dashboard-types';
import { ownerApi } from '../../../lib/server-api';
import ProductsView from './products-view';

export const metadata: Metadata = {
  title: 'Produk & Kategori · DevOz POS',
  description: 'Kelola katalog produk, harga, dan kategori outlet.',
};

export default async function Page() {
  const [products, categories, modifierGroups, productGroups, ingredients, recipes] = await Promise.all([
    ownerApi<Product[]>('products'),
    ownerApi<Category[]>('categories'),
    ownerApi<ModifierGroup[]>('modifier-groups'),
    ownerApi<ProductGroup[]>('product-groups'),
    ownerApi<Ingredient[]>('ingredients'),
    ownerApi<RecipeItem[]>('recipes'),
  ]);
  return (
    <ProductsView
      products={products}
      categories={categories}
      modifierGroups={modifierGroups}
      productGroups={productGroups}
      ingredients={ingredients}
      recipes={recipes}
    />
  );
}
