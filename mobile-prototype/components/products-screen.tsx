'use client';

import Image from 'next/image';
import { Info, Package, Search, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatRupiah } from '@/lib/format';
import { useApp } from './app-provider';
import { Badge, Button, EmptyState, Sheet, Switch, cn } from './ui';

export default function ProductsScreen() {
  const { products, categories, toggleAvailability } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [detailId, setDetailId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((product) => {
      const matchCategory = category === 'all' || product.categoryId === category;
      const matchQuery = !q || product.name.toLowerCase().includes(q) || product.sku.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [products, query, category]);

  const availableCount = products.filter((p) => p.available).length;
  const detail = products.find((p) => p.id === detailId) ?? null;
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? 'Lainnya';

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-slate-200 bg-surface px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Produk</h1>
          <span className="text-[11px] font-medium text-slate-500">
            {availableCount} dari {products.length} tersedia
          </span>
        </div>

        <div className="relative mt-3">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama produk atau SKU..."
            aria-label="Cari produk"
            className="input pl-10"
          />
        </div>

        <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
          {[{ id: 'all', name: 'Semua' }, ...categories].map((option) => {
            const active = category === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setCategory(option.id)}
                aria-pressed={active}
                className={cn(
                  'h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold transition-colors',
                  active
                    ? 'border-primary-fill bg-primary-fill text-on-primary'
                    : 'border-slate-200 bg-surface text-slate-600',
                )}
              >
                {option.name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
        {filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Produk tidak ditemukan"
            description="Coba kata kunci lain atau pilih kategori yang berbeda."
          />
        ) : (
          <div className="card divide-y divide-slate-100">
            {filtered.map((product) => (
              <div key={product.id} className="flex items-center gap-3 px-3.5 py-3">
                <button
                  type="button"
                  onClick={() => setDetailId(product.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <Image
                    src={product.image}
                    alt=""
                    width={48}
                    height={48}
                    className={cn('h-12 w-12 shrink-0 rounded-xl object-cover', !product.available && 'opacity-50 grayscale')}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-800">{product.name}</span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {product.sku} · {categoryName(product.categoryId)}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-900">{formatRupiah(product.price)}</span>
                      {!product.available && <Badge tone="red">Habis</Badge>}
                    </span>
                  </span>
                </button>
                <Switch
                  checked={product.available}
                  onChange={() => toggleAvailability(product.id)}
                  label={`Ketersediaan ${product.name}`}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <Sheet
        open={detail !== null}
        onClose={() => setDetailId(null)}
        title="Detail produk"
        footer={
          <Button full variant="outline" onClick={() => setDetailId(null)}>
            Tutup
          </Button>
        }
      >
        {detail && (
          <>
            <Image
              src={detail.image}
              alt={detail.name}
              width={400}
              height={224}
              className="h-44 w-full rounded-2xl object-cover"
            />
            <div className="mt-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-bold leading-snug tracking-tight text-slate-900">{detail.name}</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {detail.sku} · {categoryName(detail.categoryId)}
                </p>
              </div>
              <p className="shrink-0 text-lg font-bold text-primary">{formatRupiah(detail.price)}</p>
            </div>
            <p className="mt-3 text-pretty text-sm leading-relaxed text-slate-600">{detail.description}</p>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-800">Tersedia untuk dijual</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {detail.available
                    ? 'Produk tampil di layar kasir dan bisa dipesan.'
                    : 'Produk ditandai habis dan tidak bisa ditambahkan ke pesanan.'}
                </p>
              </div>
              <Switch
                checked={detail.available}
                onChange={() => toggleAvailability(detail.id)}
                label={`Ketersediaan ${detail.name}`}
              />
            </div>

            <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-slate-100 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
              <Info size={16} className="mt-0.5 shrink-0 text-slate-500" />
              <p>
                Ubah harga, resep bahan, dan varian produk melalui dashboard web. Di aplikasi kasir, Anda hanya
                mengatur ketersediaan.
              </p>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}
