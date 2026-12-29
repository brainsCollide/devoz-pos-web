'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Badge, Icon, Item, PageHeader, Stats, Table } from '../../../components/ui';
import type { Category, Ingredient, ModifierGroup, Product, ProductGroup, RecipeItem } from '../../../lib/dashboard-types';
import { formatRupiah } from '../../../lib/format';
import { groupKind } from '../../../lib/modifiers';
import { setProductActive } from './actions';
import CategoryManager from './category-manager';
import ProductForm from './product-form';
import RecipeForm from './recipe-form';

const PAGE_SIZE = 10;

export default function ProductsView({
  products,
  categories,
  modifierGroups,
  productGroups,
  ingredients,
  recipes,
}: {
  products: Product[];
  categories: Category[];
  modifierGroups: ModifierGroup[];
  productGroups: ProductGroup[];
  ingredients: Ingredient[];
  recipes: RecipeItem[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<{ product: Product | null } | null>(null);
  const [recipeFor, setRecipeFor] = useState<Product | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const groupById = useMemo(() => new Map(modifierGroups.map((g) => [g.id, g])), [modifierGroups]);
  const groupIdsByProduct = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const pg of productGroups) {
      const list = map.get(pg.product_id) ?? [];
      list.push(pg.group_id);
      map.set(pg.product_id, list);
    }
    return map;
  }, [productGroups]);
  const recipesByProduct = useMemo(() => {
    const map = new Map<string, RecipeItem[]>();
    for (const r of recipes) {
      const list = map.get(r.product_id) ?? [];
      list.push(r);
      map.set(r.product_id, list);
    }
    return map;
  }, [recipes]);
  const activeCount = products.filter((p) => p.active).length;
  const inactiveCount = products.length - activeCount;
  const activeCategoryCount = categories.filter((c) => c.active).length;

  const keyword = query.trim().toLowerCase();
  const filtered = products.filter((p) => {
    const matchesQuery = !keyword || p.name.toLowerCase().includes(keyword) || (p.sku ?? '').toLowerCase().includes(keyword);
    const matchesCategory = categoryFilter === 'all' || p.category_id === categoryFilter;
    return matchesQuery && matchesCategory;
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const rows = filtered.slice(start, start + PAGE_SIZE);

  function selectCategory(id: string) {
    setCategoryFilter(id);
    setPage(1);
  }

  async function toggleActive(product: Product) {
    if (busyId) return;
    setError('');
    setBusyId(product.id);
    const res = await setProductActive(product.id, !product.active);
    setBusyId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  return (
    <>
      <PageHeader title="Produk & Kategori" desc="Kelola katalog, harga, dan kategori produk.">
        <Link href="/varian" className="btn-outline">
          <Icon name="tune" />Varian & Tambahan
        </Link>
        <button type="button" className="btn-outline" onClick={() => setCategoriesOpen(true)}>
          <Icon name="category" />Kelola Kategori
        </button>
        <button type="button" className="btn-primary" onClick={() => setForm({ product: null })}>
          <Icon name="add" />Tambah Produk
        </button>
      </PageHeader>

      <Stats items={[
        { label: 'Total Produk', value: String(products.length), icon: 'inventory_2', note: `${activeCount} aktif` },
        { label: 'Kategori Aktif', value: String(activeCategoryCount), icon: 'category', note: `${categories.length} total kategori` },
        { label: 'Produk Nonaktif', value: String(inactiveCount), icon: 'visibility_off', note: inactiveCount ? 'Tidak aktif untuk dijual' : 'Semua produk aktif' },
      ]} />

      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={categoryFilter === 'all'} onClick={() => selectCategory('all')} className={categoryFilter === 'all' ? 'btn-primary' : 'btn-outline'}>
              Semua Produk
            </button>
            {categories.map((c) => (
              <button key={c.id} type="button" aria-pressed={categoryFilter === c.id} onClick={() => selectCategory(c.id)} className={categoryFilter === c.id ? 'btn-primary' : 'btn-outline'}>
                {c.name}{!c.active && ' (nonaktif)'}
              </button>
            ))}
          </div>
          <label className="relative block">
            <span className="sr-only">Cari produk</span>
            <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              placeholder="Cari nama atau SKU..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(1); }}
              className="input max-w-64 pl-8"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="mx-3 mb-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>
        )}

        {filtered.length === 0 ? (
          <div className="grid place-items-center gap-1 border-t border-slate-100 px-4 py-10 text-center">
            <Icon name="restaurant_menu" className="!text-[32px] text-slate-300" />
            <p className="font-semibold">{products.length === 0 ? 'Belum ada produk' : 'Tidak ada produk yang cocok'}</p>
            <p className="max-w-sm text-xs leading-relaxed text-slate-500">
              {products.length === 0
                ? 'Tambahkan produk pertama agar katalog muncul di aplikasi kasir.'
                : 'Ubah kata kunci pencarian atau pilih kategori lain.'}
            </p>
            {products.length === 0 && (
              <button type="button" className="btn-primary mt-2" onClick={() => setForm({ product: null })}>
                <Icon name="add" />Tambah Produk
              </button>
            )}
          </div>
        ) : (
          <>
            <Table
              head={['Produk', 'Kategori', 'Varian & Tambahan', 'Harga', 'Status', 'Aksi']}
              rows={rows.map((p) => {
                const linkedGroups = (groupIdsByProduct.get(p.id) ?? [])
                  .map((id) => groupById.get(id))
                  .filter((g): g is ModifierGroup => Boolean(g));
                const shownGroups = linkedGroups.slice(0, 2);
                const recipeCount = recipesByProduct.get(p.id)?.length ?? 0;
                const sub = `${p.sku ? `SKU: ${p.sku}` : 'Tanpa SKU'} · ${recipeCount ? `Resep: ${recipeCount} bahan` : 'Belum ada resep'}`;
                return [
                  <div key="produk" className="flex items-center gap-2">
                    {p.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.image_url} alt="" className="h-8 w-8 shrink-0 rounded border border-slate-200 object-cover" />
                    ) : (
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded border border-dashed border-slate-200 text-slate-300">
                        <Icon name="image" className="!text-[16px]" />
                      </span>
                    )}
                    <Item name={p.name} sub={sub} />
                  </div>,
                  p.category_id ? categoryName.get(p.category_id) ?? '—' : '—',
                  linkedGroups.length === 0
                    ? <span key="pilihan" className="text-slate-400">—</span>
                    : (
                      <div key="pilihan" className="flex items-center gap-1" title={linkedGroups.map((g) => g.name).join(', ')}>
                        {shownGroups.map((g) => (
                          <Badge key={g.id} tone={groupKind(g) === 'variant' ? 'blue' : 'amber'}>{g.name}</Badge>
                        ))}
                        {linkedGroups.length > shownGroups.length && (
                          <Badge tone="gray">+{linkedGroups.length - shownGroups.length}</Badge>
                        )}
                      </div>
                    ),
                  formatRupiah(p.price),
                  <Badge key="status" tone={p.active ? 'green' : 'gray'}>{p.active ? 'Aktif' : 'Nonaktif'}</Badge>,
                  <div key="aksi" className="flex gap-1">
                    <button
                      type="button"
                      aria-label={`Atur resep ${p.name}`}
                      title="Atur resep bahan"
                      onClick={() => setRecipeFor(p)}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                    >
                      <Icon name="menu_book" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Ubah ${p.name}`}
                      onClick={() => setForm({ product: p })}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100"
                    >
                      <Icon name="edit" />
                    </button>
                    <button
                      type="button"
                      aria-label={p.active ? `Nonaktifkan ${p.name}` : `Aktifkan ${p.name}`}
                      onClick={() => toggleActive(p)}
                      disabled={busyId === p.id}
                      className="grid h-7 w-7 place-items-center rounded text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Icon name={p.active ? 'delete' : 'restore'} />
                    </button>
                  </div>,
                ];
              })}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 p-3 text-xs text-slate-500">
              <span>Menampilkan {start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} dari {filtered.length} produk</span>
              {pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <button type="button" className="btn-outline disabled:opacity-50" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</button>
                  <span className="px-1 tabular-nums">Hal {currentPage} / {pageCount}</span>
                  <button type="button" className="btn-outline disabled:opacity-50" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Berikutnya</button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {form && (
        <ProductForm
          product={form.product}
          categories={categories}
          groups={modifierGroups}
          selectedGroupIds={form.product ? groupIdsByProduct.get(form.product.id) ?? [] : []}
          onClose={() => setForm(null)}
        />
      )}
      {recipeFor && (
        <RecipeForm
          product={recipeFor}
          ingredients={ingredients}
          recipe={recipesByProduct.get(recipeFor.id) ?? []}
          onClose={() => setRecipeFor(null)}
        />
      )}
      {categoriesOpen && <CategoryManager categories={categories} onClose={() => setCategoriesOpen(false)} />}
    </>
  );
}
